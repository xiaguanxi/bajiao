package com.vocast.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONException;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Encrypted credential vault backed by AndroidKeyStore AES-GCM, with self-healing on key loss. */
final class SecretStore {
    // Historical alias must continue decrypting credentials after rebranding.
    private static final String KEY_ALIAS = "vocast-config";
    private static final String PREFS_NAME = "vault";
    private static final String CREDENTIALS_KEY = "credentials";
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";

    private final Context context;

    SecretStore(Context context) {
        this.context = context;
    }

    private SharedPreferences prefs() {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private SecretKey key(boolean recreate) throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (recreate && ks.containsAlias(KEY_ALIAS)) {
            try {
                ks.deleteEntry(KEY_ALIAS);
            } catch (Exception ignored) {
            }
        }
        if (!ks.containsAlias(KEY_ALIAS)) {
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(
                new KeyGenParameterSpec.Builder(
                    KEY_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
                )
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build()
            );
            generator.generateKey();
        }
        SecretKey existing = (SecretKey) ks.getKey(KEY_ALIAS, null);
        if (existing == null && !recreate) {
            return key(true);
        }
        return existing;
    }

    private void clearCorruptedVault() {
        prefs().edit().remove(CREDENTIALS_KEY).commit();
    }

    synchronized JSONObject read() throws Exception {
        String value = prefs().getString(CREDENTIALS_KEY, "");
        if (value == null || value.isEmpty()) {
            return new JSONObject();
        }
        String[] parts = value.split(":", -1);
        if (parts.length != 2 || parts[0].isEmpty() || parts[1].isEmpty()) {
            clearCorruptedVault();
            return new JSONObject();
        }
        try {
            byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
            byte[] ciphertext = Base64.decode(parts[1], Base64.NO_WRAP);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, iv));
            String plaintext = new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
            return new JSONObject(plaintext);
        } catch (GeneralSecurityException | IllegalArgumentException | JSONException corrupted) {
            // Self-heal when OS upgrades, keystore resets, or malformed entries invalidate old ciphertext.
            clearCorruptedVault();
            return new JSONObject();
        }
    }

    synchronized void save(JSONObject update) throws Exception {
        JSONObject all = read();
        for (String k : new String[]{"llmKey", "ttsKey", "llmBase"}) {
            if (update.has(k) && !update.optString(k).isEmpty()) {
                all.put(k, update.getString(k));
            }
        }
        for (String mapKey : new String[]{"llmProviders", "ttsProviders"}) {
            if (update.has(mapKey) && update.optJSONObject(mapKey) != null) {
                JSONObject existing = all.optJSONObject(mapKey);
                if (existing == null) existing = new JSONObject();
                JSONObject incoming = update.getJSONObject(mapKey);
                for (java.util.Iterator<String> it = incoming.keys(); it.hasNext(); ) {
                    String k = it.next();
                    if (incoming.optJSONObject(k) != null) existing.put(k, incoming.getJSONObject(k));
                }
                all.put(mapKey, existing);
            }
        }
        replace(all);
    }

    synchronized void replace(JSONObject all) throws Exception {
        byte[] payload = all.toString().getBytes(StandardCharsets.UTF_8);
        Cipher cipher;
        try {
            cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, key(false));
        } catch (GeneralSecurityException invalidated) {
            cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, key(true));
        }
        String value = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP)
            + ":"
            + Base64.encodeToString(cipher.doFinal(payload), Base64.NO_WRAP);
        if (!prefs().edit().putString(CREDENTIALS_KEY, value).commit()) {
            throw new Exception("密钥保存失败");
        }
    }
}
