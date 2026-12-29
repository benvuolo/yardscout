package com.benvuolo.yardscout;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * YardScout Pro subscription via Google Play Billing — the Android twin of
 * ios/App/App/PurchasesPlugin.swift (StoreKit 2). Same JS surface, so
 * docs/app.js needs no platform branching for purchases:
 *
 *   getProduct({ productId })  -> { available, price?, displayName?, period?,
 *                                   periodUnit?, introPrice?, introPeriod?,
 *                                   introCycles?, introMode?, introDays?, offerId? }
 *                                 (not available: { available:false, error?, billingCode? })
 *   purchase({ productId })    -> { entitled, trial?, alreadyOwned? } (+ cancelled / pending flags)
 *       (the free-trial offer's token when Play lists one for this user,
 *        else the base plan's; see OfferChoice)
 *   restore()                  -> { entitled }
 *   isEntitled({ productId })  -> { entitled }
 *   renewal({ productId })     -> { entitled, renews? }
 *       (renews false: cancelled in the Play Store, Pro runs to its paid end;
 *        left out when Play's record does not say. The app asks once why.
 *        iOS adds `expires`; Play's records on the phone carry no end date)
 *   getPurchaseToken({ productId }) -> { entitled, purchaseToken?, orderId? }
 *       (the Play twin of iOS getTransactionJws — hands the JS layer the
 *        proof-of-purchase it POSTs to /api/ent/verify-android to link an
 *        email; the server re-verifies with Google, never trusts the client)
 *
 * A rejection carries Play's response code as data.billingCode (no error
 * code, so docs/app.js checkoutFailClass still reads the message): the app
 * counts it as a number only, never the text.
 *
 * Entitlement is re-derived from Play's purchase cache on every launch (same
 * strategy as iOS: renewals extend, cancellations lapse at period end, refunds
 * revoke). Connection failures REJECT rather than resolving entitled:false so
 * the JS layer keeps the last known Pro state while offline — identical to the
 * iOS behavior where StoreKit's local cache answers offline.
 *
 * Play Billing requires purchases to be acknowledged within 3 days or they
 * auto-refund; this plugin acknowledges inline after a successful purchase AND
 * sweeps unacknowledged purchases during every entitlement check as a safety
 * net (covers "purchase succeeded but the ack network call died" and
 * pending->purchased transitions that complete while the app is closed).
 *
 * Checkout fix (2026-12-06; week to 12-03: 5 Android checkout taps, 0
 * bought, 4 failed; the price did not load on 7 sheet opens):
 *   - one connection attempt shared by every call (ConnectionGate). Before,
 *     two calls at once started two connections and Play refused the second
 *     with DEVELOPER_ERROR, counted as a store error;
 *   - Play's transient answers (network, service unavailable or
 *     disconnected, error) are tried again twice with a pause (BillingRetry),
 *     for the connection, the product read, the purchase-records read and a
 *     purchase sheet that did not open; a purchase sheet the user saw is
 *     never repeated;
 *   - Subscribe reuses the product the Pro sheet read (under 15 min old)
 *     instead of a second Play round trip at the moment of the tap;
 *   - ITEM_ALREADY_OWNED (Pro bought before on this Google account, e.g. a
 *     reinstall) turns Pro on and says so, instead of an error;
 *   - after a transient error from the purchase sheet, Play's purchase
 *     records are read once: a payment that went through is not reported as
 *     a failure;
 *   - a connection attempt Play never answers fails its callers after 15 s
 *     and is abandoned with its client, so the next call starts afresh.
 * Driven end to end against a scripted Play by tools/test_android_billing_sim.py.
 * Automatic service reconnection (billing 8) is NOT enabled: the gate starts
 * every connection itself, and a library reconnect in flight would race it.
 */
@CapacitorPlugin(name = "Purchases")
public class PurchasesPlugin extends Plugin implements PurchasesUpdatedListener {

