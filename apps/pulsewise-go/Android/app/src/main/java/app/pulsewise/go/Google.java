// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;

/**
 * Asks Google Play services on this phone for an address the computers can send to, signed with a computer's own key as web pages do
 * it, so no account of the app's maker is in between. How it is asked follows UnifiedPush's embedded FCM distributor (Apache 2.0,
 * codeberg.org/UnifiedPush/android-embedded_fcm_distributor).
 * Needs: Kept. Gives: register, unregister, gotIt, addressIn.
 */
final class Google {
    private static final String SERVICES = "com.google.android.gms";
    private static final int SEND = 1, GOT_IT = 2;
    private static final long PATIENCE = 15000;

    interface Answer { void is(String endpoint); }   // null when it didn't work

    private Google() { }

    static void register(Context context, Kept kept, Answer answer) {
        ask(context, SEND, false, wish(kept, "0", false), said -> answer.is(said == null ? null : addressIn(said.getString("registration_id"), kept)));
    }

    static void unregister(Context context, Kept kept) {
        if (!kept.channel().isEmpty()) ask(context, SEND, false, wish(kept, "2", true), said -> { });
    }

    /** Google sends a message again that nobody says has come. */
    static void gotIt(Context context, Bundle message) {
        Bundle data = new Bundle();
        if (message.getString("google.message_id") != null) data.putString("google.message_id", message.getString("google.message_id"));
        if (message.containsKey("google.product_id")) data.putInt("google.product_id", message.getInt("google.product_id"));
        data.putBoolean("supports_message_handled", true);
        ask(context, GOT_IT, true, data, said -> { });
    }

    /** "kind:channel:token", as it was asked for. */
    static String addressIn(String registration, Kept kept) {
        String[] parts = registration == null ? new String[0] : registration.split(":", 3);
        return parts.length == 3 && parts[1].equals(kept.channel()) && !parts[2].isEmpty() && !parts[2].equals("app.pulsewise.go") ? "https://fcm.googleapis.com/fcm/send/" + parts[2] : null;
    }

    private static Bundle wish(Kept kept, String kind, boolean isOver) {
        Bundle b = new Bundle();
        b.putString("scope", "GCM");
        for (String name : new String[] {"sender", "subscription", "X-subscription"}) b.putString(name, kept.sender());
        for (String name : new String[] {"subtype", "X-subtype"}) b.putString(name, "wp:" + kept.channel());
        b.putString("kid", kind + ":" + kept.channel());
        if (isOver) b.putString("delete", "1");
        return b;
    }

    private interface Said { void is(Bundle data); }

    private static void ask(Context anyContext, int what, boolean isOneWay, Bundle data, Said said) {
        Context context = anyContext.getApplicationContext();
        Handler main = new Handler(Looper.getMainLooper());
        ServiceConnection[] line = new ServiceConnection[1];
        boolean[] isOver = new boolean[1];
        Said once = answer -> {
            if (isOver[0]) return;
            isOver[0] = true;
            main.removeCallbacksAndMessages(null);
            try { context.unbindService(line[0]); } catch (IllegalArgumentException e) { /* never bound */ }
            said.is(answer);
        };
        Messenger back = new Messenger(new Handler(Looper.getMainLooper(), message -> {
            Bundle all = message.getData();
            once.is(all.getBoolean("unsupported") ? null : isOneWay ? all : all.getBundle("data"));
            return true;
        }));
        line[0] = new ServiceConnection() {
            @Override public void onServiceConnected(ComponentName name, IBinder binder) {
                Bundle all = new Bundle();
                all.putBoolean("oneWay", isOneWay);
                all.putString("pkg", context.getPackageName());
                all.putBundle("data", data);
                Message message = Message.obtain();
                message.what = what;
                message.arg1 = 1;
                message.replyTo = back;
                message.setData(all);
                try { new Messenger(binder).send(message); } catch (RemoteException e) { once.is(null); }
            }
            @Override public void onServiceDisconnected(ComponentName name) { once.is(null); }
            @Override public void onNullBinding(ComponentName name) { once.is(null); }
            @Override public void onBindingDied(ComponentName name) { once.is(null); }
        };
        main.postDelayed(() -> once.is(null), PATIENCE);
        try {
            if (!context.bindService(new Intent("com.google.android.c2dm.intent.REGISTER").setPackage(SERVICES), line[0], Context.BIND_AUTO_CREATE)) once.is(null);
        } catch (SecurityException e) { once.is(null); }
    }
}
