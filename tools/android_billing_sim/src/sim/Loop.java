package sim;

import java.util.PriorityQueue;

/**
 * The simulation's only "thread": a virtual clock and a queue of tasks
 * (Handler posts, runOnUiThread, fake Play answers). Nothing sleeps; time
 * jumps to the next due task.
 */
public final class Loop {
    private Loop() {}

    private static final class Task {
        final long due;
        final long seq;
        final Runnable r;
        Task(long due, long seq, Runnable r) { this.due = due; this.seq = seq; this.r = r; }
    }

    private static final PriorityQueue<Task> QUEUE = new PriorityQueue<>(
        (a, b) -> a.due != b.due ? Long.compare(a.due, b.due) : Long.compare(a.seq, b.seq));
    private static long now;
    private static long seq;

    public static void reset() {
        QUEUE.clear();
        now = 1_000_000_000L;
        seq = 0;
    }

    public static long now() { return now; }

    public static void post(Runnable r, long delayMs) {
        QUEUE.add(new Task(now + Math.max(0L, delayMs), seq++, r));
    }

    /** Run every task due in the next {@code ms} of virtual time; the clock ends there. */
    public static void advance(long ms) {
        long end = now + ms;
        int n = 0;
        while (!QUEUE.isEmpty() && QUEUE.peek().due <= end) {
            Task t = QUEUE.poll();
            now = t.due;
            t.r.run();
            if (++n > 100_000) throw new IllegalStateException("runaway task loop");
        }
        now = end;
    }

    /** Run until nothing is queued (at most 10 virtual minutes). */
    public static void drain() {
        advance(10L * 60L * 1000L);
        if (!QUEUE.isEmpty()) throw new IllegalStateException("tasks still queued after 10 virtual minutes");
    }
}
