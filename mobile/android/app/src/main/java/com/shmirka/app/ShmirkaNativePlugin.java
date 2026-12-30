package com.shmirka.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.WebView;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** What the web app (client/src/native/native.ts) asks the Android shell for. */
@CapacitorPlugin(name = "ShmirkaNative")
public class ShmirkaNativePlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            PackageInfo p = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            ret.put("version", p.versionName);
            ret.put("versionCode", Build.VERSION.SDK_INT >= 28 ? (int) p.getLongVersionCode() : p.versionCode);
        } catch (PackageManager.NameNotFoundException e) {
            ret.put("version", "?");
            ret.put("versionCode", 0);
        }
        // Built with google-services.json (Firebase) → push notifications can work.
        ret.put("firebase", getContext().getResources().getIdentifier("google_app_id", "string", getContext().getPackageName()) != 0);
        call.resolve(ret);
    }

    /** Keep the call alive with the screen off: a foreground service with an ongoing notification. */
    @PluginMethod
    public void startCall(PluginCall call) {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            // Android 14+ refuses a microphone service without the permission; the page asks for it
            // when it opens the mic, so this only happens in a call that never got the mic.
            call.resolve();
            return;
        }
        try {
            CallService.start(getContext(), call.getString("title", "ШмиркаТа"), call.getString("text", ""));
            keepPageAwake(true);
            askBatteryOnce();
            call.resolve();
        } catch (Exception e) {
            call.reject("could not start the call service", e);
        }
    }

    @PluginMethod
    public void stopCall(PluginCall call) {
        CallService.stop(getContext());
        keepPageAwake(false);
        call.resolve();
    }

    /**
     * (1.1.0) The page runs in WebView's own renderer process, whose priority drops as soon as the app isn't on
     * screen — the foreground call service kept OUR process alive, not the page's, so it could stall for minutes
     * with the screen off and the server dropped the call. In a call the renderer stays important.
     */
    private void keepPageAwake(boolean on) {
        if (Build.VERSION.SDK_INT < 26 || getBridge() == null) return;
        getActivity().runOnUiThread(() -> {
            try {
                WebView wv = getBridge().getWebView();
                if (wv != null) wv.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, !on);
            } catch (Exception ignored) {
            }
        });
    }

    /** Once per install: ask Android to leave the app out of battery optimisation (Samsung puts apps to sleep). */
    private void askBatteryOnce() {
        if (Build.VERSION.SDK_INT < 23) return;
        try {
            Context ctx = getContext();
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm == null || pm.isIgnoringBatteryOptimizations(ctx.getPackageName())) return;
            SharedPreferences prefs = ctx.getSharedPreferences("shmirka", Context.MODE_PRIVATE);
            if (prefs.getBoolean("askedBattery", false)) return;
            prefs.edit().putBoolean("askedBattery", true).apply();
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + ctx.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        } catch (Exception ignored) {
        }
    }

    /** Is the app left out of battery optimisation? (Settings shows a hint when it isn't.) */
    @PluginMethod
    public void batteryStatus(PluginCall call) {
        JSObject ret = new JSObject();
        boolean ok = true;
        if (Build.VERSION.SDK_INT >= 23) {
            PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            ok = pm == null || pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        }
        ret.put("unrestricted", ok);
        call.resolve(ret);
    }

    /** Open the system dialog / app battery settings. */
    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        try {
            Context ctx = getContext();
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + ctx.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                ctx.startActivity(i);
            } catch (Exception e) {
                Intent s = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + ctx.getPackageName()));
                s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(s);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("could not open settings", e);
        }
    }

    /** Open a link in the phone's browser (Google sign-in refuses to run inside the app). */
    @PluginMethod
    public void openExternal(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !(url.startsWith("https://") || url.startsWith("http://"))) {
            call.reject("bad url");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }
}
