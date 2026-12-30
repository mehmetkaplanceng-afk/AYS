package com.example.ays.service;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import java.math.BigInteger;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECFieldFp;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;

/**
 * Telefon bildirimlerinin şifrelenmesi (RFC 8291) ve gönderenin imzası (VAPID, RFC 8292). Bildirimi taşıyan
 * Google, Apple veya Mozilla sunucusu içeriği okuyamaz.
 */
final class PushCrypto {

    private static final int RECORD_SIZE = 4096;
    private static final int KEY_LENGTH = 65;
    private static final SecureRandom RANDOM = new SecureRandom();

    private PushCrypto() {
    }

    static KeyPair createKeys() {
        try {
            KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
            generator.initialize(new ECGenParameterSpec("secp256r1"), RANDOM);
            return generator.generateKeyPair();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    static byte[] encrypt(byte[] text, String p256dh, String auth) throws GeneralSecurityException {
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return encrypt(text, p256dh, auth, createKeys(), salt);
    }

    static byte[] encrypt(byte[] text, String p256dh, String auth, KeyPair sender, byte[] salt) throws GeneralSecurityException {
        byte[] receiverKey = decode(p256dh);
        byte[] senderKey = encodePoint((ECPublicKey) sender.getPublic());
        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(sender.getPrivate());
        agreement.doPhase(publicKey(receiverKey), true);

        byte[] keyInfo = join("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), receiverKey, senderKey);
        byte[] secret = derive(decode(auth), agreement.generateSecret(), keyInfo, 32);
        byte[] key = derive(salt, secret, "Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII), 16);
        byte[] nonce = derive(salt, secret, "Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII), 12);

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
        byte[] sealed = cipher.doFinal(join(text, new byte[]{2}));
        return ByteBuffer.allocate(16 + 4 + 1 + KEY_LENGTH + sealed.length)
                .put(salt).putInt(RECORD_SIZE).put((byte) KEY_LENGTH).put(senderKey).put(sealed).array();
    }

    /** Bildirim sunucusuna, isteğin aboneliği açan uygulamadan geldiğini kanıtlar. */
    static String authorization(URI endpoint, String contact, String publicKey, String privateKey, Instant expiresAt)
            throws GeneralSecurityException {
        String claims = "{\"aud\":\"%s://%s\",\"exp\":%d,\"sub\":\"%s\"}"
                .formatted(endpoint.getScheme(), endpoint.getAuthority(), expiresAt.getEpochSecond(), contact);
        String content = encode("{\"typ\":\"JWT\",\"alg\":\"ES256\"}".getBytes(StandardCharsets.UTF_8))
                + "." + encode(claims.getBytes(StandardCharsets.UTF_8));
        Signature signature = Signature.getInstance("SHA256withECDSAinP1363Format");
        signature.initSign(KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(decode(privateKey))));
        signature.update(content.getBytes(StandardCharsets.US_ASCII));
        return "vapid t=" + content + "." + encode(signature.sign()) + ", k=" + publicKey;
    }

    /** Anahtar bu eğride değilse {@link GeneralSecurityException} fırlatır. */
    static ECPublicKey publicKey(byte[] point) throws GeneralSecurityException {
        if (point.length != KEY_LENGTH || point[0] != 4) {
            throw new GeneralSecurityException("Geçersiz anahtar");
        }
        BigInteger x = new BigInteger(1, Arrays.copyOfRange(point, 1, 33));
        BigInteger y = new BigInteger(1, Arrays.copyOfRange(point, 33, KEY_LENGTH));
        var curve = ((ECPublicKey) createKeys().getPublic()).getParams();
        BigInteger p = ((ECFieldFp) curve.getCurve().getField()).getP();
        BigInteger right = x.pow(3).add(curve.getCurve().getA().multiply(x)).add(curve.getCurve().getB()).mod(p);
        if (x.compareTo(p) >= 0 || y.compareTo(p) >= 0 || !y.pow(2).mod(p).equals(right)) {
            throw new GeneralSecurityException("Anahtar eğri üzerinde değil");
        }
        return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), curve));
    }

    static byte[] encodePoint(ECPublicKey key) {
        byte[] point = new byte[KEY_LENGTH];
        point[0] = 4;
        copyTo(point, 33, key.getW().getAffineX());
        copyTo(point, KEY_LENGTH, key.getW().getAffineY());
        return point;
    }

    private static void copyTo(byte[] target, int end, BigInteger value) {
        byte[] bytes = value.toByteArray();
        int length = Math.min(bytes.length, 32);
        System.arraycopy(bytes, bytes.length - length, target, end - length, length);
    }

    /** HKDF-SHA256; istenen uzunluk hiçbir zaman tek bloğu aşmaz. */
    private static byte[] derive(byte[] salt, byte[] secret, byte[] info, int length) throws GeneralSecurityException {
        return Arrays.copyOf(hmac(hmac(salt, secret), join(info, new byte[]{1})), length);
    }

    private static byte[] hmac(byte[] key, byte[] data) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data);
    }

    private static byte[] join(byte[]... parts) {
        ByteBuffer buffer = ByteBuffer.allocate(Arrays.stream(parts).mapToInt(part -> part.length).sum());
        for (byte[] part : parts) {
            buffer.put(part);
        }
        return buffer.array();
    }

    static String encode(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static byte[] decode(String text) {
        return Base64.getUrlDecoder().decode(text);
    }
}
