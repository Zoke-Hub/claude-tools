// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.interfaces.ECPublicKey;
import java.util.Base64;
import java.util.Scanner;

/** Says its public key and secret, reads what go/crypt.py sealed for it, and says what was in it (test_sealed.py runs it). */
public final class SealedTest {
    public static void main(String[] args) throws Exception {
        Base64.Encoder to = Base64.getUrlEncoder().withoutPadding();
        Scanner in = new Scanner(System.in, "UTF-8");
        for (int i = 0; i < 40; i++) {   // (many, as a key's number can be a byte shorter)
            KeyPair own = Sealed.newKeys();
            byte[] mine = Sealed.publicOf((ECPublicKey) own.getPublic()), secret = new byte[16];
            secret[3] = (byte) i;
            System.out.println(to.encodeToString(mine) + " " + to.encodeToString(secret));
            byte[] body = Base64.getUrlDecoder().decode(in.nextLine().trim());
            String words = new String(Sealed.open(body, own.getPrivate(), mine, secret), StandardCharsets.UTF_8);
            body[body.length - 1] ^= 1;
            boolean isRefused = false;
            try { Sealed.open(body, own.getPrivate(), mine, secret); } catch (java.security.GeneralSecurityException e) { isRefused = true; }
            System.out.println(to.encodeToString(words.getBytes(StandardCharsets.UTF_8)) + " " + isRefused);
        }
    }
}