    private static final String DEFAULT_PRODUCT_ID = "yardscout_pro_monthly";

    private volatile BillingClient billingClient;
    private final Handler main = new Handler(Looper.getMainLooper());

    /** Calls waiting for the connection; one attempt in flight at a time. */
    private final ConnectionGate<Waiter> gate = new ConnectionGate<>();
    /** Each startConnection gets a number; only the latest one's first answer counts. */
    private final AtomicInteger connSeq = new AtomicInteger();
    private final Object connLock = new Object();
    private int handledSeq;

    /** The in-flight purchase() call, resolved from onPurchasesUpdated. */
    private final Object purchaseLock = new Object();
    private PluginCall purchaseCall;
    private String purchaseProductId;
    /** The in-flight purchase uses the free-trial offer's token. */
    private boolean purchaseIsTrial;

    /** The last product read (getProduct or purchase), reused by purchase. */
    private final Object productLock = new Object();
    private ProductDetails lastProduct;
    private long lastProductAt;

    private interface Fail { void on(BillingResult failure); }

    private static final class Waiter {
        final Runnable ready;
        final Fail fail;
        Waiter(Runnable ready, Fail fail) { this.ready = ready; this.fail = fail; }
    }

    @Override
    public void load() {
        billingClient = newClient();
    }

    /** A new Play Billing client (the simulation in tools/android_billing_sim
     *  replaces it with a scripted one). */
    BillingClient newClient() {
        return BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(
                PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build();
    }

    /** Swap in a fresh client after a connection attempt that never answered:
     *  the old one may stay "connecting" for good, and Play refuses a new
     *  startConnection on it while it is. */
    private void replaceClient() {
        BillingClient old = billingClient;
        billingClient = newClient();
        try {
            old.endConnection();
        } catch (RuntimeException ignored) {
            // the old client is dropped either way
        }
    }

    /** The clock (the simulation in tools/android_billing_sim replaces it). */
    long now() {
        return System.currentTimeMillis();
    }

    private String productId(PluginCall call) {
        String id = call.getString("productId");
        return id != null ? id : DEFAULT_PRODUCT_ID;
    }

    private static BillingResult result(int code, String debug) {
        return BillingResult.newBuilder().setResponseCode(code).setDebugMessage(debug).build();
    }

    /** Reject with Play's message and its response code as data.billingCode. */
    private static void rejectBilling(PluginCall call, BillingResult failure) {
        JSObject data = new JSObject();
        data.put("billingCode", failure.getResponseCode());
        call.reject(billingMessage(failure), null, null, data);
    }

    // ── Connection ────────────────────────────────────────────────────────

    /** Run `onReady` with a connected billing client, or `onFail` once the
     *  connection (with its retries) failed or took longer than
     *  BillingRetry.CONNECT_WAIT_MS. */
    private void withConnection(Runnable onReady, Fail onFail) {
        if (billingClient.isReady()) {
            onReady.run();
            return;
        }
        boolean start = gate.join(new Waiter(onReady, onFail), now() + BillingRetry.CONNECT_WAIT_MS);
        main.postDelayed(this::expireWaiters, BillingRetry.CONNECT_WAIT_MS + 50L);
        if (start) startConnection();
    }

    private void startConnection() {
        final int seq = connSeq.incrementAndGet();
        try {
            billingClient.startConnection(new BillingClientStateListener() {
                @Override
                public void onBillingSetupFinished(BillingResult r) {
                    onSetup(seq, r);
                }

                @Override
                public void onBillingServiceDisconnected() {
                    // During the attempt: a transient failure (retried). After
                    // a connection that worked: ignored here, the next call
                    // finds the client not ready and connects again.
                    onSetup(seq, result(BillingClient.BillingResponseCode.SERVICE_DISCONNECTED,
                        "Service disconnected."));
                }
            });
        } catch (RuntimeException e) {
            onSetup(seq, result(BillingClient.BillingResponseCode.ERROR, String.valueOf(e.getMessage())));
        }
    }

    /** The first answer for connection attempt `seq` (later ones are ignored). */
    private void onSetup(int seq, BillingResult r) {
        synchronized (connLock) {
            if (seq != connSeq.get() || seq == handledSeq) return;
            handledSeq = seq;
        }
        int code = r.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK || billingClient.isReady()) {
            for (Waiter w : gate.settle()) w.ready.run();
            return;
        }
        // Refused because a connection is still in progress: wait, don't fail.
        if (code == BillingClient.BillingResponseCode.DEVELOPER_ERROR
                && billingClient.getConnectionState() == BillingClient.ConnectionState.CONNECTING) {
            code = BillingClient.BillingResponseCode.SERVICE_DISCONNECTED;
        }
        long wait = BillingRetry.delayBefore(gate.attempt() + 1, code);
        if (wait >= 0 && gate.size() > 0) {
            final int gen = gate.generation();
            gate.nextAttempt();
            // Not if the attempt was abandoned meanwhile (all waiters timed out).
            main.postDelayed(() -> { if (gate.retryWanted(gen)) startConnection(); }, wait);
            return;
        }
        for (Waiter w : gate.settle()) w.fail.on(r);
    }

