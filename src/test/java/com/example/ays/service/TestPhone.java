package com.example.ays.service;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.interfaces.ECPublicKey;
import java.util.Arrays;
import java.util.Map;

/** Bildirim alan telefon: abonelik bilgisini verir, gelen iletinin şifresini tarayıcı gibi çözer. */
public class TestPhone {

    private final String endpoint;
    private final KeyPair keys = PushCrypto.createKeys();
    private final byte[] publicKey = PushCrypto.encodePoint((ECPublicKey) keys.getPublic());
    private final byte[] auth = "0123456789abcdef".getBytes(StandardCharsets.US_ASCII);

    public TestPhone(String endpoint) {
        this.endpoint = endpoint;
    }

    public String endpoint() {
        return endpoint;
    }

    public Map<String, Object> subscription() {
        return Map.of("endpoint", endpoint, "keys", Map.of("p256dh", PushCrypto.encode(publicKey), "auth", PushCrypto.encode(auth)));
    }

    public String open(byte[] message) {
        try {
            byte[] salt = Arrays.copyOf(message, 16);
            byte[] sender = Arrays.copyOfRange(message, 21, 86);
            KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
            agreement.init(keys.getPrivate());
            agreement.doPhase(PushCrypto.publicKey(sender), true);
            byte[] secret = hkdf(auth, agreement.generateSecret(), 32, "WebPush: info\0".getBytes(), publicKey, sender);
            byte[] key = hkdf(salt, secret, 16, "Content-Encoding: aes128gcm\0".getBytes());
            byte[] nonce = hkdf(salt, secret, 12, "Content-Encoding: nonce\0".getBytes());
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
            byte[] text = cipher.doFinal(message, 86, message.length - 86);
            return new String(text, 0, text.length - 1, StandardCharsets.UTF_8);
        } catch (GeneralSecurityException e) {
            throw new AssertionError("Telefon bildirimi açamadı", e);
        }
    }

    private static byte[] hkdf(byte[] salt, byte[] secret, int length, byte[]... info) throws GeneralSecurityException {
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        for (byte[] part : info) {
            all.writeBytes(part);
        }
        all.write(1);
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(salt, "HmacSHA256"));
        byte[] prk = mac.doFinal(secret);
        mac.init(new SecretKeySpec(prk, "HmacSHA256"));
        return Arrays.copyOf(mac.doFinal(all.toByteArray()), length);
    }
}
