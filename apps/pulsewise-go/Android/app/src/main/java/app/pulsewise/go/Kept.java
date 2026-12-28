// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;

/**
 * What the app keeps on this phone: where the page is, the word it shares with this phone's browser, its keys for messages, and the address Google gave it.
 * Needs: Sealed. Gives: page, setPage, word, endpoint, setEndpoint, sender, channel, keys (made at first use), open, forget.
 */
final class Kept {
    private static final int WEB = Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING;
    private final SharedPreferences kept;

    Kept(Context context) { kept = context.getSharedPreferences("kept", Context.MODE_PRIVATE); }

    static String text(byte[] b) { return Base64.encodeToString(b, WEB); }
    static byte[] bytes(String s) { return Base64.decode(s, WEB); }

    /** "https://pc.name.ts.net/#key", or "" before the first time. */
    String page() { return kept.getString("page", ""); }
    /** From a link, which can have the word with it: "https://pc.name.ts.net/#key&w=word". */
    void setPage(String link) {
        String word = word(link);
        kept.edit().putString("page", page(link)).putString("word", word.isEmpty() ? word() : word).apply();
    }
    static String page(String link) { return link.replaceFirst("&w=[^&]*", ""); }
    private static String word(String link) { return link.contains("&w=") ? link.replaceFirst(".*&w=([^&]*).*", "$1") : ""; }

    /** By it the computer knows that this app and the phone's browser are on one phone (App/go/app.py); "" when it got none. */
    String word() { return kept.getString("word", ""); }

    String endpoint() { return kept.getString("endpoint", ""); }
    void setEndpoint(String endpoint) { kept.edit().putString("endpoint", endpoint).apply(); }

    /** The computer's key the registration was made for, and the registration's own name (Google hands both back). */
    String sender() { return kept.getString("sender", ""); }
    String channel() { return kept.getString("channel", ""); }

    void begin(String sender) throws GeneralSecurityException {
        KeyPair pair = Sealed.newKeys();
        byte[] secret = new byte[16], name = new byte[12];
        SecureRandom random = new SecureRandom();
        random.nextBytes(secret);
        random.nextBytes(name);
        kept.edit().putString("sender", sender).putString("channel", text(name)).putString("own", text(pair.getPrivate().getEncoded()))
            .putString("public", text(Sealed.publicOf((ECPublicKey) pair.getPublic()))).putString("secret", text(secret)).remove("endpoint").apply();
    }

    String publicKey() { return kept.getString("public", ""); }
    String secret() { return kept.getString("secret", ""); }

    byte[] open(byte[] body) throws GeneralSecurityException {
        PrivateKey own = KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(bytes(kept.getString("own", ""))));
        return Sealed.open(body, own, bytes(publicKey()), bytes(secret()));
    }

    void forget() {
        kept.edit().remove("sender").remove("channel").remove("own").remove("public").remove("secret").remove("endpoint").apply();
    }
}
