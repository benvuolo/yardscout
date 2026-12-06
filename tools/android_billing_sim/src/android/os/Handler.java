package android.os;

/** Simulation stand-in: posts go to the virtual clock in sim.Loop. */
public class Handler {
    public Handler(Looper looper) {}
    public boolean post(Runnable r) { sim.Loop.post(r, 0L); return true; }
    public boolean postDelayed(Runnable r, long delayMillis) { sim.Loop.post(r, delayMillis); return true; }
}
