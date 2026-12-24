package com.benvuolo.yardscout;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Is this phone one of Google's test devices? (2026-12-10)
 *
 * Google Play's pre-launch report installs every upload on Firebase Test Lab
 * phones and taps through the app; 1.13.6's run was counted as customers
 * (12-06: 17 first visits, 15 Pro sheet opens, 14 Play failure codes). Test
 * Lab phones carry the system setting "firebase.test.lab" = "true"
 * (Firebase's documented check). docs/app.js asks once at launch and does
 * not count visits from a test device. The iPhone twin is AppEnvPlugin in
 * ios/App/App/MainViewController.swift (TestFlight and App Review).
 *
 *   testDevice() -> { testDevice: boolean, version, build, from }
 *
 * Only a positive answer silences a phone: no setting, any other value or a
 * failed read is a customer's phone.
 *
 * version ("1.13.9"), build ("57") and from (2026-12-24): some of the phones
 * that try an upload for Google do not carry the setting, so the app counts
 * failures under its build and where it was installed from. from is "play"
 * (Google Play installed it), "none" (nobody is named as the installer),
 * "adb" (a computer), "other", or "unknown" when Android does not say.
 */
@CapacitorPlugin(name = "AppEnv")
public class AppEnvPlugin extends Plugin {

    static final String TEST_LAB_SETTING = "firebase.test.lab";

    @PluginMethod
    public void testDevice(PluginCall call) {
        Context context = getContext();
        JSObject r = new JSObject();
        r.put("testDevice", isTestLab(readTestLabSetting(context)));
        try {
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            r.put("version", info.versionName);
            r.put("build", String.valueOf(info.versionCode));
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            // Without a version the app sends no per-build counts.
        }
        r.put("from", readInstalledFrom(context));
        call.resolve(r);
    }

    @SuppressWarnings("deprecation")   // getInstallerPackageName: Android 10 and older
    static String readInstalledFrom(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            String own = context.getPackageName();
            return installedFrom(Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? pm.getInstallSourceInfo(own).getInstallingPackageName()
                : pm.getInstallerPackageName(own));
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            return "unknown";
        }
    }

    static String installedFrom(String installer) {
        if (installer == null || installer.isEmpty()) return "none";
        switch (installer) {
            case "com.android.vending":            // Google Play
            case "com.google.android.feedback":    // Google Play on very old phones
                return "play";
            case "com.android.shell":
                return "adb";
            default:
                return "other";
        }
    }

    static String readTestLabSetting(Context context) {
        if (context == null) return null;
        try {
            return Settings.System.getString(context.getContentResolver(), TEST_LAB_SETTING);
        } catch (RuntimeException e) {
            return null;
        }
    }

    static boolean isTestLab(String setting) {
        return "true".equals(setting);
    }
}
