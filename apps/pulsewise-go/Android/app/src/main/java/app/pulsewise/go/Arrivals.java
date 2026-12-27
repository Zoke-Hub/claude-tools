// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * What Google hands over: a message from one of the computers, or another address for this phone.
 * Needs: Google, Kept, Notices. Gives: nothing to the others; Android wakes it.
 */
public final class Arrivals extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        Kept kept = new Kept(context);
        if ("com.google.android.c2dm.intent.REGISTRATION".equals(intent.getAction())) {
            // (The page tells the computers of it when it is opened next.)
            String address = Google.addressIn(intent.getStringExtra("registration_id"), kept);
            if (address != null) kept.setEndpoint(address);
            return;
        }
        byte[] body = intent.getByteArrayExtra("rawData");
        if (intent.getExtras() != null) Google.gotIt(context, intent.getExtras());
        if (body == null || kept.channel().isEmpty() || !("wp:" + kept.channel()).equals(intent.getStringExtra("subtype"))) return;
        try {
            Notices.show(context, new JSONObject(new String(kept.open(body), StandardCharsets.UTF_8)));
        } catch (Exception e) {   // one that can't be read is no reason to stop
            Log.w("PulseWiseGo", "a message couldn't be shown: " + e.getClass().getSimpleName());
        }
    }
}
