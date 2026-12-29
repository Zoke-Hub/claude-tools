// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import android.app.Notification;
import android.os.Build;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;

/**
 * Android 16's bar with the beats in a notification, each as long as its share and in its colour. (By name, as the platform here is 35.)
 * Needs: nothing. Gives: put, which says whether this phone has it.
 */
final class LiveBar {
    static final int RUN = 0xFF4C8DF6, DONE = 0xFF3FB950, REST = 0xFF8A8D92, STOP = 0xFFF85149;

    private LiveBar() { }

    static boolean put(Notification.Builder to, JSONArray bar) throws JSONException {
        if (Build.VERSION.SDK_INT < 36) return false;
        try {
            Class<?> style = Class.forName("android.app.Notification$ProgressStyle"), segment = Class.forName("android.app.Notification$ProgressStyle$Segment");
            List<Object> all = new ArrayList<>();
            int far = 0;
            for (int i = 0; i < bar.length(); i++) {
                int length = lengthOf(bar.getJSONArray(i));
                double fill = bar.getJSONArray(i).getDouble(1);
                Object one = segment.getConstructor(int.class).newInstance(length);
                segment.getMethod("setColor", int.class).invoke(one, isStopped(bar.getJSONArray(i)) ? STOP : fill >= 1 ? DONE : fill > 0 ? RUN : REST);
                all.add(one);
                far += (int) Math.round(length * Math.min(1, fill));
            }
            Object made = style.getConstructor().newInstance();
            style.getMethod("setProgressSegments", List.class).invoke(made, all);
            style.getMethod("setProgress", int.class).invoke(made, far);
            style.getMethod("setStyledByProgress", boolean.class).invoke(made, true);
            to.setStyle((Notification.Style) made);
            return true;
        } catch (ReflectiveOperationException e) {
            return false;
        }
    }

    /** (An older computer says nothing of it.) */
    static boolean isStopped(JSONArray beat) { return beat.optInt(2) == 1; }

    static int lengthOf(JSONArray beat) throws JSONException { return Math.max(1, (int) Math.round(beat.getDouble(0) * 10)); }
}
