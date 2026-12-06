package com.vocast.app;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Content-addressed chapter files and one atomically replaced manifest. */
final class SnapshotStore {
    private static final int MAX_SNAPSHOT_BYTES = 16 * 1024 * 1024;
    private static final String HASH_PATTERN = "[a-f0-9]{64}";

    static final class StorageException extends IOException {
        final String code;

        StorageException(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    private final File dir;
    private final File manifest;
    private JSONObject current;

    SnapshotStore(File root) {
        this.dir = new File(root, "chapters");
        this.dir.mkdirs();
        this.manifest = new File(root, "library.json");
    }

    private JSONObject manifest() throws Exception {
        if (current == null && manifest.isFile()) {
            current = new JSONObject(
                new String(AudioFiles.read(manifest, MAX_SNAPSHOT_BYTES), StandardCharsets.UTF_8)
            );
        }
        return current;
    }

    synchronized JSONObject loadHeader() throws Exception {
        JSONObject raw = manifest();
        if (raw == null) return null;
        JSONObject header = new JSONObject(raw.toString());
        JSONArray books = header.getJSONArray("books");
        for (int i = 0; i < books.length(); i++) {
            JSONArray chapters = books.getJSONObject(i).getJSONArray("chapters");
            for (int j = 0; j < chapters.length(); j++) {
                JSONObject chapter = chapters.getJSONObject(j);
                if (!chapter.has("title")) {
                    JSONObject full = loadChapter(chapter.getString("id"));
                    for (String key : new String[]{"title", "status", "audio", "duration", "summary"}) {
                        if (full.has(key)) {
                            chapter.put(key, full.get(key));
                        }
                    }
                    chapter.put("textLength", full.optString("text").length());
                    JSONArray segs = full.optJSONArray("segments");
                    chapter.put("segmentCount", segs == null ? 0 : segs.length());
                }
                chapter.remove("storageRef");
                chapter.put("unloaded", true).put("segments", new JSONArray());
            }
        }
        return header;
    }

    synchronized JSONObject loadChapter(String id) throws Exception {
        String hash = refs(manifest()).get(id);
        if (hash == null || !hash.matches(HASH_PATTERN)) {
            throw new StorageException("CHAPTER_INDEX_INVALID", "章节索引损坏，可重新读取或恢复本章");
        }
        File file = new File(dir, hash + ".json");
        if (!file.isFile()) {
            throw new StorageException("CHAPTER_FILE_MISSING", "本章数据文件丢失，可从原文件恢复本章");
        }
        JSONObject full;
        try {
            full = new JSONObject(
                new String(AudioFiles.read(file, MAX_SNAPSHOT_BYTES), StandardCharsets.UTF_8)
            );
            if (!(full.opt("id") instanceof String)
                || !(full.opt("text") instanceof String)
                || !(full.opt("segments") instanceof JSONArray)) {
                throw new JSONException("invalid chapter structure");
            }
        } catch (JSONException malformed) {
            throw new StorageException("CHAPTER_DATA_INVALID", "本章数据损坏，可重新读取或从原文件恢复本章");
        }
        if (!full.getString("id").equals(id)) {
            throw new StorageException("CHAPTER_INDEX_MISMATCH", "本章索引不匹配，可从原文件恢复本章");
        }
        return full;
    }

    private static Map<String, String> refs(JSONObject state) throws Exception {
        Map<String, String> out = new HashMap<>();
        if (state == null) return out;
        JSONArray books = state.getJSONArray("books");
        for (int i = 0; i < books.length(); i++) {
            JSONArray chapters = books.getJSONObject(i).getJSONArray("chapters");
            for (int j = 0; j < chapters.length(); j++) {
                JSONObject chapter = chapters.getJSONObject(j);
                if (chapter.has("storageRef")) {
                    out.put(chapter.getString("id"), chapter.getString("storageRef"));
                }
            }
        }
        return out;
    }

    synchronized JSONObject load() throws Exception {
        JSONObject raw = manifest();
        if (raw == null) return null;
        JSONObject state = new JSONObject(raw.toString());
        JSONArray books = state.getJSONArray("books");
        Set<String> keep = new HashSet<>(refs(raw).values());
        for (int i = 0; i < books.length(); i++) {
            JSONArray chapters = books.getJSONObject(i).getJSONArray("chapters");
            for (int j = 0; j < chapters.length(); j++) {
                JSONObject ref = chapters.getJSONObject(j);
                String hash = ref.getString("storageRef");
                if (!hash.matches(HASH_PATTERN)) {
                    throw new IOException("章节索引损坏");
                }
                JSONObject full = new JSONObject(
                    new String(AudioFiles.read(new File(dir, hash + ".json"), MAX_SNAPSHOT_BYTES), StandardCharsets.UTF_8)
                );
                if (!full.getString("id").equals(ref.getString("id"))) {
                    throw new IOException("章节索引不匹配");
                }
                chapters.put(j, full);
            }
        }
        File[] files = dir.listFiles();
        if (files != null) {
            for (File file : files) {
                String name = file.getName();
                if (name.matches("[a-f0-9]{64}\\.json") && !keep.contains(name.substring(0, 64))) {
                    file.delete();
                }
            }
        }
        return state;
    }

    synchronized void save(String header, String changes) throws Exception {
        JSONObject next = new JSONObject(header);
        Map<String, String> old = refs(manifest());
        Map<String, String> all = new HashMap<>(old);
        JSONArray changed = new JSONArray(changes);
        for (int i = 0; i < changed.length(); i++) {
            JSONObject chapter = changed.getJSONObject(i);
            byte[] data = chapter.toString().getBytes(StandardCharsets.UTF_8);
            StringBuilder hash = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(data)) {
                hash.append(String.format(Locale.ROOT, "%02x", b));
            }
            File target = new File(dir, hash + ".json");
            if (!target.exists()) {
                atomic(target, data);
            }
            all.put(chapter.getString("id"), hash.toString());
        }
        JSONArray books = next.getJSONArray("books");
        Set<String> keep = new HashSet<>();
        for (int i = 0; i < books.length(); i++) {
            JSONArray chapters = books.getJSONObject(i).getJSONArray("chapters");
            for (int j = 0; j < chapters.length(); j++) {
                JSONObject chapter = chapters.getJSONObject(j);
                String hash = all.get(chapter.getString("id"));
                if (hash == null) {
                    throw new IOException("章节尚未保存");
                }
                chapter.put("storageRef", hash);
                keep.add(hash);
            }
        }
        atomic(manifest, next.toString().getBytes(StandardCharsets.UTF_8));
        current = next;
        for (String hash : old.values()) {
            if (hash.matches(HASH_PATTERN) && !keep.contains(hash)) {
                new File(dir, hash + ".json").delete();
            }
        }
    }

    private static void atomic(File target, byte[] data) throws Exception {
        File tmp = File.createTempFile("snapshot-", ".tmp", target.getParentFile());
        try {
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(data);
                out.getFD().sync();
            }
            Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            if (tmp.exists()) {
                tmp.delete();
            }
        }
    }
}
