package com.getcapacitor;

/** Stand-in: records how the call was answered, and how often. */
public class PluginCall {
    public int answers;
    public JSObject resolved;
    public String rejected;

    public void resolve(JSObject o) { answers++; resolved = o; }
    public void resolve() { resolve(new JSObject()); }
    public void reject(String message) { answers++; rejected = message; }
}
