// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import java.math.BigInteger;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Opens what a computer sealed for this phone (go/crypt.py, "seal"; RFC 8291): Google carries it and can't read it.
 * Needs: nothing of Android, so it is tested on the computer. Gives: newKeys, publicOf, open.
 */
final class Sealed {
    private Sealed() { }

    static KeyPair newKeys() throws GeneralSecurityException {
        KeyPairGenerator maker = KeyPairGenerator.getInstance("EC");
        maker.initialize(new ECGenParameterSpec("secp256r1"));
        return maker.generateKeyPair();
    }

    /** The public key as the web writes it: 4, then x and y. */
    static byte[] publicOf(ECPublicKey key) {
        byte[] out = new byte[65];
        out[0] = 4;
        put(key.getW().getAffineX(), out, 1);
        put(key.getW().getAffineY(), out, 33);
        return out;
    }

    private static void put(BigInteger n, byte[] out, int at) {
        byte[] b = n.toByteArray();
        int skip = Math.max(0, b.length - 32), length = b.length - skip;
        System.arraycopy(b, skip, out, at + 32 - length, length);
    }

    static byte[] open(byte[] body, PrivateKey own, byte[] ownPublic, byte[] secret) throws GeneralSecurityException {
        if (body.length < 86 + 17 || body[20] != 65) throw new GeneralSecurityException("not a sealed message");
        byte[] salt = Arrays.copyOfRange(body, 0, 16), theirs = Arrays.copyOfRange(body, 21, 86);
        KeyAgreement both = KeyAgreement.getInstance("ECDH");
        both.init(own);
        both.doPhase(KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(point(theirs), curve())), true);
        byte[] first = mac(mac(secret, both.generateSecret()), join("WebPush: info\0".getBytes(), ownPublic, theirs, new byte[] {1}));
        byte[] seed = mac(salt, first);
        byte[] key = Arrays.copyOf(mac(seed, "Content-Encoding: aes128gcm\0\1".getBytes()), 16);
        byte[] nonce = Arrays.copyOf(mac(seed, "Content-Encoding: nonce\0\1".getBytes()), 12);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
        byte[] words = cipher.doFinal(body, 86, body.length - 86);
        // (The words end with a 2, and zeros may follow.)
        int end = words.length - 1;
        while (end >= 0 && words[end] == 0) end--;
        if (end < 0 || words[end] != 2) throw new GeneralSecurityException("cut off");
        return Arrays.copyOf(words, end);
    }

    private static ECParameterSpec curve() throws GeneralSecurityException {
        AlgorithmParameters p = AlgorithmParameters.getInstance("EC");
        p.init(new ECGenParameterSpec("secp256r1"));
        return p.getParameterSpec(ECParameterSpec.class);
    }

    private static ECPoint point(byte[] key) throws GeneralSecurityException {
        if (key[0] != 4) throw new GeneralSecurityException("not a key");
        return new ECPoint(new BigInteger(1, Arrays.copyOfRange(key, 1, 33)), new BigInteger(1, Arrays.copyOfRange(key, 33, 65)));
    }

    private static byte[] mac(byte[] key, byte[] words) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(words);
    }

    private static byte[] join(byte[]... parts) {
        int size = 0, at = 0;
        for (byte[] p : parts) size += p.length;
        byte[] out = new byte[size];
        for (byte[] p : parts) { System.arraycopy(p, 0, out, at, p.length); at += p.length; }
        return out;
    }
}