    /** Fail the callers that waited too long for the connection. When none
     *  is left waiting, the attempt is abandoned and the client replaced. */
    private void expireWaiters() {
        boolean wasConnecting = gate.isConnecting();
        List<Waiter> late = gate.expire(now());
        if (wasConnecting && !late.isEmpty() && !gate.isConnecting()) {
            connSeq.incrementAndGet();   // a late answer from the old client is ignored
            replaceClient();
        }
        for (Waiter w : late) {
            // -3, Play's own (deprecated) SERVICE_TIMEOUT number: counted
            // apart from NETWORK_ERROR, worded as a connection problem.
            w.fail.on(result(BillingRetry.SERVICE_TIMEOUT,
                "Timed out connecting to Google Play."));
        }
    }

    private static String billingMessage(BillingResult result) {
        switch (result.getResponseCode()) {
            case BillingClient.BillingResponseCode.BILLING_UNAVAILABLE:
            case BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE:
            case BillingClient.BillingResponseCode.SERVICE_DISCONNECTED:
                return "Google Play billing isn’t available on this device right now.";
            case BillingClient.BillingResponseCode.NETWORK_ERROR:
            case BillingRetry.SERVICE_TIMEOUT:
                return "Can’t reach Google Play — check your connection and try again.";
            default:
                String dbg = result.getDebugMessage();
                return (dbg != null && !dbg.isEmpty()) ? dbg : "Google Play billing error.";
        }
    }

    // ── Product ───────────────────────────────────────────────────────────

    private interface ProductResult {
        /** product, or null with the failure (an OK failure = Play has no such
         *  product); connectFailed = the connection itself failed. */
        void on(ProductDetails product, BillingResult failure, boolean connectFailed);
    }

    private void queryProduct(String id, int attempt, ProductResult cb) {
        QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
            .setProductList(Collections.singletonList(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(id)
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build()))
            .build();
        withConnection(() ->
            // Billing 8.x: the listener receives a QueryProductDetailsResult
            // (products + unfetched list) instead of a bare List<ProductDetails>.
            billingClient.queryProductDetailsAsync(params, (r, detailsResult) -> {
                List<ProductDetails> products =
                    detailsResult != null ? detailsResult.getProductDetailsList() : null;
                int code = r.getResponseCode();
                if (code == BillingClient.BillingResponseCode.OK
                        && products != null && !products.isEmpty()) {
                    ProductDetails p = products.get(0);
                    rememberProduct(p);
                    cb.on(p, null, false);
                    return;
                }
                long wait = BillingRetry.delayBefore(attempt + 1, code);
                if (wait >= 0) {
                    main.postDelayed(() -> queryProduct(id, attempt + 1, cb), wait);
                    return;
                }
                cb.on(null, r, false);
            }),
            failure -> cb.on(null, failure, true));
    }

