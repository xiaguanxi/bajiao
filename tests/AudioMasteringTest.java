package com.vocast.app;

import java.io.*;
import java.nio.*;
import java.nio.file.*;
import java.util.*;
import org.json.*;

public class AudioMasteringTest {
    private static int checks = 0;

    static void check(boolean ok, String message) {
        checks++;
        if (!ok) throw new AssertionError(message);
    }

    static byte[] sineWav(int bits, int channels, int rate, int ms, double amp, double freq) {
        int frames = (int) (rate * (long) ms / 1000L);
        int align = channels * bits / 8;
        int sampleBytes = bits / 8;
        double scale = (double) (1L << (bits - 1));
        long minVal = -(1L << (bits - 1)), maxVal = (1L << (bits - 1)) - 1;
        byte[] pcm = new byte[frames * align];
        for (int f = 0; f < frames; f++) {
            double s = amp * Math.cos(2.0 * Math.PI * freq * f / rate);
            long q = Math.max(minVal, Math.min(maxVal, Math.round(s * scale)));
            for (int ch = 0; ch < channels; ch++) {
                int at = f * align + ch * sampleBytes;
                if (bits == 8) pcm[at] = (byte) (128 + q);
                else for (int k = 0; k < sampleBytes; k++) pcm[at + k] = (byte) (q >> (8 * k));
            }
        }
        ByteBuffer w = ByteBuffer.allocate(44 + pcm.length + (pcm.length % 2)).order(ByteOrder.LITTLE_ENDIAN);
        w.put("RIFF".getBytes()).putInt(w.capacity() - 8)
            .put("WAVEfmt ".getBytes()).putInt(16)
            .putShort((short) 1).putShort((short) channels).putInt(rate).putInt(rate * align)
            .putShort((short) align).putShort((short) bits)
            .put("data".getBytes()).putInt(pcm.length).put(pcm);
        return w.array();
    }

    static double sliceRms(AudioFiles.Wave wave, int startFrame, int endFrame) {
        ByteBuffer fmt = ByteBuffer.wrap(wave.fmt).order(ByteOrder.LITTLE_ENDIAN);
        int channels = fmt.getShort(2) & 65535, bits = fmt.getShort(14) & 65535, align = fmt.getShort(12) & 65535;
        int sampleBytes = bits / 8;
        double invScale = 1.0 / (double) (1L << (bits - 1));
        double sum = 0;
        int n = 0;
        for (int f = startFrame; f < endFrame; f++) {
            for (int ch = 0; ch < channels; ch++) {
                int at = f * align + ch * sampleBytes;
                long value;
                if (bits == 8) value = (wave.pcm[at] & 255) - 128;
                else {
                    value = 0;
                    for (int k = 0; k < sampleBytes; k++) value |= (long) (wave.pcm[at + k] & 255) << (8 * k);
                    if ((wave.pcm[at + sampleBytes - 1] & 128) != 0) value -= 1L << bits;
                }
                double x = value * invScale;
                sum += x * x;
                n++;
            }
        }
        return Math.sqrt(sum / Math.max(1, n));
    }

    static long sampleAt(AudioFiles.Wave wave, int frame, int ch) {
        ByteBuffer fmt = ByteBuffer.wrap(wave.fmt).order(ByteOrder.LITTLE_ENDIAN);
        int bits = fmt.getShort(14) & 65535, align = fmt.getShort(12) & 65535, sampleBytes = bits / 8;
        int at = frame * align + ch * sampleBytes;
        if (bits == 8) return (wave.pcm[at] & 255) - 128;
        long value = 0;
        for (int k = 0; k < sampleBytes; k++) value |= (long) (wave.pcm[at + k] & 255) << (8 * k);
        if ((wave.pcm[at + sampleBytes - 1] & 128) != 0) value -= 1L << bits;
        return value;
    }

