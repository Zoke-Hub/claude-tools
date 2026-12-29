// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import android.app.Notification;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.util.DisplayMetrics;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONException;

/**
 * The beats in a notification on phones before Android 16, drawn here as the page draws them.
 * Needs: LiveBar (its colours). Gives: put.
 */
final class DrawnBar {
    private static final int TRACK = 0x59808080;   // (seen on a light and on a dark notification)

    private DrawnBar() { }

    static void put(Context c, Notification.Builder to, String name, String now, int pct, JSONArray bar, int runColor) throws JSONException {
        RemoteViews view = new RemoteViews(c.getPackageName(), R.layout.pulse);
        view.setTextViewText(R.id.name, name);
        view.setTextViewText(R.id.far, pct + "%");
        view.setTextViewText(R.id.now, now);
        view.setImageViewBitmap(R.id.beats, picture(c, bar, runColor));
        // (The same small and opened: what matters is there without a press.)
        to.setStyle(new Notification.DecoratedCustomViewStyle()).setCustomContentView(view).setCustomBigContentView(view);
    }

    private static Bitmap picture(Context c, JSONArray bar, int runColor) throws JSONException {
        DisplayMetrics screen = c.getResources().getDisplayMetrics();
        // (About as wide as it is shown, so its round ends stay round.)
        int wide = Math.max(200, Math.round(Math.min(screen.widthPixels, screen.heightPixels) - 88 * screen.density)), high = Math.max(4, Math.round(8 * screen.density));
        float gap = Math.min(3 * screen.density, wide * .25f / bar.length()), whole = 0, x = 0;
        for (int i = 0; i < bar.length(); i++) whole += LiveBar.lengthOf(bar.getJSONArray(i));
        Bitmap picture = Bitmap.createBitmap(wide, high, Bitmap.Config.ARGB_8888);
        Canvas on = new Canvas(picture);
        Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 0; i < bar.length(); i++) {
            float w = (wide - gap * (bar.length() - 1)) * LiveBar.lengthOf(bar.getJSONArray(i)) / whole, round = Math.min(high, w) / 2;
            float fill = (float) Math.max(0, Math.min(1, bar.getJSONArray(i).getDouble(1)));
            ink.setColor(TRACK);
            on.drawRoundRect(x, 0, x + w, high, round, round, ink);
            if (fill > 0) {
                ink.setColor(LiveBar.isStopped(bar.getJSONArray(i)) ? LiveBar.STOP : fill >= 1 ? LiveBar.DONE : runColor);
                on.save();
                on.clipRect(x, 0, x + w * fill, high);
                on.drawRoundRect(x, 0, x + w, high, round, round, ink);
                on.restore();
            }
            x += w + gap;
        }
        return picture;
    }
}
