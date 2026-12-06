package com.benvuolo.yardscout;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** BillingRetry: which Play answers are retried, and the waits (2026-12-06). */
public class BillingRetryTest {

    @Test
    public void transientCodesAreRetried() {
        assertTrue(BillingRetry.isTransient(BillingRetry.NETWORK_ERROR));
        assertTrue(BillingRetry.isTransient(BillingRetry.SERVICE_UNAVAILABLE));
        assertTrue(BillingRetry.isTransient(BillingRetry.SERVICE_DISCONNECTED));
        assertTrue(BillingRetry.isTransient(BillingRetry.ERROR));
        assertTrue(BillingRetry.isTransient(BillingRetry.SERVICE_TIMEOUT));
    }

    @Test
    public void lastingAnswersAreNotRetried() {
        assertFalse(BillingRetry.isTransient(BillingRetry.OK));
        assertFalse(BillingRetry.isTransient(BillingRetry.USER_CANCELED));
        assertFalse(BillingRetry.isTransient(BillingRetry.BILLING_UNAVAILABLE));
        assertFalse(BillingRetry.isTransient(BillingRetry.DEVELOPER_ERROR));
        assertFalse(BillingRetry.isTransient(BillingRetry.ITEM_ALREADY_OWNED));
        assertFalse(BillingRetry.isTransient(4));   // ITEM_UNAVAILABLE
    }

    @Test
    public void twoRetriesWithAGrowingPause() {
        assertEquals(700L, BillingRetry.delayBefore(2, BillingRetry.NETWORK_ERROR));
        assertEquals(2000L, BillingRetry.delayBefore(3, BillingRetry.NETWORK_ERROR));
        assertEquals(-1L, BillingRetry.delayBefore(4, BillingRetry.NETWORK_ERROR));
        assertEquals(3, BillingRetry.MAX_ATTEMPTS);
    }

    @Test
    public void noRetryForALastingAnswerOrABadTryNumber() {
        assertEquals(-1L, BillingRetry.delayBefore(2, BillingRetry.BILLING_UNAVAILABLE));
        assertEquals(-1L, BillingRetry.delayBefore(2, BillingRetry.DEVELOPER_ERROR));
        assertEquals(-1L, BillingRetry.delayBefore(1, BillingRetry.NETWORK_ERROR));
        assertEquals(-1L, BillingRetry.delayBefore(0, BillingRetry.ERROR));
    }

    @Test
    public void productReadIsReusedForFifteenMinutes() {
        long t = 1_000_000L;
        assertTrue(BillingRetry.productFresh(t, t));
        assertTrue(BillingRetry.productFresh(t, t + 14 * 60_000L));
        assertFalse(BillingRetry.productFresh(t, t + 15 * 60_000L));
        assertFalse(BillingRetry.productFresh(0L, t));          // never read
        assertFalse(BillingRetry.productFresh(t, t - 1L));      // clock went back
    }

    @Test
    public void purchaseRecordsAreCheckedAfterAnAmbiguousEnd() {
        assertTrue(BillingRetry.checkOwnedAfter(BillingRetry.ITEM_ALREADY_OWNED));
        assertTrue(BillingRetry.checkOwnedAfter(BillingRetry.NETWORK_ERROR));
        assertTrue(BillingRetry.checkOwnedAfter(BillingRetry.ERROR));
        assertTrue(BillingRetry.checkOwnedAfter(BillingRetry.SERVICE_DISCONNECTED));
        assertFalse(BillingRetry.checkOwnedAfter(BillingRetry.USER_CANCELED));
        assertFalse(BillingRetry.checkOwnedAfter(BillingRetry.BILLING_UNAVAILABLE));
        assertFalse(BillingRetry.checkOwnedAfter(BillingRetry.DEVELOPER_ERROR));
    }

    @Test
    public void codesMatchBilling800() {
        // BillingClient.BillingResponseCode in com.android.billingclient:billing:8.0.0
        assertEquals(-3, BillingRetry.SERVICE_TIMEOUT);
        assertEquals(-1, BillingRetry.SERVICE_DISCONNECTED);
        assertEquals(0, BillingRetry.OK);
        assertEquals(1, BillingRetry.USER_CANCELED);
        assertEquals(2, BillingRetry.SERVICE_UNAVAILABLE);
        assertEquals(3, BillingRetry.BILLING_UNAVAILABLE);
        assertEquals(5, BillingRetry.DEVELOPER_ERROR);
        assertEquals(6, BillingRetry.ERROR);
        assertEquals(7, BillingRetry.ITEM_ALREADY_OWNED);
        assertEquals(12, BillingRetry.NETWORK_ERROR);
    }
}