    private void rememberProduct(ProductDetails p) {
        synchronized (productLock) {
            lastProduct = p;
            lastProductAt = now();
        }
    }

    private void forgetProduct() {
        synchronized (productLock) {
            lastProduct = null;
            lastProductAt = 0L;
        }
    }

    /** The product the Pro sheet read, when it is this one and recent. */
    private ProductDetails recentProduct(String id) {
        synchronized (productLock) {
            if (lastProduct != null && id.equals(lastProduct.getProductId())
                    && BillingRetry.productFresh(lastProductAt, now())) {
                return lastProduct;
            }
            return null;
        }
    }

    /** The recurring price: the LAST pricing phase of the chosen offer (its
     *  earlier phases are the free trial / intro price). */
    private static ProductDetails.PricingPhase basePricingPhase(ProductDetails product) {
        ProductDetails.SubscriptionOfferDetails o = bestOffer(product);
        if (o == null) return null;
        List<ProductDetails.PricingPhase> phases = o.getPricingPhases().getPricingPhaseList();
        return phases.isEmpty() ? null : phases.get(phases.size() - 1);
    }

    /**
     * The offer to show and buy. Play lists only the offers this user is
     * ELIGIBLE for (the base plan, offerId null, plus e.g. the 7-day free
     * trial for new customers), in no guaranteed order. OfferChoice.pick:
     * the offer with a free first phase when there is one, else the base
     * plan (2026-11-30; before, the cheapest first phase, ties to the base).
     */
    private static ProductDetails.SubscriptionOfferDetails bestOffer(ProductDetails product) {
        List<ProductDetails.SubscriptionOfferDetails> offers = product.getSubscriptionOfferDetails();
        if (offers == null || offers.isEmpty()) return null;
        List<OfferChoice.Candidate> cands = new ArrayList<>();
        for (ProductDetails.SubscriptionOfferDetails o : offers) {
            List<ProductDetails.PricingPhase> phases = o.getPricingPhases().getPricingPhaseList();
            long[] micros = new long[phases.size()];
            String[] periods = new String[phases.size()];
            int[] cycles = new int[phases.size()];
            for (int i = 0; i < phases.size(); i++) {
                micros[i] = phases.get(i).getPriceAmountMicros();
                periods[i] = phases.get(i).getBillingPeriod();
                cycles[i] = phases.get(i).getBillingCycleCount();
            }
            cands.add(new OfferChoice.Candidate(o.getOfferId(), micros, periods, cycles));
        }
        int i = OfferChoice.pick(cands);
        return i >= 0 ? offers.get(i) : offers.get(0);
    }

    private static boolean isFreeTrialOffer(ProductDetails.SubscriptionOfferDetails o) {
        if (o == null) return false;
        List<ProductDetails.PricingPhase> phases = o.getPricingPhases().getPricingPhaseList();
        return phases.size() >= 2 && phases.get(0).getPriceAmountMicros() == 0
            && phases.get(phases.size() - 1).getPriceAmountMicros() > 0;
    }

    private static String humanPeriod(String iso) {
        return OfferChoice.humanPeriod(iso);
    }

