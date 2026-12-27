// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * What is pressed on a notification without opening the app: Nudge, and swiping a standing one away.
 * Needs: Notices. Gives: nothing to the others; the notifications call it.
 */
public final class Presses extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        String tag = intent.getStringExtra("tag");
        if ("away".equals(intent.getAction())) { Notices.putAway(context, tag); return; }
        String[] to = String.valueOf(intent.getStringExtra("to")).split("#", 2);
        if (!"nudge".equals(intent.getAction()) || to.length < 2) return;
        PendingResult later = goAsync();
        new Thread(() -> {
            Notices.nudged(context, intent.getStringExtra("title"), intent.getStringExtra("link"), tag, ask(to[0], to[1]));
            later.finish();
        }).start();
    }

    private static boolean ask(String address, String key) {
        HttpURLConnection line = null;
        try {
            line = (HttpURLConnection) new URL(address).openConnection();
            line.setRequestMethod("POST");
            line.setRequestProperty("X-Key", key);
            line.setConnectTimeout(8000);
            line.setReadTimeout(8000);
            line.setFixedLengthStreamingMode(0);
            line.setDoOutput(true);
            line.getOutputStream().close();
            return line.getResponseCode() == 200;
        } catch (IOException e) {
            return false;
        } finally {
            if (line != null) line.disconnect();
        }
    }
}
