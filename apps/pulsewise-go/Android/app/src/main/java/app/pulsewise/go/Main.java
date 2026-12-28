// PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
package app.pulsewise.go;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.File;
import java.security.GeneralSecurityException;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The page of PulseWise Go in an app of its own, and what the page can ask of the phone there (page/app.js).
 * Needs: Kept, Carried, Google, Notices. Gives: nothing to the others; notifications open it.
 */
public final class Main extends Activity {
    // Only a computer of a person's own part of Tailscale, with a key in its link.
    private static final Pattern PAGE = Pattern.compile("https://[a-z0-9.-]+\\.ts\\.net/#[A-Za-z0-9_-]{32,64}(&[a-z]+=[A-Za-z0-9.-]+)*");
    private Kept kept;
    private WebView web;
    private FrameLayout all;
    private String asked;   // the page's question that waits for the person's yes to notifications

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        kept = new Kept(this);
        all = new FrameLayout(this);
        all.setBackgroundColor(Color.BLACK);
        // (The app reaches behind the phone's own bars; the page stays between them.)
        all.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return view.onApplyWindowInsets(insets);
        });
        setContentView(all);
        take(getIntent());
    }

    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); take(intent); }

    /** Opened from its icon, from a notification, or with a computer's link from the page in the browser. */
    private void take(Intent intent) {
        Uri from = intent.getData();
        if (from != null && "pulsewisego".equals(from.getScheme())) {
            String page = "https" + from.toString().substring("pulsewisego".length());
            if (!PAGE.matcher(page).matches()) { hint("That link isn\u2019t one of PulseWise Go. Open the page in your browser and press Get the app there."); return; }
            if (kept.page().isEmpty() || kept.page().equals(Kept.page(page))) {
                boolean isOther = web != null && !page.contains("&w=" + kept.word());   // (the open page goes by the old word)
                kept.setPage(page);
                show(kept.page());
                if (isOther) web.reload();
                return;
            }
            // (Any page in a browser can call this app: it doesn't move to another computer without a word.)
            new AlertDialog.Builder(this).setTitle("Use this computer?").setMessage(from.getHost() + " takes the place of " + Uri.parse(kept.page()).getHost() + " in this app.")
                .setPositiveButton("Use it", (d, w) -> { stop(); kept.setPage(page); show(kept.page()); }).setNegativeButton("Cancel", (d, w) -> { if (web == null) show(kept.page()); }).show();
            return;
        }
        // The first time: the computer it was fetched from put its link into the app's own file.
        if (kept.page().isEmpty()) {
            String carried = Carried.link(new File(getPackageCodePath()));
            if (PAGE.matcher(carried).matches()) kept.setPage(carried);
        }
        String link = intent.getStringExtra("link");
        if (kept.page().isEmpty()) hint("Scan the code on your computer with this phone\u2019s camera. On the page that opens, press Get the app.");
        else show(link != null && PAGE.matcher(link).matches() && isOurs(Uri.parse(link)) ? link : kept.page());
    }

    private boolean isOurs(Uri to) { return "https".equals(to.getScheme()) && String.valueOf(to.getHost()).equals(Uri.parse(kept.page()).getHost()); }

    private void hint(String words) {
        TextView text = new TextView(this);
        int edge = (int) (32 * getResources().getDisplayMetrics().density);
        text.setText(words);
        text.setTextColor(0xFFECECEC);
        text.setTextSize(18);
        text.setGravity(Gravity.CENTER);
        text.setPadding(edge, edge, edge, edge);
        all.removeAllViews();
        web = null;
        all.addView(text);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void show(String link) {
        if (web == null) {
            web = new WebView(this);
            web.setBackgroundColor(Color.BLACK);
            web.getSettings().setJavaScriptEnabled(true);
            web.getSettings().setDomStorageEnabled(true);
            web.getSettings().setAllowFileAccess(false);
            web.getSettings().setAllowContentAccess(false);
            web.addJavascriptInterface(new Phone(), "PulseWiseApp");
            web.setWebViewClient(new WebViewClient() {
                /** Nothing but the person's own page is shown in here, as that can ask things of the phone. */
                @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    boolean isApp = String.valueOf(request.getUrl().getPath()).endsWith(".apk");   // (a newer one: the browser fetches it)
                    if (isOurs(request.getUrl()) && !isApp) return false;
                    if ("https".equals(request.getUrl().getScheme())) startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
                    return true;
                }
            });
            all.removeAllViews();
            all.addView(web);
        } else if (link.equals(kept.page())) {
            return;   // it is open already, where the person left it
        }
        web.loadUrl(link);
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }

    private boolean isAllowed() { return getSystemService(NotificationManager.class).areNotificationsEnabled(); }
    private void stop() { Google.unregister(this, kept); kept.forget(); }

    private void answer(String question, String words) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.pulsewiseAppSays?.(" + JSONObject.quote(question) + "," + JSONObject.quote(words) + ")", null); });
    }

    @Override public void onRequestPermissionsResult(int code, String[] what, int[] how) {
        super.onRequestPermissionsResult(code, what, how);
        if (asked != null) { answer(asked, isAllowed() ? "granted" : "denied"); asked = null; }
    }

    /** What the page can ask. Each question has a name, and its answer comes back under that. */
    private final class Phone {
        @JavascriptInterface public String state() {
            try {
                return new JSONObject().put("version", BuildConfig.VERSION_NAME).put("word", kept.word()).put("android", Build.VERSION.SDK_INT).put("permission", isAllowed() ? "granted" : "default").put("endpoint", kept.endpoint()).put("p256dh", kept.publicKey()).put("auth", kept.secret()).toString();
            } catch (JSONException e) { return "{}"; }
        }

        @JavascriptInterface public void allow(String question) {
            runOnUiThread(() -> {
                if (isAllowed()) answer(question, "granted");
                else if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    asked = question;
                    requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
                } else answer(question, "denied");
            });
        }

        /** An address for messages signed with that computer's key; "" when Google gives none. */
        @JavascriptInterface public void subscribe(String question, String sender) {
            runOnUiThread(() -> {
                if (!sender.matches("[A-Za-z0-9_-]{80,100}")) { answer(question, ""); return; }
                try {
                    if (!sender.equals(kept.sender())) { stop(); kept.begin(sender); }
                } catch (GeneralSecurityException e) { answer(question, ""); return; }
                Google.register(Main.this, kept, address -> {
                    if (address != null) kept.setEndpoint(address);
                    answer(question, address == null ? "" : address);
                });
            });
        }

        @JavascriptInterface public void unsubscribe() { runOnUiThread(() -> { stop(); Notices.quiet(Main.this); }); }
        @JavascriptInterface public void quiet() { runOnUiThread(() -> Notices.quiet(Main.this)); }
    }
}
