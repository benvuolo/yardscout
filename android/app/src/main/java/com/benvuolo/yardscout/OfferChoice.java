package com.benvuolo.yardscout;

import java.util.List;

/**
 * Which Play Billing offer the Pro button buys (2026-11-30, free trial).
 *
 * Play lists, for this user, only the base plan and the offers they are
 * ELIGIBLE for (the trial offer targets new customers, so someone who has had
 * Pro before never sees it), in no guaranteed order. The rule:
 *   1. an offer whose first pricing phase is free (the 7-day free trial);
 *   2. else the base plan itself (offerId null);
 *   3. else (no base plan listed, which Play should never do) the offer with
 *      the cheapest first phase, as before.
 * A paid intro offer is never picked over the base plan: the sheet would have
 * to say a price it was not built to say.
 *
 * Plain Java with no Android types, so the rule is tested offline
 * (android/app/src/test/.../OfferChoiceTest.java, run by
 * tools/test_android_offer_choice.py with javac and JUnit).
 */
public final class OfferChoice {
    private OfferChoice() {}

    /** One SubscriptionOfferDetails, reduced to what the rule needs. */
    public static final class Candidate {
        public final String offerId;          // null = the base plan
        public final long[] phaseMicros;      // priceAmountMicros per pricing phase, in order
        public final String[] phasePeriods;   // ISO 8601 billing period per phase (P1W, P7D, P1M ...)
        public final int[] phaseCycles;       // billingCycleCount per phase (0 = infinite)

        public Candidate(String offerId, long[] phaseMicros, String[] phasePeriods, int[] phaseCycles) {
            this.offerId = offerId;
            this.phaseMicros = phaseMicros != null ? phaseMicros : new long[0];
            this.phasePeriods = phasePeriods != null ? phasePeriods : new String[0];
            this.phaseCycles = phaseCycles != null ? phaseCycles : new int[0];
        }

        /** A free first phase followed by a paid one: a free trial. */
        public boolean isFreeTrial() {
            return phaseMicros.length >= 2 && phaseMicros[0] == 0 && phaseMicros[phaseMicros.length - 1] > 0;
        }
    }

    /** Index of the offer to buy, or -1 when the list is empty. */
    public static int pick(List<Candidate> offers) {
        if (offers == null || offers.isEmpty()) return -1;
        int trial = -1, base = -1, cheapest = -1;
        long cheapestMicros = Long.MAX_VALUE;
        for (int i = 0; i < offers.size(); i++) {
            Candidate c = offers.get(i);
            if (c == null || c.phaseMicros.length == 0) continue;
            if (trial < 0 && c.isFreeTrial()) trial = i;
            if (base < 0 && c.offerId == null) base = i;
            long first = c.phaseMicros[0];
            if (first < cheapestMicros) { cheapestMicros = first; cheapest = i; }
        }
        if (trial >= 0) return trial;
        if (base >= 0) return base;
        return cheapest >= 0 ? cheapest : 0;
    }

    /**
     * Whole days in an ISO 8601 period such as P7D, P1W or P2W3D; -1 for
     * anything with months or years (not a whole number of days) or unreadable.
     */
    public static int isoDays(String iso) {
        if (iso == null || !iso.startsWith("P") || iso.contains("T")) return -1;
        int days = 0, num = 0;
        boolean any = false, digits = false;
        for (int i = 1; i < iso.length(); i++) {
            char ch = iso.charAt(i);
            if (ch >= '0' && ch <= '9') { num = num * 10 + (ch - '0'); digits = true; continue; }
            if (!digits) return -1;
            if (ch == 'D') days += num;
            else if (ch == 'W') days += num * 7;
            else return -1;   // Y or M: not whole days
            num = 0; digits = false; any = true;
        }
        return any && !digits ? days : -1;
    }

    /** "1 month", "1 week", "7 days", "1 year" for the sheet; the raw string otherwise. */
    public static String humanPeriod(String iso) {
        if (iso == null) return null;
        switch (iso) {
            case "P1M": return "1 month";
            case "P1Y": return "1 year";
            case "P1W": return "1 week";
            default: break;
        }
        int d = isoDays(iso);
        if (d == 1) return "1 day";
        if (d > 1) return d + " days";
        return iso;
    }
}
