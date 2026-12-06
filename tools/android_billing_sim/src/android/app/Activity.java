package android.app;

/** Simulation stand-in: runOnUiThread is a task on the virtual clock (the
 *  plugin's calls do not run on the UI thread on a phone either). */
public class Activity extends android.content.Context {
    public void runOnUiThread(Runnable r) { sim.Loop.post(r, 0L); }
}
