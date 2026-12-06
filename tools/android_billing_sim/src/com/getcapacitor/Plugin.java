package com.getcapacitor;

/** Simulation stand-in for Capacitor's Plugin base class. */
public class Plugin {
    /** The activity the simulation hands the plugin (null = app in the background). */
    public static android.app.Activity simActivity = new android.app.Activity();
    public void load() {}
    public android.content.Context getContext() { return null; }
    public android.app.Activity getActivity() { return simActivity; }
}
