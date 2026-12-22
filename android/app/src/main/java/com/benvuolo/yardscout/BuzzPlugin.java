package com.benvuolo.yardscout;

import android.os.Build;
import android.view.HapticFeedbackConstants;
import android.view.View;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Touch feedback (2026-12-22) — the Android twin of BuzzPlugin in
 * ios/App/App/MainViewController.swift. Uses the system's own touch feedback,
 * which needs no permission and stays silent when the person has turned touch
 * vibration off. docs/app.js (buzz) decides when.
 *
 *   feel({ kind: "off" | "add" | "win" }) -> {}
 */
@CapacitorPlugin(name = "Buzz")
public class BuzzPlugin extends Plugin {

    @PluginMethod
    public void feel(PluginCall call) {
        final int effect = effectFor(call.getString("kind", "off"), Build.VERSION.SDK_INT);
        final View view = getBridge() == null ? null : getBridge().getWebView();
        if (view != null) view.post(() -> view.performHapticFeedback(effect));
        call.resolve();
    }

    /** CONFIRM exists from Android 11 (API 30); older phones get the long-press feel. */
    static int effectFor(String kind, int sdk) {
        if ("win".equals(kind)) return sdk >= 30 ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.LONG_PRESS;
        if ("add".equals(kind)) return HapticFeedbackConstants.CONTEXT_CLICK;
        return HapticFeedbackConstants.CLOCK_TICK;
    }
}
