package com.vocast.app;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Pure-Java PCM resampling and format alignment (zero Android framework dependency),
 * allowing audio clips from different TTS engines to merge seamlessly on both Android and JVM tests.
 */
final class AudioNormalizer {
    static final int STANDARD_SAMPLE_RATE = 24000;
    static final int STANDARD_CHANNELS = 1;
    static final int STANDARD_BITS = 16;

    interface CompressedDecoder {
        byte[] decodeToStandardWav(byte[] encoded, String format, java.io.File cacheDir) throws Exception;
    }

    static byte[] standardFmt() {
        ByteBuffer f = ByteBuffer.allocate(16).order(ByteOrder.LITTLE_ENDIAN);
        int align = STANDARD_CHANNELS * (STANDARD_BITS / 8);
        f.putShort((short) 1)
            .putShort((short) STANDARD_CHANNELS)
            .putInt(STANDARD_SAMPLE_RATE)
            .putInt(STANDARD_SAMPLE_RATE * align)
            .putShort((short) align)
            .putShort((short) STANDARD_BITS);
        return f.array();
    }

    static boolean isStandardWav(AudioFiles.Wave wave) {
        if (wave == null || wave.fmt == null || wave.fmt.length < 16) return false;
        ByteBuffer fmt = ByteBuffer.wrap(wave.fmt).order(ByteOrder.LITTLE_ENDIAN);
        return (fmt.getShort(0) & 65535) == 1
            && (fmt.getShort(2) & 65535) == STANDARD_CHANNELS
            && fmt.getInt(4) == STANDARD_SAMPLE_RATE
            && (fmt.getShort(14) & 65535) == STANDARD_BITS;
    }

    /** Convert any valid PCM Wave to match targetFmt (channel mix + linear resampling + bit depth). */
    static AudioFiles.Wave convertToFormat(AudioFiles.Wave src, byte[] targetFmt) throws Exception {
        ByteBuffer sf = ByteBuffer.wrap(src.fmt).order(ByteOrder.LITTLE_ENDIAN);
        ByteBuffer tf = ByteBuffer.wrap(targetFmt).order(ByteOrder.LITTLE_ENDIAN);
        int sCh = sf.getShort(2) & 65535, sRate = sf.getInt(4), sAlign = sf.getShort(12) & 65535, sBits = sf.getShort(14) & 65535;
        int tCh = tf.getShort(2) & 65535, tRate = tf.getInt(4), tAlign = tf.getShort(12) & 65535, tBits = tf.getShort(14) & 65535;
        if (sCh == tCh && sRate == tRate && sBits == tBits && sAlign == tAlign) {
            AudioFiles.Wave same = new AudioFiles.Wave();
            same.fmt = targetFmt;
            same.pcm = src.pcm;
            return same;
        }
        int sFrames = src.pcm.length / sAlign;
        if (sFrames <= 0) throw new Exception("PCM 音频为空");
        int tFrames = Math.max(1, (int) Math.round(sFrames * (double) tRate / (double) sRate));
        int sBytes = sBits / 8, tBytes = tBits / 8;
        double sScale = 1.0 / (1L << (sBits - 1));
        double tScale = (double) (1L << (tBits - 1));
        long tMin = -(1L << (tBits - 1)), tMax = (1L << (tBits - 1)) - 1;

        double[] normalized = new double[sFrames * tCh];
        for (int f = 0; f < sFrames; f++) {
            if (sCh == tCh) {
                for (int ch = 0; ch < tCh; ch++) {
                    normalized[f * tCh + ch] = readSample(src.pcm, f * sAlign + ch * sBytes, sBits) * sScale;
                }
            } else {
                double sum = 0;
                for (int ch = 0; ch < sCh; ch++) {
                    sum += readSample(src.pcm, f * sAlign + ch * sBytes, sBits) * sScale;
                }
                double avg = sum / sCh;
                for (int ch = 0; ch < tCh; ch++) normalized[f * tCh + ch] = avg;
            }
        }

        byte[] outPcm = new byte[tFrames * tAlign];
        double ratio = (double) sRate / (double) tRate;
        for (int f = 0; f < tFrames; f++) {
            double pos = f * ratio;
            int a = (int) Math.floor(pos);
            if (a >= sFrames) a = sFrames - 1;
            int b = Math.min(sFrames - 1, a + 1);
            double frac = pos - a;
            for (int ch = 0; ch < tCh; ch++) {
                double sample = normalized[a * tCh + ch] * (1.0 - frac) + normalized[b * tCh + ch] * frac;
                long q = Math.round(sample * tScale);
                if (q < tMin) q = tMin;
                else if (q > tMax) q = tMax;
                writeSample(outPcm, f * tAlign + ch * tBytes, tBits, q);
            }
        }

        AudioFiles.Wave out = new AudioFiles.Wave();
        out.fmt = targetFmt;
        out.pcm = outPcm;
        return out;
    }

    private static long readSample(byte[] pcm, int at, int bits) {
        if (bits == 8) return (pcm[at] & 255) - 128;
        int bytes = bits / 8;
        long value = 0;
        for (int k = 0; k < bytes; k++) value |= (long) (pcm[at + k] & 255) << (8 * k);
        if ((pcm[at + bytes - 1] & 128) != 0) value -= 1L << bits;
        return value;
    }

    private static void writeSample(byte[] pcm, int at, int bits, long value) {
        if (bits == 8) {
            pcm[at] = (byte) (128 + value);
            return;
        }
        int bytes = bits / 8;
        for (int k = 0; k < bytes; k++) pcm[at + k] = (byte) (value >> (8 * k));
    }
}
