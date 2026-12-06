package com.benvuolo.yardscout;

import java.util.ArrayList;
import java.util.List;

/**
 * One Play Billing connection attempt at a time, shared by every call that
 * needs it (2026-12-06, Android checkout fix).
 *
 * Before, each plugin call that found the client not ready called
 * startConnection itself. Two calls at once (the Pro sheet loading the
 * price while the launch check or a Subscribe tap also needs the client)
 * meant a second startConnection while the first was still connecting, and
 * Play answers that with DEVELOPER_ERROR ("Client is already in the process
 * of connecting"), which the app counted as a store error.
 *
 * Now a caller joins the queue; only the first one in starts the
 * connection, and everyone waiting is told the outcome together. A waiter
 * that has waited longer than its limit is failed on its own (the setup
 * answer never came), so no JS call hangs. When the last waiter has timed
 * out, the attempt is abandoned: the next caller starts a fresh one instead
 * of waiting on a connection that may never answer, and a retry that was
 * scheduled for the abandoned attempt does nothing (generation numbers).
 *
 * Thread-safe; it never calls back while holding its lock (the plugin runs
 * the returned waiters). Plain Java with no Android types, tested offline
 * (ConnectionGateTest.java).
 */
public final class ConnectionGate<W> {
    private static final class Entry<W> {
        final W waiter;
        final long deadline;
        Entry(W waiter, long deadline) { this.waiter = waiter; this.deadline = deadline; }
    }

    private final List<Entry<W>> waiting = new ArrayList<>();
    private boolean connecting;
    private int attempt;
    private int generation;

    /**
     * Add a waiter that gives up at {@code deadlineMs}. True when the caller
     * must start a connection now (none in flight); false when one already is.
     */
    public synchronized boolean join(W waiter, long deadlineMs) {
        waiting.add(new Entry<>(waiter, deadlineMs));
        if (connecting) return false;
        connecting = true;
        attempt = 1;
        generation++;
        return true;
    }

    /** Which connection attempt is in flight (changes with every new one). */
    public synchronized int generation() { return generation; }

    /**
     * A retry scheduled during attempt {@code gen} is due: start it? False
     * when that attempt already ended or was abandoned, or nobody waits any
     * more (then the attempt ends here).
     */
    public synchronized boolean retryWanted(int gen) {
        if (!connecting || gen != generation) return false;
        if (waiting.isEmpty()) {
            connecting = false;
            attempt = 0;
            return false;
        }
        return true;
    }

    /** The try number of the connection in flight (1 = first). */
    public synchronized int attempt() { return attempt; }

    /** A retry of the connection is about to start: the next try number. */
    public synchronized int nextAttempt() { return ++attempt; }

    /** Is a connection attempt in flight? */
    public synchronized boolean isConnecting() { return connecting; }

    /** The attempt ended (connected, or failed for good): every waiter, to be
     *  told the outcome. The next join starts a new connection. */
    public synchronized List<W> settle() {
        connecting = false;
        attempt = 0;
        List<W> out = new ArrayList<>(waiting.size());
        for (Entry<W> e : waiting) out.add(e.waiter);
        waiting.clear();
        return out;
    }

    /** Waiters past their deadline at {@code nowMs}, removed from the queue
     *  (to be failed by the caller). The attempt stays in flight while anyone
     *  still waits; when the last waiter leaves this way it is abandoned. */
    public synchronized List<W> expire(long nowMs) {
        List<W> out = new ArrayList<>();
        for (int i = waiting.size() - 1; i >= 0; i--) {
            Entry<W> e = waiting.get(i);
            if (nowMs >= e.deadline) {
                out.add(0, e.waiter);
                waiting.remove(i);
            }
        }
        if (!out.isEmpty() && waiting.isEmpty() && connecting) {
            connecting = false;
            attempt = 0;
        }
        return out;
    }

    /** How many callers are waiting. */
    public synchronized int size() { return waiting.size(); }
}
