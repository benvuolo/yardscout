package com.getcapacitor;

/** Stand-in for Capacitor's Plugin base class. */
public class Plugin {
    /** The context the simulation hands the plugin (null = none yet). */
    public static android.content.Context simContext = new android.content.Context();
    public android.content.Context getContext() { return simContext; }
}
