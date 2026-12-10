package com.benvuolo.yardscout;

import android.provider.Settings;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.reflect.Method;
import java.lang.reflect.Modifier;

/**
 * AppEnvPlugin on simulated phones (2026-12-10). Google's Firebase Test Lab
 * phones (Play's pre-launch report) hold the system setting
 * "firebase.test.lab" = "true"; every other phone is a customer's. The web
 * shell asks window.Capacitor.Plugins.AppEnv.testDevice() and drops its
 * counts only on { testDevice: true }.
 */
public final class AppEnvSim {
    private static int failures;

    private static void check(String name, boolean ok, String detail) {
        java.lang.System.out.println((ok ? "PASS  " : "FAIL  ") + name + (ok ? "" : " — " + detail));
        if (!ok) failures++;
    }

    /** One launch: the phone holds `value` (or the read throws), the web shell asks once. */
    private static PluginCall ask(String value, RuntimeException failure, boolean hasContext) {
        Settings.System.value = value;
        Settings.System.failure = failure;
        Settings.System.asked = null;
        Plugin.simContext = hasContext ? new android.content.Context() : null;
        PluginCall call = new PluginCall();
        new AppEnvPlugin().testDevice(call);
        return call;
    }

    private static Object answer(PluginCall c) {
        return c.resolved == null ? null : c.resolved.get("testDevice");
    }

    public static void main(String[] args) throws Exception {
        // How Capacitor finds the plugin: the annotation's name and the public
        // @PluginMethod method the web shell calls by name.
        CapacitorPlugin cp = AppEnvPlugin.class.getAnnotation(CapacitorPlugin.class);
        check("the plugin is named AppEnv (window.Capacitor.Plugins.AppEnv)", cp != null && "AppEnv".equals(cp.name()),
              String.valueOf(cp == null ? null : cp.name()));
        Method m = AppEnvPlugin.class.getMethod("testDevice", PluginCall.class);
        check("testDevice is a public @PluginMethod", m.isAnnotationPresent(PluginMethod.class) && Modifier.isPublic(m.getModifiers()), m.toString());
        check("it extends Capacitor's Plugin (kept by Capacitor's R8 rules)", Plugin.class.isAssignableFrom(AppEnvPlugin.class), "");

        PluginCall lab = ask("true", null, true);
        check("Test Lab phone (firebase.test.lab = \"true\") -> { testDevice: true }",
              Boolean.TRUE.equals(answer(lab)) && lab.answers == 1 && lab.rejected == null, lab.resolved + " answers=" + lab.answers);
        check("it reads exactly the setting Firebase documents", "firebase.test.lab".equals(Settings.System.asked), String.valueOf(Settings.System.asked));

        PluginCall customer = ask(null, null, true);
        check("a customer's phone (no such setting) -> { testDevice: false }",
              Boolean.FALSE.equals(answer(customer)) && customer.answers == 1, customer.resolved + " answers=" + customer.answers);
        for (String other : new String[] {"false", "", "TRUE", "True", "1", " true", "true "}) {
            PluginCall c = ask(other, null, true);
            check("setting \"" + other + "\" is not Test Lab's -> false", Boolean.FALSE.equals(answer(c)) && c.answers == 1, String.valueOf(c.resolved));
        }
        PluginCall locked = ask("true", new SecurityException("denied"), true);
        check("a read that throws -> false, answered once (never left hanging)",
              Boolean.FALSE.equals(answer(locked)) && locked.answers == 1 && locked.rejected == null, locked.resolved + " answers=" + locked.answers);
        PluginCall noCtx = ask("true", null, false);
        check("no context yet -> false, answered once", Boolean.FALSE.equals(answer(noCtx)) && noCtx.answers == 1, String.valueOf(noCtx.resolved));
        check("the answer holds only testDevice", customer.resolved != null && customer.resolved.map.keySet().size() == 1, String.valueOf(customer.resolved));

        java.lang.System.out.println(failures == 0 ? "\nALL PASS" : "\n" + failures + " FAILURES");
        java.lang.System.exit(failures == 0 ? 0 : 1);
    }
}
