// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Bundle;
import android.service.notification.StatusBarNotification;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The notifications. Each kind has a setting, a sound and a shake of its own in Android. A pulse that works stands there with its bar
 * and changes without a sound, but for one that passed a mark the person asked for; on Android 16 it is a live one, on the lock screen and in the status bar. Each pulse has one at a time:
 * its news takes the place of the standing one, which takes it back once the pulse works again.
 * Needs: LiveBar, DrawnBar, Main, Presses. Gives: show (a computer's message, go/push.py), nudged, putAway, quiet (takes the standing ones away).
 */
final class Notices {
    private static final int GREEN = 0xFF3FB950, AMBER = 0xFFE9BA47, BLUE = 0xFF4C8DF6;

    private Notices() { }

    private static NotificationManager manager(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        channel(m, "needs", "Needs you", NotificationManager.IMPORTANCE_HIGH, new long[] {0, 220, 120, 220});
        channel(m, "done", "Done", NotificationManager.IMPORTANCE_DEFAULT, new long[] {0, 120});
        channel(m, "marks", "Progress", NotificationManager.IMPORTANCE_DEFAULT, new long[] {0, 80});
        channel(m, "progress", "Live progress bar", NotificationManager.IMPORTANCE_LOW, null);
        return m;
    }

    private static void channel(NotificationManager m, String id, String name, int weight, long[] shake) {
        NotificationChannel c = new NotificationChannel(id, name, weight);
        c.enableVibration(shake != null);
        if (shake != null) c.setVibrationPattern(shake);
        c.setShowBadge(shake != null);
        m.createNotificationChannel(c);   // (one that is there already stays as the person set it)
    }

    static void show(Context c, JSONObject said) throws JSONException {
        NotificationManager m = manager(c);
        if (said.has("notification")) one(c, m, said.getJSONObject("notification"));
        if (said.has("going")) going(c, m, said.optString("going_tag", "going"), said.optJSONObject("going"));
    }

    /** News of one pulse. The newest takes the place of its older ones: the tag is the chat's, and then its time. */
    private static void one(Context c, NotificationManager m, JSONObject n) throws JSONException {
        JSONObject pulse = n.optJSONObject("pulse");
        String state = pulse == null ? "" : pulse.optString("state"), tag = n.optString("tag", "one"), chat = tag.replaceAll("-\\d+$", "");
        boolean isNeeds = state.equals("needs"), isDone = state.equals("done");
        Notification.Builder b = base(c, isNeeds ? "needs" : isDone || pulse == null ? "done" : "marks", n.optString("title"), n.optString("body"), n.optString("navigate"), tag)
            .setAutoCancel(true).setColor(isNeeds ? AMBER : isDone ? GREEN : BLUE);
        if (isNeeds || isDone) b.setLargeIcon(BitmapFactory.decodeResource(c.getResources(), isNeeds ? R.drawable.logo_needs : R.drawable.logo_done));
        if (pulse != null && !isDone) bar(c, b, pulse, pulse.optString("title"), isNeeds ? "Waiting for you" : pulse.optString("point"));
        nudge(c, b, pulse, n.optString("title"), n.optString("navigate"), tag);
        m.notify(tag, 1, b.build());
        String standing = chat.replaceFirst("^chat-", "/");
        for (StatusBarNotification old : m.getActiveNotifications()) {
            String its = String.valueOf(old.getTag());
            if (old.getId() == 1 && !its.equals(tag) && its.startsWith(chat + "-") || old.getId() == 2 && its.endsWith(standing)) m.cancel(its, old.getId());
        }
    }

    /** The pulses that work, each standing there on its own; those that don't any more leave. */
    private static void going(Context c, NotificationManager m, String group, JSONObject going) throws JSONException {
        JSONArray pulses = going == null ? null : going.optJSONArray("pulses");
        SharedPreferences away = c.getSharedPreferences("away", Context.MODE_PRIVATE);
        // (Messages can overtake each other: an older one has nothing to say any more.)
        long at = going == null ? 0 : going.optLong("at"), last = away.getLong("at " + group, 0);
        if (at > 0 && at < last) return;
        if (at > 0) away.edit().putLong("at " + group, at).apply();
        Set<String> here = new HashSet<>();
        for (int i = 0; pulses != null && i < pulses.length(); i++) {
            JSONObject p = pulses.getJSONObject(i);
            String tag = group + "/" + p.getString("id"), page = going.optString("navigate");
            here.add(tag);
            boolean isNeeds = "needs".equals(p.optString("state")), hasNews = false;
            for (StatusBarNotification old : m.getActiveNotifications()) if (old.getId() == 1 && String.valueOf(old.getTag()).startsWith("chat-" + p.getString("id") + "-")) {
                if (isNeeds) hasNews = true; else m.cancel(old.getTag(), 1);
            }
            if (hasNews) { here.remove(tag); continue; }
            if (away.contains(tag)) continue;   // the person put this one away
            String link = page.contains("&chat=") ? page : page.contains("&on=") ? page.replace("&on=", "&chat=" + p.getString("id") + "&on=") : page + "&chat=" + p.getString("id");
            boolean isHeard = p.optBoolean("news");
            Notification.Builder b = base(c, isHeard ? "marks" : "progress", p.optString("title"), isNeeds ? "Needs you" : p.optString("point"), link, tag)
                .setOngoing(true).setOnlyAlertOnce(!isHeard).setColor(isNeeds ? AMBER : BLUE).setDeleteIntent(press(c, "away", tag, null, null, null));
            bar(c, b, p, p.optString("title"), isNeeds ? "Needs you" : p.optString("point"));
            // (In the head it says "in 9 min", which Android counts down by itself between two messages.)
            long ends = p.optLong("ends", 0);
            b.setShowWhen(ends > System.currentTimeMillis()).setWhen(ends);
            Bundle live = new Bundle();
            live.putBoolean("android.requestPromotedOngoing", true);
            live.putCharSequence("android.shortCriticalText", isNeeds ? "You" : p.optInt("pct") + "%");
            b.addExtras(live);
            nudge(c, b, p, p.optString("title"), link, tag);
            m.notify(tag, 2, b.build());
        }
        for (StatusBarNotification old : m.getActiveNotifications()) if (old.getId() == 2 && old.getTag() != null && old.getTag().startsWith(group + "/") && !here.contains(old.getTag())) m.cancel(old.getTag(), 2);
        SharedPreferences.Editor clean = away.edit();
        for (String tag : away.getAll().keySet()) if (tag.startsWith(group + "/") && !here.contains(tag)) clean.remove(tag);
        clean.apply();
    }

    private static Notification.Builder base(Context c, String channel, String title, String body, String link, String tag) {
        Intent open = new Intent(c, Main.class).setAction("open").setData(Uri.parse("open:" + tag)).putExtra("link", link).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return new Notification.Builder(c, channel).setSmallIcon(R.drawable.mark).setContentTitle(title).setContentText(body)
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    }

    private static void bar(Context c, Notification.Builder b, JSONObject pulse, String name, String now) throws JSONException {
        int pct = pulse.optInt("pct");
        JSONArray bar = pulse.optJSONArray("bar");
        // (In the notification's head, beside the app's name: which computer it is on, where there are more.)
        String computer = pulse.optString("computer");
        if (!computer.isEmpty()) b.setSubText(computer);
        boolean isNeeds = "needs".equals(pulse.optString("state"));
        if (!isNeeds) b.setContentTitle(name + " \u00b7 " + pct + "%");   // (one that waits has that in its title)
        if (bar == null || bar.length() == 0) b.setProgress(100, pct, false);
        else if (!LiveBar.put(b, bar)) DrawnBar.put(c, b, name, now, pct, bar, isNeeds ? AMBER : BLUE);
    }

    private static void nudge(Context c, Notification.Builder b, JSONObject pulse, String title, String link, String tag) {
        String to = pulse == null ? "" : pulse.optString("nudge");
        if (!to.isEmpty()) b.addAction(new Notification.Action.Builder((Icon) null, "Nudge", press(c, "nudge", tag, to, title, link)).build());
    }

    private static PendingIntent press(Context c, String what, String tag, String to, String title, String link) {
        Intent i = new Intent(c, Presses.class).setAction(what).setData(Uri.parse(what + ":" + tag)).putExtra("tag", tag).putExtra("to", to).putExtra("title", title).putExtra("link", link);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** How a Nudge went, on a line of its own that leaves by itself: the pulse stays as it is. */
    static void nudged(Context c, String title, String link, String tag, boolean did) {
        Notification.Builder b = base(c, "progress", title, did ? "Nudged. It checks its progress now." : "Couldn\u2019t nudge it. Is the computer on?", link, "nudge-" + tag);
        manager(c).notify("nudge-" + tag, 3, b.setAutoCancel(true).setColor(BLUE).setTimeoutAfter(6000).build());
    }

    static void putAway(Context c, String tag) { c.getSharedPreferences("away", Context.MODE_PRIVATE).edit().putBoolean(tag, true).apply(); }

    /** The app is open: the standing ones have nothing to add to it. */
    static void quiet(Context c) {
        NotificationManager m = manager(c);
        for (StatusBarNotification old : m.getActiveNotifications()) if (old.getId() == 2) m.cancel(old.getTag(), 2);
    }
}
