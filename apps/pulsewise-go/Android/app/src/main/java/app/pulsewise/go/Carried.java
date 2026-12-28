// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

/**
 * The link the computer put into this app's own file as the phone fetched it (App/go/app.py): in the block with the signatures.
 * Needs: nothing. Gives: link.
 */
final class Carried {
    private static final int OURS = 0x50574C4B, LIST_END = 0x06054b50;
    private static final byte[] MAGIC = "APK Sig Block 42".getBytes(StandardCharsets.US_ASCII);

    private Carried() {}

    /** "" when it carries none. */
    static String link(File app) {
        try (RandomAccessFile f = new RandomAccessFile(app, "r")) {
            // The end of the file says where its list begins; the block stands right before that.
            int tail = (int) Math.min(f.length(), 22 + 65535);
            ByteBuffer end = read(f, f.length() - tail, tail);
            int at = tail - 22;
            while (at >= 0 && end.getInt(at) != LIST_END) at--;
            if (at < 0) return "";
            long stop = end.getInt(at + 16) & 0xFFFFFFFFL;
            if (stop < 32) return "";
            ByteBuffer foot = read(f, stop - 24, 24);
            long size = foot.getLong(0);
            for (int i = 0; i < MAGIC.length; i++) if (foot.get(8 + i) != MAGIC[i]) return "";
            if (size < 24 || size > stop - 8 || size > 1 << 20) return "";
            ByteBuffer all = read(f, stop - size, (int) size - 24);
            while (all.remaining() >= 12) {
                long length = all.getLong();
                if (length < 4 || length > all.remaining()) return "";
                byte[] what = new byte[(int) length - 4];
                int name = all.getInt();
                all.get(what);
                if (name == OURS) return new String(what, StandardCharsets.US_ASCII);
            }
        } catch (IOException | RuntimeException e) { /* a file that isn't as it should be carries nothing */ }
        return "";
    }

    private static ByteBuffer read(RandomAccessFile f, long from, int size) throws IOException {
        byte[] b = new byte[size];
        f.seek(from);
        f.readFully(b);
        return ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
    }
}
