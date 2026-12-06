package com.benvuolo.yardscout;

/**
 * When a Play Billing call is tried again, and how long to wait first
 * (2026-12-06, Android checkout fix).
 *
 * Week to 12-03: 5 Android checkout taps, 0 bought, 4 failed (network 2,
 * store error 2), and the Pro price did not load on 7 sheet opens (network
 * 4, billing unavailable 2, store error 1). The plugin tried every Play call
 * once. Google's guidance is to retry the transient codes with a short
 * backoff: SERVICE_DISCONNECTED (reconnect first), SERVICE_UNAVAILABLE,
 * ERROR, NETWORK_ERROR (and the deprecated SERVICE_TIMEOUT). Everything
 * else (BILLING_UNAVAILABLE, ITEM_UNAVAILABLE, DEVELOPER_ERROR, ...) is not
 * retried: it will not change in a second.
 *
 * Retries cover the reads (connection, product details, purchase records)
 * and a launch that found the service disconnected, never a purchase sheet
 * the user already saw.
 *
 * Plain Java with no Android types, tested offline
 * (android/app/src/test/.../BillingRetryTest.java, run by
 * tools/test_android_offer_choice.py).
 */
public final class BillingRetry {
    private BillingRetry() {}

    // BillingClient.BillingResponseCode (billing 8.0.0), copied so this class
    // stays free of Android types. Checked against the library's constants.
    public static final int SERVICE_TIMEOUT = -3;
    public static final int SERVICE_DISCONNECTED = -1;
    public static final int OK = 0;
    public static final int USER_CANCELED = 1;
    public static final int SERVICE_UNAVAILABLE = 2;
    public static final int BILLING_UNAVAILABLE = 3;
    public static final int DEVELOPER_ERROR = 5;
    public static final int ERROR = 6;
    public static final int ITEM_ALREADY_OWNED = 7;
    public static final int NETWORK_ERROR = 12;

    /** Tries in all, the first one included. */
    public static final int MAX_ATTEMPTS = 3;
    /** Wait before the 2nd and the 3rd try: under 3 s of waiting in all. */
    private static final long[] DELAYS_MS = {700L, 2000L};

    /** A product read this recent is reused for the purchase instead of
     *  asking Play again at the moment of the tap. */
    public static final long PRODUCT_CACHE_MS = 15L * 60L * 1000L;

    /** A caller waiting for the Play connection gives up after this long. */
    public static final long CONNECT_WAIT_MS = 15000L;

    /** Is this Play answer worth another try after a pause? */
    public static boolean isTransient(int code) {
        return code == SERVICE_DISCONNECTED || code == SERVICE_TIMEOUT
            || code == SERVICE_UNAVAILABLE || code == ERROR || code == NETWORK_ERROR;
    }

    /**
     * Milliseconds to wait before try number {@code nextAttempt} (2 = the
     * first retry) after Play answered {@code code}, or -1 to give up.
     */
    public static long delayBefore(int nextAttempt, int code) {
        if (!isTransient(code) || nextAttempt < 2 || nextAttempt > MAX_ATTEMPTS) return -1L;
        return DELAYS_MS[Math.min(nextAttempt - 2, DELAYS_MS.length - 1)];
    }

    /** May a product read at {@code fetchedAtMs} be used at {@code nowMs}? */
    public static boolean productFresh(long fetchedAtMs, long nowMs) {
        return fetchedAtMs > 0L && nowMs >= fetchedAtMs && nowMs - fetchedAtMs < PRODUCT_CACHE_MS;
    }

    /**
     * After the purchase sheet ended with this code (not OK, not cancelled):
     * look at Play's purchase records once before reporting a failure? A
     * payment can go through while the answer to the app is lost (network
     * drop, service restart), and someone who already owns Pro gets
     * ITEM_ALREADY_OWNED.
     */
    public static boolean checkOwnedAfter(int code) {
        return code == ITEM_ALREADY_OWNED || isTransient(code);
    }
}
