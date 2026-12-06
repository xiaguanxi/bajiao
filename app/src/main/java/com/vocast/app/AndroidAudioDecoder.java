package com.vocast.app;

import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Decodes compressed audio (MP3/AAC/OGG/FLAC) to standard 24kHz 16-bit mono WAV via Android MediaCodec. */
final class AndroidAudioDecoder implements AudioNormalizer.CompressedDecoder {
    @Override
    public byte[] decodeToStandardWav(byte[] encoded, String format, File cacheDir) throws Exception {
        if (encoded == null || encoded.length == 0) throw new IOException("空音频数据");
        File dir = cacheDir != null && cacheDir.isDirectory() ? cacheDir : new File(System.getProperty("java.io.tmpdir", "."));
        String ext = (format == null || format.isEmpty()) ? "mp3" : format.replaceAll("[^a-zA-Z0-9]", "");
        File temp = File.createTempFile("decode-", "." + ext, dir);
        MediaExtractor extractor = new MediaExtractor();
        MediaCodec codec = null;
        try {
            try (FileOutputStream out = new FileOutputStream(temp)) {
                out.write(encoded);
            }
            extractor.setDataSource(temp.getAbsolutePath());
            int trackIndex = -1;
            MediaFormat mediaFormat = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat f = extractor.getTrackFormat(i);
                String mime = f.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    trackIndex = i;
                    mediaFormat = f;
                    break;
                }
            }
            if (trackIndex < 0 || mediaFormat == null) throw new IOException("无法识别音频轨道");
            extractor.selectTrack(trackIndex);
            String mime = mediaFormat.getString(MediaFormat.KEY_MIME);
            codec = MediaCodec.createDecoderByType(mime);
            codec.configure(mediaFormat, null, null, 0);
            codec.start();

            int sampleRate = mediaFormat.containsKey(MediaFormat.KEY_SAMPLE_RATE)
                ? mediaFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE) : AudioNormalizer.STANDARD_SAMPLE_RATE;
            int channels = mediaFormat.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                ? mediaFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT) : AudioNormalizer.STANDARD_CHANNELS;
            ByteArrayOutputStream pcmOut = new ByteArrayOutputStream();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean inputDone = false, outputDone = false;
            int idleLoops = 0;
            while (!outputDone && idleLoops < 4000) {
                if (!inputDone) {
                    int inIdx = codec.dequeueInputBuffer(10000);
                    if (inIdx >= 0) {
                        ByteBuffer inBuf = codec.getInputBuffer(inIdx);
                        int size = extractor.readSampleData(inBuf, 0);
                        if (size < 0) {
                            codec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            inputDone = true;
                        } else {
                            codec.queueInputBuffer(inIdx, 0, size, extractor.getSampleTime(), 0);
                            extractor.advance();
                        }
                    }
                }
                int outIdx = codec.dequeueOutputBuffer(info, 10000);
                if (outIdx >= 0) {
                    idleLoops = 0;
                    ByteBuffer outBuf = codec.getOutputBuffer(outIdx);
                    if (outBuf != null && info.size > 0) {
                        outBuf.position(info.offset);
                        outBuf.limit(info.offset + info.size);
                        byte[] chunk = new byte[info.size];
                        outBuf.get(chunk);
                        pcmOut.write(chunk);
                        if (pcmOut.size() > 64 * 1024 * 1024) throw new IOException("解码后音频超过允许大小");
                    }
                    codec.releaseOutputBuffer(outIdx, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true;
                } else if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat outFmt = codec.getOutputFormat();
                    if (outFmt.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                        sampleRate = outFmt.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    }
                    if (outFmt.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                        channels = outFmt.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    }
                } else {
                    idleLoops++;
                }
            }
            byte[] decodedPcm = pcmOut.toByteArray();
            if (decodedPcm.length == 0) throw new IOException("压缩音频解码结果为空");
            int align = channels * 2;
            if (decodedPcm.length % align != 0) {
                byte[] trimmed = new byte[(decodedPcm.length / align) * align];
                System.arraycopy(decodedPcm, 0, trimmed, 0, trimmed.length);
                decodedPcm = trimmed;
            }
            ByteBuffer srcFmt = ByteBuffer.allocate(16).order(ByteOrder.LITTLE_ENDIAN);
            srcFmt.putShort((short) 1).putShort((short) channels).putInt(sampleRate).putInt(sampleRate * align).putShort((short) align).putShort((short) 16);
            AudioFiles.Wave raw = new AudioFiles.Wave();
            raw.fmt = srcFmt.array();
            raw.pcm = decodedPcm;
            AudioFiles.Wave standard = AudioNormalizer.convertToFormat(raw, AudioNormalizer.standardFmt());
            return AudioFiles.encode(standard);
        } finally {
            if (codec != null) {
                try { codec.stop(); } catch (Exception ignored) {}
                try { codec.release(); } catch (Exception ignored) {}
            }
            try { extractor.release(); } catch (Exception ignored) {}
            if (!temp.delete()) temp.deleteOnExit();
        }
    }
}
