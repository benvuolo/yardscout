package com.getcapacitor;

/** Simulation stand-in: records how the call was answered, and how often. */
public class PluginCall {
    private final String productId;
    public int answers;
    public JSObject resolved;
    public String rejectMessage;
    public String rejectCode;
    public JSObject rejectData;

    public PluginCall(String productId) { this.productId = productId; }

    public String getString(String k) { return "productId".equals(k) ? productId : null; }

    public void resolve(JSObject o) { answers++; resolved = o; }
    public void resolve() { resolve(new JSObject()); }

    public void reject(String m, String c, Exception e, JSObject d) {
        answers++;
        rejectMessage = m;
        rejectCode = c;
        rejectData = d;
    }
    public void reject(String m, String c, Exception e) { reject(m, c, e, null); }
    public void reject(String m, Exception e, JSObject d) { reject(m, null, e, d); }
    public void reject(String m, String c, JSObject d) { reject(m, c, null, d); }
    public void reject(String m, JSObject d) { reject(m, null, null, d); }
    public void reject(String m, Exception e) { reject(m, null, e, null); }
    public void reject(String m, String c) { reject(m, c, null, null); }
    public void reject(String m) { reject(m, null, null, null); }
}
