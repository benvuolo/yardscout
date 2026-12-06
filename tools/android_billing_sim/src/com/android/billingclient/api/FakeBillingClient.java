package com.android.billingclient.api;

import android.app.Activity;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.List;
import sim.Loop;

/**
 * A scripted Google Play for the simulation. Each queue holds the answers
 * Play gives, in order; an empty queue answers OK. Answers arrive later on
 * the virtual clock, as on a phone. Behaviour copied from billing 8.0.0:
 * startConnection on a ready client answers OK at once; while another
 * connection is in progress it answers DEVELOPER_ERROR at once ("Client is
 * already in the process of connecting to billing service.").
 */
public class FakeBillingClient extends BillingClient {
    /** A setup answer that never comes. */
    public static final int NEVER = Integer.MIN_VALUE;

    public final Deque<Integer> setupAnswers = new ArrayDeque<>();
    public final Deque<Integer> productAnswers = new ArrayDeque<>();
    public final Deque<Integer> launchAnswers = new ArrayDeque<>();
    public final Deque<Integer> purchasesAnswers = new ArrayDeque<>();
    /** What the purchase sheet ends with (after a launch that opened it). */
    public int sheetCode = BillingResponseCode.OK;
    public List<Purchase> sheetPurchases = new ArrayList<>();
    /** Play's purchase records for this Google account. */
    public List<Purchase> owned = new ArrayList<>();
    public ProductDetails product;
    /** A launch answered SERVICE_DISCONNECTED also drops the connection. */
    public boolean dropOnDisconnectedLaunch = true;

    public PurchasesUpdatedListener listener;
    public boolean ready;
    public int state = ConnectionState.DISCONNECTED;

    public int starts;
    public int productQueries;
    public int launches;
    public int purchaseQueries;
    public int acks;
    public final List<String> launchedOfferTokens = new ArrayList<>();

    public static BillingResult result(int code, String debug) {
        return BillingResult.newBuilder().setResponseCode(code).setDebugMessage(debug).build();
    }

    private static int next(Deque<Integer> q) {
        Integer c = q.poll();
        return c != null ? c : BillingResponseCode.OK;
    }

    @Override public int getConnectionState() { return state; }
    @Override public boolean isReady() { return ready; }

    @Override
    public void startConnection(BillingClientStateListener l) {
        starts++;
        if (ready) {
            l.onBillingSetupFinished(result(BillingResponseCode.OK, ""));
            return;
        }
        if (state == ConnectionState.CONNECTING) {
            l.onBillingSetupFinished(result(BillingResponseCode.DEVELOPER_ERROR,
                "Client is already in the process of connecting to billing service."));
            return;
        }
        int code = next(setupAnswers);
        state = ConnectionState.CONNECTING;
        if (code == NEVER) return;
        Loop.post(() -> {
            if (code == BillingResponseCode.OK) {
                ready = true;
                state = ConnectionState.CONNECTED;
            } else {
                state = ConnectionState.DISCONNECTED;
            }
            l.onBillingSetupFinished(result(code, "setup " + code));
        }, 40L);
    }

    /** Another connection (not the plugin's) in progress, finishing in {@code ms}. */
    public void connectingElsewhere(long ms) {
        state = ConnectionState.CONNECTING;
        Loop.post(() -> {
            ready = true;
            state = ConnectionState.CONNECTED;
        }, ms);
    }

    @Override
    public void queryProductDetailsAsync(QueryProductDetailsParams params, ProductDetailsResponseListener l) {
        productQueries++;
        int code = ready ? next(productAnswers) : BillingResponseCode.SERVICE_DISCONNECTED;
        List<ProductDetails> list = code == BillingResponseCode.OK && product != null
            ? Collections.singletonList(product) : Collections.<ProductDetails>emptyList();
        Loop.post(() -> l.onProductDetailsResponse(result(code, "product " + code),
            QueryProductDetailsResult.create(list, Collections.<UnfetchedProduct>emptyList())), 60L);
    }

