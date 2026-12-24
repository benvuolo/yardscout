package com.benvuolo.yardscout;

import android.content.Context;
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
 *   testDevice() -> { testDevice: boolean }
 *
 * Only a positive answer silences a phone: no setting, any other value or a
 * failed read is a customer's phone.
 */
@CapacitorPlugin(name = "AppEnv")
public class AppEnvPlugin extends Plugin {

    static final String TEST_LAB_SETTING = "firebase.test.lab";

    @PluginMethod
    public void testDevice(PluginCall call) {
        JSObject r = new JSObject();
        r.put("testDevice", isTestLab(readTestLabSetting(getContext())));
        call.resolve(r);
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
