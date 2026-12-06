package com.getcapacitor;

import java.util.LinkedHashMap;
import java.util.Map;

/** Simulation stand-in for Capacitor's JSObject: an ordered map. */
public class JSObject {
    public final Map<String, Object> map = new LinkedHashMap<>();
    public JSObject put(String k, boolean v) { map.put(k, v); return this; }
    public JSObject put(String k, int v) { map.put(k, v); return this; }
    public JSObject put(String k, long v) { map.put(k, v); return this; }
    public JSObject put(String k, double v) { map.put(k, v); return this; }
    public JSObject put(String k, String v) { map.put(k, v); return this; }
    public JSObject put(String k, Object v) { map.put(k, v); return this; }
    public Object get(String k) { return map.get(k); }
    @Override public String toString() { return map.toString(); }
}