    @Override
    public BillingResult launchBillingFlow(Activity activity, BillingFlowParams params) {
        launches++;
        int code = ready ? next(launchAnswers) : BillingResponseCode.SERVICE_DISCONNECTED;
        if (code == BillingResponseCode.SERVICE_DISCONNECTED && dropOnDisconnectedLaunch) {
            ready = false;
            state = ConnectionState.DISCONNECTED;
        }
        if (code == BillingResponseCode.OK) {
            launchedOfferTokens.add(offerToken(params));
            int sc = sheetCode;
            List<Purchase> sp = new ArrayList<>(sheetPurchases);
            Loop.post(() -> listener.onPurchasesUpdated(result(sc, "sheet " + sc), sp), 5_000L);
        }
        return result(code, "launch " + code);
    }

    /** The offer token the plugin asked Play to sell (read from the params by reflection,
     *  the getter being internal to the library). */
    private static String offerToken(BillingFlowParams params) {
        String s = String.valueOf(params);
        try {
            for (java.lang.reflect.Method m : BillingFlowParams.class.getDeclaredMethods()) {
                if (m.getParameterCount() == 0 && List.class.isAssignableFrom(m.getReturnType())) {
                    m.setAccessible(true);
                    Object list = m.invoke(params);
                    if (list instanceof List && !((List<?>) list).isEmpty()) {
                        Object pdp = ((List<?>) list).get(0);
                        for (java.lang.reflect.Field f : pdp.getClass().getDeclaredFields()) {
                            f.setAccessible(true);
                            Object v = f.get(pdp);
                            if (v instanceof String && ((String) v).endsWith("_TOKEN")) return (String) v;
                        }
                    }
                }
            }
        } catch (ReflectiveOperationException | RuntimeException e) {
            return "unknown (" + e + ")";
        }
        return "unknown " + s;
    }

    @Override
    public void queryPurchasesAsync(QueryPurchasesParams params, PurchasesResponseListener l) {
        purchaseQueries++;
        int code = ready ? next(purchasesAnswers) : BillingResponseCode.SERVICE_DISCONNECTED;
        List<Purchase> list = code == BillingResponseCode.OK
            ? new ArrayList<>(owned) : Collections.<Purchase>emptyList();
        Loop.post(() -> l.onQueryPurchasesResponse(result(code, "purchases " + code), list), 30L);
    }

    @Override
    public void acknowledgePurchase(AcknowledgePurchaseParams params, AcknowledgePurchaseResponseListener l) {
        acks++;
        Loop.post(() -> l.onAcknowledgePurchaseResponse(result(BillingResponseCode.OK, "")), 30L);
    }

    @Override public void endConnection() { ready = false; state = ConnectionState.CLOSED; }

    // Not used by the plugin.
    @Override public BillingResult isFeatureSupported(String f) { throw new UnsupportedOperationException(); }
    @Override public BillingResult showAlternativeBillingOnlyInformationDialog(Activity a, AlternativeBillingOnlyInformationDialogListener l) { throw new UnsupportedOperationException(); }
    @Override public BillingResult showExternalOfferInformationDialog(Activity a, ExternalOfferInformationDialogListener l) { throw new UnsupportedOperationException(); }
    @Override public BillingResult showInAppMessages(Activity a, InAppMessageParams p, InAppMessageResponseListener l) { throw new UnsupportedOperationException(); }
    @Override public void consumeAsync(ConsumeParams p, ConsumeResponseListener l) { throw new UnsupportedOperationException(); }
    @Override public void createAlternativeBillingOnlyReportingDetailsAsync(AlternativeBillingOnlyReportingDetailsListener l) { throw new UnsupportedOperationException(); }
    @Override public void createExternalOfferReportingDetailsAsync(ExternalOfferReportingDetailsListener l) { throw new UnsupportedOperationException(); }
    @Override public void getBillingConfigAsync(GetBillingConfigParams p, BillingConfigResponseListener l) { throw new UnsupportedOperationException(); }
    @Override public void isAlternativeBillingOnlyAvailableAsync(AlternativeBillingOnlyAvailabilityListener l) { throw new UnsupportedOperationException(); }
    @Override public void isExternalOfferAvailableAsync(ExternalOfferAvailabilityListener l) { throw new UnsupportedOperationException(); }
}