    @PluginMethod
    public void getProduct(PluginCall call) {
        String id = productId(call);
        queryProduct(id, 1, (product, failure, connectFailed) -> {
            if (product == null && connectFailed) {
                rejectBilling(call, failure);
                return;
            }
            JSObject out = new JSObject();
            if (product == null) {
                out.put("available", false);
                if (failure != null && failure.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    out.put("error", billingMessage(failure));
                    out.put("billingCode", failure.getResponseCode());
                }
                call.resolve(out);
                return;
            }
            out.put("available", true);
            out.put("displayName", product.getName());
            ProductDetails.PricingPhase phase = basePricingPhase(product);
            if (phase != null) {
                out.put("price", phase.getFormattedPrice());
                String period = humanPeriod(phase.getBillingPeriod());
                if (period != null) out.put("period", period);
            }
            // Intro price (same keys as the iOS plugin): the chosen offer's
            // first phase, when it's cheaper than the recurring price. Play
            // lists the free-trial offer only to people eligible for it, so
            // these keys mean "this person can start the trial".
            ProductDetails.SubscriptionOfferDetails best = bestOffer(product);
            if (best != null && phase != null) {
                List<ProductDetails.PricingPhase> phases = best.getPricingPhases().getPricingPhaseList();
                ProductDetails.PricingPhase first = phases.get(0);
                if (phases.size() > 1 && first.getPriceAmountMicros() < phase.getPriceAmountMicros()) {
                    boolean free = first.getPriceAmountMicros() == 0;
                    out.put("introPrice", free ? "Free" : first.getFormattedPrice());
                    String ip = humanPeriod(first.getBillingPeriod());
                    if (ip != null) out.put("introPeriod", ip);
                    int cycles = Math.max(1, first.getBillingCycleCount());
                    out.put("introCycles", cycles);
                    out.put("introMode", free ? "freeTrial" : (cycles > 1 ? "payAsYouGo" : "payUpFront"));
                    int d = OfferChoice.isoDays(first.getBillingPeriod());
                    if (d > 0) out.put("introDays", d * cycles);
                    if (best.getOfferId() != null) out.put("offerId", best.getOfferId());
                }
            }
            String unit = phase != null ? phase.getBillingPeriod() : null;
            if ("P1M".equals(unit)) out.put("periodUnit", "month");
            else if ("P1Y".equals(unit)) out.put("periodUnit", "year");
            else if ("P1W".equals(unit)) out.put("periodUnit", "week");
            call.resolve(out);
        });
    }

    // ── Purchase ──────────────────────────────────────────────────────────

    @PluginMethod
    public void purchase(PluginCall call) {
        String id = productId(call);
        ProductDetails recent = recentProduct(id);
        if (recent != null) {
            withConnection(() -> launch(call, id, recent, 1), failure -> rejectBilling(call, failure));
            return;
        }
        queryProduct(id, 1, (product, failure, connectFailed) -> {
            if (product != null) {
                launch(call, id, product, 1);
            } else if (failure == null || failure.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                call.reject("Product not available.");
            } else {
                rejectBilling(call, failure);
            }
        });
    }

