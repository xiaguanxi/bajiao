package com.vocast.app;

import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.util.Arrays;
import org.json.JSONObject;

public final class AudioNormalizerTest {
    static void require(boolean cond, String msg) {
        if (!cond) throw new AssertionError(msg);
    }

    static byte[] makeToneWav(int sampleRate, int channels, double seconds, double freq) throws Exception {
        int frames = (int) Math.round(sampleRate * seconds);
        int align = channels * 2;
        byte[] pcm = new byte[frames * align];
        for (int f = 0; f < frames; f++) {
            short sample = (short) Math.round(Math.sin(2.0 * Math.PI * freq * f / sampleRate) * 12000);
            for (int ch = 0; ch < channels; ch++) {
                int at = f * align + ch * 2;
                pcm[at] = (byte) (sample & 0xff);
                pcm[at + 1] = (byte) ((sample >> 8) & 0xff);
            }
        }
        ByteBuffer fmt = ByteBuffer.allocate(16).order(ByteOrder.LITTLE_ENDIAN);
        fmt.putShort((short) 1).putShort((short) channels).putInt(sampleRate).putInt(sampleRate * align).putShort((short) align).putShort((short) 16);
        AudioFiles.Wave w = new AudioFiles.Wave();
        w.fmt = fmt.array();
        w.pcm = pcm;
        return AudioFiles.encode(w);
    }

    public static void main(String[] args) throws Exception {
        File dir = new File("artifacts/test-normalizer");
        dir.mkdirs();
        AudioFiles files = new AudioFiles(dir);
        byte[] wav24kMono = makeToneWav(24000, 1, 0.5, 440.0);
        byte[] wav32kStereo = makeToneWav(32000, 2, 0.75, 523.25);

        String id1 = files.save(wav24kMono, "wav").getString("id");
        String id2 = files.save(wav32kStereo, "wav").getString("id");

        JSONObject merged = files.merge(Arrays.asList(id1, id2), new int[]{100, 0}, true);
        AudioFiles.Wave result = AudioFiles.parse(Files.readAllBytes(files.get(merged.getString("id")).toPath()));
        require(AudioNormalizer.isStandardWav(result), "merged audio keeps standard 24kHz mono 16-bit format");
        require(Math.abs(result.duration() - 1.35) < 0.02, "merged cross-sample-rate duration should be ~1.35s, got " + result.duration());
        System.out.println("PASS AudioNormalizer: cross-engine 24kHz mono + 32kHz stereo WAV resampled and merged accurately (" + String.format("%.3fs", result.duration()) + ")");
    }
}
