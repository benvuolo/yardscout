package com.android.billingclient.api;

import org.json.JSONException;

/**
 * Real Play Billing data objects for the simulation, built from the JSON
 * Play itself sends (ProductDetails' constructor is package-private, hence
 * this class lives in the library's package).
 */
public final class SimData {
    private SimData() {}

    private static final String PHASE_MONTHLY =
        "{\"priceAmountMicros\":8990000,\"priceCurrencyCode\":\"USD\",\"formattedPrice\":\"$8.99\","
        + "\"billingPeriod\":\"P1M\",\"recurrenceMode\":1,\"billingCycleCount\":0}";
    private static final String PHASE_FREE_WEEK =
        "{\"priceAmountMicros\":0,\"priceCurrencyCode\":\"USD\",\"formattedPrice\":\"Free\","
        + "\"billingPeriod\":\"P1W\",\"recurrenceMode\":2,\"billingCycleCount\":1}";

    private static String offer(String offerId, String token, String phases) {
        return "{\"basePlanId\":\"monthly\"," + (offerId != null ? "\"offerId\":\"" + offerId + "\"," : "")
            + "\"offerIdToken\":\"" + token + "\",\"offerTags\":[],\"pricingPhases\":[" + phases + "]}";
    }

    /** Pro monthly; with the 7-day free-trial offer listed when {@code withTrial}
     *  (Play lists it only to people eligible for it). */
    public static ProductDetails pro(String productId, boolean withTrial) {
        String offers = offer(null, "BASE_TOKEN", PHASE_MONTHLY)
            + (withTrial ? "," + offer("free-trial", "TRIAL_TOKEN", PHASE_FREE_WEEK + "," + PHASE_MONTHLY) : "");
        String json = "{\"productId\":\"" + productId + "\",\"type\":\"subs\",\"title\":\"YardScout Pro\","
            + "\"name\":\"YardScout Pro\",\"description\":\"\",\"skuDetailsToken\":\"sku\","
            + "\"subscriptionOfferDetails\":[" + offers + "]}";
        try {
            return new ProductDetails(json);
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    /** A Play purchase record; {@code pending} = a slow payment method. */
    public static Purchase purchase(String productId, boolean pending, boolean acknowledged) {
        return purchase(productId, pending, acknowledged, null);
    }

    /** The same with Play's "autoRenewing" (false once the customer cancelled
     *  in the Play Store); null = the record does not say. */
    public static Purchase purchase(String productId, boolean pending, boolean acknowledged, Boolean autoRenewing) {
        String json = "{\"orderId\":\"GPA.0000-0000-0000-00000\",\"packageName\":\"io.yardscout.app\","
            + "\"productId\":\"" + productId + "\",\"purchaseTime\":1,\"purchaseState\":" + (pending ? 4 : 0)
            + ",\"purchaseToken\":\"sim-token\",\"acknowledged\":" + acknowledged
            + (autoRenewing != null ? ",\"autoRenewing\":" + autoRenewing : "") + "}";
        try {
            return new Purchase(json, "sig");
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }
}