    /** Open the Play purchase sheet. A sheet that did not open for a
     *  transient reason is tried again; one that opened never is. */
    private void launch(PluginCall call, String id, ProductDetails product, int attempt) {
        ProductDetails.SubscriptionOfferDetails offer = bestOffer(product);
        if (offer == null) {
            call.reject("Product not available.");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Purchase failed.");
            return;
        }
        BillingFlowParams flowParams = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(Collections.singletonList(
                BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(product)
                    .setOfferToken(offer.getOfferToken())
                    .build()))
            .build();
        boolean trial = isFreeTrialOffer(offer);
        synchronized (purchaseLock) {
            purchaseCall = call;
            purchaseProductId = id;
            purchaseIsTrial = trial;
        }
        activity.runOnUiThread(() -> {
            BillingResult launched = billingClient.launchBillingFlow(activity, flowParams);
            int code = launched.getResponseCode();
            if (code == BillingClient.BillingResponseCode.OK) return;   // onPurchasesUpdated answers
            synchronized (purchaseLock) {
                if (purchaseCall != call) return;   // already answered
                purchaseCall = null;
                purchaseProductId = null;
                purchaseIsTrial = false;
            }
            if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                resolveIfOwned(call, id, launched, true, false);
                return;
            }
            long wait = BillingRetry.delayBefore(attempt + 1, code);
            if (wait >= 0) {
                main.postDelayed(() -> withConnection(
                    () -> launch(call, id, product, attempt + 1),
                    failure -> rejectBilling(call, failure)), wait);
                return;
            }
            rejectBilling(call, launched);
        });
    }

    /** Result of the Play purchase sheet (success, cancel, pending, error). */
    @Override
    public void onPurchasesUpdated(BillingResult result, List<Purchase> purchases) {
        PluginCall call;
        String id;
        boolean trial;
        synchronized (purchaseLock) {
            call = purchaseCall;
            id = purchaseProductId != null ? purchaseProductId : DEFAULT_PRODUCT_ID;
            trial = purchaseIsTrial;
            purchaseCall = null;
            purchaseProductId = null;
            purchaseIsTrial = false;
        }
        if (call == null) return; // e.g. out-of-app renewal notification

        int code = result.getResponseCode();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            JSObject out = new JSObject();
            out.put("entitled", false);
            out.put("cancelled", true);
            call.resolve(out);
            return;
        }
        if (code != BillingClient.BillingResponseCode.OK) {
            if (BillingRetry.checkOwnedAfter(code)) {
                resolveIfOwned(call, id, result, code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED, trial);
            } else {
                rejectBilling(call, result);
            }
            return;
        }
        forgetProduct();   // the offers this person is eligible for have changed
        Purchase match = null;
        if (purchases != null) {
            for (Purchase p : purchases) {
                if (p.getProducts().contains(id)) { match = p; break; }
            }
        }
        JSObject out = new JSObject();
        if (match != null && match.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
            acknowledgeIfNeeded(match);
            out.put("entitled", true);
            // Bought with the free-trial offer's token: nothing is charged
            // today (Play charges when the trial ends unless cancelled), so
            // the app counts it as a trial, never as a purchase.
            if (trial) out.put("trial", true);
        } else if (match != null && match.getPurchaseState() == Purchase.PurchaseState.PENDING) {
            // Slow payment method — entitlement arrives later; the app
            // re-checks isEntitled on every launch (mirrors iOS ask-to-buy).
            out.put("entitled", false);
            out.put("pending", true);
        } else {
            out.put("entitled", false);
        }
        call.resolve(out);
    }

    /**
     * Play said "already owned", or the sheet ended with a transient error:
     * read the purchase records once. Pro there -> resolve entitled (with
     * alreadyOwned, or trial for a trial offer just taken); else reject with
     * the original answer.
     */
    private void resolveIfOwned(PluginCall call, String id, BillingResult original,
                                boolean alreadyOwned, boolean trial) {
        queryPurchases(1, (purchases, failure) -> {
            Purchase match = failure == null ? purchased(purchases, id) : null;
            if (match == null) {
                rejectBilling(call, original);
                return;
            }
            acknowledgeIfNeeded(match);
            forgetProduct();
            JSObject out = new JSObject();
            out.put("entitled", true);
            if (alreadyOwned) out.put("alreadyOwned", true);
            else if (trial) out.put("trial", true);
            call.resolve(out);
        });
    }

    private void acknowledgeIfNeeded(Purchase purchase) {
        if (purchase.isAcknowledged()) return;
        billingClient.acknowledgePurchase(
            AcknowledgePurchaseParams.newBuilder()
                .setPurchaseToken(purchase.getPurchaseToken())
                .build(),
            ackResult -> { /* retried by the entitlement-check sweep if it failed */ });
    }

    // ── Purchase records ──────────────────────────────────────────────────

    private interface PurchasesResult {
        /** purchases (never null) or the failure. */
        void on(List<Purchase> purchases, BillingResult failure);
    }

    private void queryPurchases(int attempt, PurchasesResult cb) {
        withConnection(() -> billingClient.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder()
                .setProductType(BillingClient.ProductType.SUBS)
                .build(),
            (r, purchases) -> {
                int code = r.getResponseCode();
                if (code == BillingClient.BillingResponseCode.OK) {
                    cb.on(purchases != null ? purchases : Collections.<Purchase>emptyList(), null);
                    return;
                }
                long wait = BillingRetry.delayBefore(attempt + 1, code);
                if (wait >= 0) {
                    main.postDelayed(() -> queryPurchases(attempt + 1, cb), wait);
                    return;
                }
                cb.on(null, r);
            }),
            failure -> cb.on(null, failure));
    }

    private static Purchase purchased(List<Purchase> purchases, String id) {
        if (purchases == null) return null;
        for (Purchase p : purchases) {
            if (p.getProducts().contains(id)
                    && p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                return p;
            }
        }
        return null;
    }

    /** Shared by isEntitled + restore: re-derive entitlement from Play's
     *  purchase records, acknowledging anything that still needs it. */
    private void checkEntitled(PluginCall call, String id) {
        queryPurchases(1, (purchases, failure) -> {
            if (failure != null) {
                // Reject so the JS catch keeps the last known Pro state
                // (offline / Play outage), matching iOS offline behavior.
                rejectBilling(call, failure);
                return;
            }
            boolean entitled = false;
            for (Purchase p : purchases) {
                if (p.getProducts().contains(id)
                        && p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                    entitled = true;
                    acknowledgeIfNeeded(p);
                }
            }
            JSObject out = new JSObject();
            out.put("entitled", entitled);
            call.resolve(out);
        });
    }

    @PluginMethod
    public void isEntitled(PluginCall call) {
        checkEntitled(call, productId(call));
    }

    @PluginMethod
    public void restore(PluginCall call) {
        // queryPurchasesAsync reads Play's cache for the signed-in account,
        // which Play keeps synced — the Android analog of AppStore.sync().
        checkEntitled(call, productId(call));
    }

    /** Is Pro set to renew? Read from Play's purchase records, so it works
     *  offline too. With several records of the product (cancelled, then
     *  bought again) one that renews decides; `renews` is left out when a
     *  record does not say and none renews, so nobody is asked by mistake. */
    @PluginMethod
    public void renewal(PluginCall call) {
        String id = productId(call);
        queryPurchases(1, (purchases, failure) -> {
            if (failure != null) {
                rejectBilling(call, failure);
                return;
            }
            boolean entitled = false;
            boolean on = false;
            boolean unknown = false;
            for (Purchase p : purchases) {
                if (!p.getProducts().contains(id)
                        || p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                entitled = true;
                Boolean renews = renews(p);
                if (renews == null) unknown = true;
                else if (renews) on = true;
            }
            JSObject out = new JSObject();
            out.put("entitled", entitled);
            if (entitled && (on || !unknown)) out.put("renews", on);
            call.resolve(out);
        });
    }

    /** Whether this record renews, null when it does not say
     *  (Purchase.isAutoRenewing() would answer false then). */
    private static Boolean renews(Purchase p) {
        try {
            JSONObject record = new JSONObject(p.getOriginalJson());
            return record.has("autoRenewing") ? (Boolean) record.getBoolean("autoRenewing") : null;
        } catch (JSONException e) {
            return null;
        }
    }

    /** Proof-of-purchase for the cross-device email link (the Android analog
     *  of getTransactionJws on iOS): the current purchase token for the Pro
     *  subscription, straight from Play's purchase records. The token is only
     *  useful server-side — the entitlement API re-verifies it with Google's
     *  Play Developer API before linking anything. */
    @PluginMethod
    public void getPurchaseToken(PluginCall call) {
        String id = productId(call);
        queryPurchases(1, (purchases, failure) -> {
            if (failure != null) {
                rejectBilling(call, failure);
                return;
            }
            Purchase match = purchased(purchases, id);
            JSObject out = new JSObject();
            if (match == null) {
                out.put("entitled", false);
                call.resolve(out);
                return;
            }
            acknowledgeIfNeeded(match);
            out.put("entitled", true);
            out.put("purchaseToken", match.getPurchaseToken());
            String orderId = match.getOrderId();
            if (orderId != null) out.put("orderId", orderId);
            call.resolve(out);
        });
    }
}
