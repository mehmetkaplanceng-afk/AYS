package com.example.ays.service;

import org.junit.jupiter.api.Test;

import java.math.BigInteger;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECPrivateKeySpec;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

class PushCryptoTest {

    private static final String RECEIVER_KEY = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";

    /** Standarttaki (RFC 8291, ek A) örnek: aynı girdilerden birebir aynı ileti çıkmalı. */
    @Test
    void encryptsTheExampleOfTheStandard() throws Exception {
        ECPublicKey senderPublic = PushCrypto.publicKey(PushCrypto.decode(
                "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8"));
        KeyPair sender = new KeyPair(senderPublic, KeyFactory.getInstance("EC").generatePrivate(new ECPrivateKeySpec(
                new BigInteger(1, PushCrypto.decode("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw")), senderPublic.getParams())));

        byte[] message = PushCrypto.encrypt("When I grow up, I want to be a watermelon".getBytes(StandardCharsets.UTF_8),
                RECEIVER_KEY, "BTBZMqHH6r4Tts7J_aSIgg", sender, PushCrypto.decode("DGv6ra1nlYgDCS1FRnbzlw"));

        assertThat(PushCrypto.encode(message)).isEqualTo("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml"
                + "mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
    }

    @Test
    void signsTheRequestForThePushServer() throws Exception {
        KeyPair keys = PushCrypto.createKeys();
        ECPublicKey publicKey = (ECPublicKey) keys.getPublic();
        String header = PushCrypto.authorization(URI.create("https://fcm.googleapis.com/fcm/send/abc"), "mailto:a@example.com",
                PushCrypto.encode(PushCrypto.encodePoint(publicKey)), PushCrypto.encode(keys.getPrivate().getEncoded()), Instant.ofEpochSecond(1000));

        assertThat(header).startsWith("vapid t=").endsWith(", k=" + PushCrypto.encode(PushCrypto.encodePoint(publicKey)));
        String[] token = header.substring("vapid t=".length(), header.indexOf(", k=")).split("\\.");
        assertThat(new String(PushCrypto.decode(token[1]), StandardCharsets.UTF_8))
                .isEqualTo("{\"aud\":\"https://fcm.googleapis.com\",\"exp\":1000,\"sub\":\"mailto:a@example.com\"}");
        Signature signature = Signature.getInstance("SHA256withECDSAinP1363Format");
        signature.initVerify(publicKey);
        signature.update((token[0] + "." + token[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(signature.verify(PushCrypto.decode(token[2]))).isTrue();
    }
}
