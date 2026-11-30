package com.benvuolo.yardscout;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

import org.junit.Test;

/**
 * The Play offer the Pro button buys (OfferChoice.pick): the free-trial
 * offer's token when Play lists it for this user, else the base plan's.
 * Offline: tools/test_android_offer_choice.py compiles and runs this with
 * javac + JUnit 4 (no Android SDK); Gradle's testDebugUnitTest runs it too.
 */
public class OfferChoiceTest {
    private static final long PRICE = 8_990_000L;   // $8.99 in micros

    private static OfferChoice.Candidate base() {
        return new OfferChoice.Candidate(null, new long[] {PRICE}, new String[] {"P1M"}, new int[] {0});
    }
    private static OfferChoice.Candidate trial(String id, String period) {
        return new OfferChoice.Candidate(id, new long[] {0, PRICE}, new String[] {period, "P1M"}, new int[] {1, 0});
    }
    private static OfferChoice.Candidate paidIntro(String id) {
        return new OfferChoice.Candidate(id, new long[] {1_990_000L, PRICE}, new String[] {"P1M", "P1M"}, new int[] {1, 0});
    }

    @Test public void trialOfferListedAfterBasePlanIsChosen() {
        assertEquals(1, OfferChoice.pick(Arrays.asList(base(), trial("free-trial-7d", "P1W"))));
    }

    @Test public void trialOfferListedFirstIsChosen() {
        assertEquals(0, OfferChoice.pick(Arrays.asList(trial("free-trial-7d", "P7D"), base())));
    }

    @Test public void notEligibleMeansOnlyBasePlanListedAndChosen() {
        // Play leaves the new-customer trial out for someone who had Pro.
        assertEquals(0, OfferChoice.pick(Collections.singletonList(base())));
    }

    @Test public void paidIntroOfferIsNotPickedOverTheBasePlan() {
        assertEquals(1, OfferChoice.pick(Arrays.asList(paidIntro("intro-199"), base())));
    }

    @Test public void trialBeatsPaidIntroAndBase() {
        List<OfferChoice.Candidate> l = Arrays.asList(paidIntro("intro-199"), base(), trial("free-trial-7d", "P1W"));
        assertEquals(2, OfferChoice.pick(l));
    }

    @Test public void noBasePlanFallsBackToCheapestFirstPhase() {
        OfferChoice.Candidate dear = new OfferChoice.Candidate("x", new long[] {PRICE}, new String[] {"P1M"}, new int[] {0});
        assertEquals(1, OfferChoice.pick(Arrays.asList(dear, paidIntro("intro-199"))));
    }

    @Test public void emptyListGivesMinusOne() {
        assertEquals(-1, OfferChoice.pick(Collections.<OfferChoice.Candidate>emptyList()));
        assertEquals(-1, OfferChoice.pick(null));
    }

    @Test public void freeTrialNeedsAPaidPhaseAfterIt() {
        assertTrue(trial("t", "P1W").isFreeTrial());
        assertFalse(base().isFreeTrial());
        assertFalse(paidIntro("p").isFreeTrial());
        // A free-only "offer" (no paid phase) is not a trial of Pro.
        assertFalse(new OfferChoice.Candidate("z", new long[] {0}, new String[] {"P1W"}, new int[] {1}).isFreeTrial());
    }

    @Test public void isoDays() {
        assertEquals(7, OfferChoice.isoDays("P7D"));
        assertEquals(7, OfferChoice.isoDays("P1W"));
        assertEquals(17, OfferChoice.isoDays("P2W3D"));
        assertEquals(3, OfferChoice.isoDays("P3D"));
        assertEquals(-1, OfferChoice.isoDays("P1M"));
        assertEquals(-1, OfferChoice.isoDays("P1Y"));
        assertEquals(-1, OfferChoice.isoDays("PT12H"));
        assertEquals(-1, OfferChoice.isoDays("P"));
        assertEquals(-1, OfferChoice.isoDays(null));
    }

    @Test public void humanPeriod() {
        assertEquals("1 week", OfferChoice.humanPeriod("P1W"));
        assertEquals("7 days", OfferChoice.humanPeriod("P7D"));
        assertEquals("1 month", OfferChoice.humanPeriod("P1M"));
        assertEquals("1 year", OfferChoice.humanPeriod("P1Y"));
        assertEquals("1 day", OfferChoice.humanPeriod("P1D"));
        assertEquals("P3M", OfferChoice.humanPeriod("P3M"));
    }
}