    public static void main(String[] args) throws Exception {
        AudioFiles files = new AudioFiles(new File("artifacts/mastering/native-test"));

        // 1. Loudness alignment & click-free fades across quiet (-24 dBFS) and loud (-8 dBFS) clips
        for (int bits : new int[]{8, 16, 24, 32}) {
            for (int channels : new int[]{1, 2}) {
                int rate = 24000;
                byte[] quiet = sineWav(bits, channels, rate, 200, 0.08, 440.0);
                byte[] loud = sineWav(bits, channels, rate, 200, 0.55, 440.0);
                String qId = files.save(quiet, "wav").getString("id");
                String lId = files.save(loud, "wav").getString("id");

                JSONObject merged = files.merge(Arrays.asList(qId, lId), new int[]{300, 0}, true);
                check(merged.getBoolean("mastered"), "mastered flag returned");
                check(Arrays.equals(quiet, Files.readAllBytes(files.get(qId).toPath())), "source quiet WAV untouched");
                check(Arrays.equals(loud, Files.readAllBytes(files.get(lId).toPath())), "source loud WAV untouched");

                AudioFiles.Wave out = AudioFiles.parse(Files.readAllBytes(files.get(merged.getString("id")).toPath()));
                int clipFrames = rate * 200 / 1000;
                int actualGapFrames = (int) Math.round(merged.getDouble("addedPauseMs") * rate / 1000.0);
                int expectedGapFrames = rate * 300 / 1000;
                check(actualGapFrames >= expectedGapFrames - 2 && actualGapFrames <= expectedGapFrames, "gap frames accurate: " + actualGapFrames);
                check(out.pcm.length / (channels * bits / 8) == clipFrames * 2 + actualGapFrames, "exact total frames preserved");

                // Measure interior RMS (away from 8ms fades)
                int pad = rate * 20 / 1000;
                double rms1 = sliceRms(out, pad, clipFrames - pad);
                double rms2 = sliceRms(out, clipFrames + actualGapFrames + pad, clipFrames * 2 + actualGapFrames - pad);
                double dbDiff = Math.abs(20.0 * Math.log10(rms1 / rms2));
                check(dbDiff < 1.5, "loudness aligned within 1.5 dB for " + bits + "bit/" + channels + "ch, got " + dbDiff + " dB");

                // Check fade endpoints are zero (click-free seams even for cosine starting at peak)
                check(sampleAt(out, 0, 0) == 0, "clip 1 starts at zero");
                check(sampleAt(out, clipFrames - 1, 0) == 0, "clip 1 ends at zero");
                check(sampleAt(out, clipFrames + actualGapFrames, 0) == 0, "clip 2 starts at zero");
                check(sampleAt(out, clipFrames * 2 + actualGapFrames - 1, 0) == 0, "clip 2 ends at zero");

                // Check timeline parts match
                JSONArray parts = merged.getJSONArray("parts");
                check(parts.length() == 2, "two timeline parts");
                check(Math.abs(parts.getJSONObject(0).getDouble("endMs") - 200.0) < 0.01, "part 0 endMs exact");
                check(Math.abs(parts.getJSONObject(1).getDouble("startMs") - (200.0 + merged.getDouble("addedPauseMs"))) < 0.01, "part 1 startMs exact");
            }
        }

        // 2. Whisper/silence below -45 dBFS must not be amplified
        byte[] hum = sineWav(16, 1, 24000, 200, 0.001, 220.0); // ~ -63 dBFS
        String humId = files.save(hum, "wav").getString("id");
        AudioFiles.Wave humMastered = AudioFiles.parse(Files.readAllBytes(files.get(files.merge(Arrays.asList(humId), new int[]{0}, true).getString("id")).toPath()));
        double humRms = sliceRms(humMastered, 500, 4300);
        check(humRms < 0.002, "sub-floor hum is not boosted: " + humRms);

        // 3. Soft limiter keeps extreme peaks under full scale without hard wrap
        byte[] spiky = sineWav(16, 1, 24000, 200, 0.09, 440.0);
        // Inject a full-scale transient spike in the middle
        int midAt = 44 + 2400 * 2;
        spiky[midAt] = (byte) 0xff;
        spiky[midAt + 1] = (byte) 0x7f;
        String spikyId = files.save(spiky, "wav").getString("id");
        AudioFiles.Wave limited = AudioFiles.parse(Files.readAllBytes(files.get(files.merge(Arrays.asList(spikyId), new int[]{0}, true).getString("id")).toPath()));
        long peakSample = sampleAt(limited, 2400, 0);
        check(peakSample > 28000 && peakSample < 32500, "soft limiter rounds peak cleanly without clipping: " + peakSample);

        // 4. Noise-floor-aware quietFrames in mastered merge recognizes -60 dBFS tail/lead hum
        int rate = 1000;
        byte[] a = sineWav(16, 1, rate, 200, 0.3, 100.0);
        // Replace last 100ms with -60 dBFS noise floor (amplitude ~20 in 16-bit)
        for (int f = 100; f < 200; f++) {
            int at = 44 + f * 2;
            short v = (short) ((f % 2 == 0) ? 20 : -20);
            a[at] = (byte) (v & 0xff);
            a[at + 1] = (byte) ((v >> 8) & 0xff);
        }
        String aId = files.save(a, "wav").getString("id");
        String bId = files.save(sineWav(16, 1, rate, 200, 0.3, 100.0), "wav").getString("id");
        JSONObject rawMerge = files.merge(Arrays.asList(aId, bId), new int[]{300, 0}, false);
        JSONObject masteredMerge = files.merge(Arrays.asList(aId, bId), new int[]{300, 0}, true);
        check(Math.abs(rawMerge.getDouble("addedPauseMs") - 300.0) < 1.0, "raw merge sees non-zero tail as non-silent");
        check(Math.abs(masteredMerge.getDouble("addedPauseMs") - 200.0) < 1.0, "mastered merge recognizes -60 dBFS tail hum as quiet");

        System.out.println("PASS native mastering: " + checks + " assertions (loudness alignment, click-free fades, soft limiter, noise-floor pacing, source immutability)");
    }
}
