package com.benvuolo.yardscout;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import org.junit.Test;

/** ConnectionGate: one Play connection attempt shared by every caller (2026-12-06). */
public class ConnectionGateTest {

    @Test
    public void onlyTheFirstCallerStartsTheConnection() {
        ConnectionGate<String> g = new ConnectionGate<>();
        assertTrue(g.join("price", 100));      // the Pro sheet: starts it
        assertFalse(g.join("subscribe", 100)); // a Subscribe tap meanwhile: waits, no second start
        assertFalse(g.join("entitled", 100));
        assertTrue(g.isConnecting());
        assertEquals(3, g.size());
    }

    @Test
    public void everyoneWaitingIsToldTogether() {
        ConnectionGate<String> g = new ConnectionGate<>();
        g.join("price", 100);
        g.join("subscribe", 100);
        assertEquals(Arrays.asList("price", "subscribe"), g.settle());
        assertFalse(g.isConnecting());
        assertEquals(0, g.size());
        assertTrue(g.join("later", 100));      // a new connection after it settled
    }

    @Test
    public void retriesCountUpAndResetOnSettle() {
        ConnectionGate<String> g = new ConnectionGate<>();
        g.join("a", 100);
        assertEquals(1, g.attempt());
        assertEquals(2, g.nextAttempt());
        assertEquals(3, g.nextAttempt());
        g.settle();
        assertEquals(0, g.attempt());
        g.join("b", 100);
        assertEquals(1, g.attempt());
    }

    @Test
    public void aWaiterPastItsDeadlineIsFailedAloneAndTheAttemptGoesOn() {
        ConnectionGate<String> g = new ConnectionGate<>();
        g.join("early", 100);
        g.join("late", 500);
        assertEquals(Collections.singletonList("early"), g.expire(100));
        assertTrue(g.isConnecting());
        assertEquals(Collections.<String>emptyList(), g.expire(499));
        List<String> rest = g.settle();
        assertEquals(Collections.singletonList("late"), rest);
    }

    @Test
    public void whenTheLastWaiterTimesOutTheAttemptIsAbandoned() {
        // Play never answered: the next caller must start a new connection,
        // not wait on the dead one (and fail 15 s later, every time).
        ConnectionGate<String> g = new ConnectionGate<>();
        g.join("price", 100);
        assertEquals(Collections.singletonList("price"), g.expire(100));
        assertFalse(g.isConnecting());
        assertTrue(g.join("subscribe", 900));
    }

    @Test
    public void aRetryForAnAbandonedOrFinishedAttemptDoesNothing() {
        ConnectionGate<String> g = new ConnectionGate<>();
        g.join("price", 100);
        int first = g.generation();
        assertTrue(g.retryWanted(first));          // still waiting: retry
        g.expire(100);                             // abandoned
        g.join("subscribe", 900);                  // a new attempt
        assertFalse(g.retryWanted(first));         // the old retry must not start a 2nd connection
        assertTrue(g.retryWanted(g.generation()));
        g.settle();
        assertFalse(g.retryWanted(g.generation()));
    }

    @Test
    public void aRetryWithNobodyLeftEndsTheAttempt() {
        ConnectionGate<String> g = new ConnectionGate<>();
        g.join("a", 100);
        int gen = g.generation();
        g.expire(50);                              // nobody expired yet
        assertTrue(g.isConnecting());
        // the waiter was served some other way and left the queue
        g.settle();
        g.join("b", 100);
        g.expire(100);
        assertFalse(g.retryWanted(gen));
        assertFalse(g.isConnecting());
    }

    @Test
    public void expireKeepsOrder() {
        ConnectionGate<String> g = new ConnectionGate<>();
        g.join("a", 10);
        g.join("b", 20);
        g.join("c", 30);
        assertEquals(Arrays.asList("a", "b"), g.expire(25));
        assertEquals(1, g.size());
    }
}
