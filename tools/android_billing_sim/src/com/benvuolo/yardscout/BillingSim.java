package com.benvuolo.yardscout;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClient.BillingResponseCode;
import com.android.billingclient.api.FakeBillingClient;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.SimData;
import com.getcapacitor.PluginCall;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.function.BiConsumer;
import sim.Loop;

/**
 * Drives the real PurchasesPlugin (and BillingRetry, ConnectionGate,
 * OfferChoice) against a scripted Google Play on a virtual clock: the
 * Android checkout cases behind the week to 12-03 (5 taps, 0 bought, 4
 * failed; the price missing on 7 sheet opens), and the ones the 2026-12-06
 * fix added. Every call must be answered exactly once.
 *
 * Run by tools/test_android_billing_sim.py (compiles against the real Play
 * Billing 8.0.0 classes). Exit 1 when any scenario fails.
 */
public final class BillingSim {
    static final String ID = "yardscout_pro_monthly";

    /** The plugin with the simulation's clock and scripted Play clients. */
    static final class SimPlugin extends PurchasesPlugin {
        final List<FakeBillingClient> clients = new ArrayList<>();
        final BiConsumer<Integer, FakeBillingClient> script;

        SimPlugin(BiConsumer<Integer, FakeBillingClient> script) { this.script = script; }

        long now() { return Loop.now(); }

        BillingClient newClient() {
            FakeBillingClient f = new FakeBillingClient();
            f.listener = this;
            f.product = SimData.pro(ID, false);
            // the purchase sheet, when it ends OK, returns a new purchase
            f.sheetPurchases.add(SimData.purchase(ID, false, false));
            script.accept(clients.size(), f);
            clients.add(f);
            return f;
        }

        FakeBillingClient fake() { return clients.get(clients.size() - 1); }
    }

    private static final List<String> failures = new ArrayList<>();
    private static String current;
    private static int passed;
    private static int failed;

    private static void check(boolean ok, String what) {
        if (!ok) failures.add(current + ": " + what);
    }

    private static void eq(Object want, Object got, String what) {
        check(want == null ? got == null : want.equals(got), what + " (want " + want + ", got " + got + ")");
    }

    private static void answeredOnce(PluginCall... calls) {
        for (int i = 0; i < calls.length; i++) eq(1, calls[i].answers, "call " + (i + 1) + " answered once");
    }

    private static void rejectedWith(PluginCall c, int code, String message) {
        eq(null, c.resolved, "not resolved");
        eq(message, c.rejectMessage, "message");
        eq(null, c.rejectCode, "no error code (the app reads the message)");
        eq(code, c.rejectData == null ? null : c.rejectData.get("billingCode"), "billingCode");
    }

    private static Object r(PluginCall c, String key) {
        return c.resolved == null ? "(rejected: " + c.rejectMessage + ")" : c.resolved.get(key);
    }

    static final String UNAVAILABLE = "Google Play billing isn’t available on this device right now.";
    static final String OFFLINE = "Can’t reach Google Play — check your connection and try again.";

    private static SimPlugin start(String name, BiConsumer<Integer, FakeBillingClient> script) {
        current = name;
        Loop.reset();
        SimPlugin p = new SimPlugin(script);
        p.load();
        return p;
    }

    private static void done(int failuresBefore) {
        System.out.println((failures.size() == failuresBefore ? "  ok    " : "  FAIL  ") + current);
        if (failures.size() == failuresBefore) passed++;
        else failed++;
    }

    interface Scenario { void run(); }

    private static void scenario(Scenario s) {
        int before = failures.size();
        try {
            s.run();
        } catch (RuntimeException e) {
            failures.add(current + ": threw " + e);
        }
        done(before);
    }

    /** One renewal() call with these purchase records on the phone. */
    private static void renewal(String name, boolean entitled, Boolean want, Purchase... records) {
        scenario(() -> {
            SimPlugin p = start("renewal: " + name, (i, f) -> f.owned.addAll(Arrays.asList(records)));
            PluginCall ask = new PluginCall(ID);
            p.renewal(ask);
            Loop.drain();
            answeredOnce(ask);
            eq(entitled, r(ask, "entitled"), "entitled");
            eq(want, r(ask, "renews"), "renews");
        });
    }

    /** A paid Pro record with this "autoRenewing" (null: Play does not say). */
    private static Purchase pro(Boolean autoRenewing) {
        return SimData.purchase(ID, false, true, autoRenewing);
    }

    public static void main(String[] args) {
        System.out.println("Android checkout, simulated against a scripted Google Play:");

        scenario(() -> {
            SimPlugin p = start("price + launch check + Subscribe at once share ONE connection", (i, f) -> {});
            PluginCall price = new PluginCall(ID), ent = new PluginCall(ID), buy = new PluginCall(ID);
            p.getProduct(price);
            p.isEntitled(ent);
            p.purchase(buy);
            Loop.drain();
            answeredOnce(price, ent, buy);
            eq(1, p.fake().starts, "startConnection calls");
            eq(true, r(price, "available"), "price loaded");
            eq("$8.99", r(price, "price"), "price");
            eq(false, r(ent, "entitled"), "not Pro yet");
            eq(true, r(buy, "entitled"), "bought");
        });

        scenario(() -> {
            SimPlugin p = start("connection: Play busy twice, then OK -> retried, price loads", (i, f) ->
                f.setupAnswers.addAll(Arrays.asList(BillingResponseCode.SERVICE_UNAVAILABLE,
                    BillingResponseCode.SERVICE_UNAVAILABLE)));
            PluginCall price = new PluginCall(ID);
            p.getProduct(price);
            Loop.drain();
            answeredOnce(price);
            eq(3, p.fake().starts, "startConnection calls");
            eq(true, r(price, "available"), "price loaded");
        });

        scenario(() -> {
            SimPlugin p = start("connection: Play unavailable 3 times -> rejected, code 2", (i, f) ->
                f.setupAnswers.addAll(Arrays.asList(2, 2, 2, 2)));
            PluginCall price = new PluginCall(ID);
            p.getProduct(price);
            Loop.drain();
            answeredOnce(price);
            eq(3, p.fake().starts, "startConnection calls (3 tries, no more)");
            rejectedWith(price, 2, UNAVAILABLE);
        });

        scenario(() -> {
            SimPlugin p = start("billing unavailable on the device -> no retry, code 3", (i, f) ->
                f.setupAnswers.add(BillingResponseCode.BILLING_UNAVAILABLE));
            PluginCall buy = new PluginCall(ID);
            p.purchase(buy);
            Loop.drain();
            answeredOnce(buy);
            eq(1, p.fake().starts, "startConnection calls");
            rejectedWith(buy, 3, UNAVAILABLE);
        });

        scenario(() -> {
            SimPlugin p = start("another connection in progress (DEVELOPER_ERROR) is waited out", (i, f) ->
                f.connectingElsewhere(300L));
            PluginCall price = new PluginCall(ID);
            p.getProduct(price);
            Loop.drain();
            answeredOnce(price);
            eq(2, p.fake().starts, "startConnection calls");
            eq(true, r(price, "available"), "price loaded");
        });

        scenario(() -> {
            SimPlugin p = start("Play never answers -> rejected after 15 s (code -3), next call uses a new client", (i, f) -> {
                if (i == 0) f.setupAnswers.add(FakeBillingClient.NEVER);
            });
            PluginCall price = new PluginCall(ID), ent = new PluginCall(ID);
            p.getProduct(price);
            Loop.advance(14_000L);
            eq(0, price.answers, "still waiting at 14 s");
            Loop.advance(2_000L);
            answeredOnce(price);
            rejectedWith(price, -3, OFFLINE);
            eq(2, p.clients.size(), "client replaced");
            eq(BillingClient.ConnectionState.CLOSED, p.clients.get(0).getConnectionState(), "old client closed");
            p.isEntitled(ent);
            Loop.drain();
            answeredOnce(price, ent);
            eq(false, r(ent, "entitled"), "next call answered by the new client");
        });

        scenario(() -> {
            SimPlugin p = start("product read: network error twice, then OK -> price loads", (i, f) ->
                f.productAnswers.addAll(Arrays.asList(12, 12)));
            PluginCall price = new PluginCall(ID);
            p.getProduct(price);
            Loop.drain();
            answeredOnce(price);
            eq(3, p.fake().productQueries, "product reads");
            eq(true, r(price, "available"), "price loaded");
        });

        scenario(() -> {
            SimPlugin p = start("product read: network error 3 times -> unavailable, code 12, network wording", (i, f) ->
                f.productAnswers.addAll(Arrays.asList(12, 12, 12, 12)));
            PluginCall price = new PluginCall(ID);
            p.getProduct(price);
            Loop.drain();
            answeredOnce(price);
            eq(3, p.fake().productQueries, "product reads");
            eq(false, r(price, "available"), "not available");
            eq(12, r(price, "billingCode"), "billingCode");
            eq(OFFLINE, r(price, "error"), "error text");
        });

        scenario(() -> {
            SimPlugin p = start("Subscribe after the Pro sheet: no second product read; trial offer; acknowledged", (i, f) -> {
                f.product = SimData.pro(ID, true);
            });
            PluginCall price = new PluginCall(ID), buy = new PluginCall(ID);
            p.getProduct(price);
            Loop.advance(5_000L);
            eq("Free", r(price, "introPrice"), "trial shown");
            eq(7, r(price, "introDays"), "7-day trial");
            p.purchase(buy);
            Loop.drain();
            answeredOnce(price, buy);
            eq(1, p.fake().productQueries, "product reads");
            eq(Arrays.asList("TRIAL_TOKEN"), p.fake().launchedOfferTokens, "offer sold");
            eq(true, r(buy, "entitled"), "entitled");
            eq(true, r(buy, "trial"), "counted as a trial");
            eq(1, p.fake().acks, "acknowledged");
        });

        scenario(() -> {
            SimPlugin p = start("product read over 15 min old is read again at Subscribe", (i, f) -> {});
            PluginCall price = new PluginCall(ID), buy = new PluginCall(ID);
            p.getProduct(price);
            Loop.advance(16L * 60_000L);
            p.purchase(buy);
            Loop.drain();
            answeredOnce(price, buy);
            eq(2, p.fake().productQueries, "product reads");
            eq(Arrays.asList("BASE_TOKEN"), p.fake().launchedOfferTokens, "offer sold");
            eq(true, r(buy, "entitled"), "entitled");
            eq(null, r(buy, "trial"), "no trial flag on a paid start");
            eq(1, p.fake().acks, "acknowledged");
        });

        scenario(() -> {
            SimPlugin p = start("already owned at launch (reinstall) -> Pro on, alreadyOwned", (i, f) -> {
                f.launchAnswers.add(BillingResponseCode.ITEM_ALREADY_OWNED);
                f.owned.add(SimData.purchase(ID, false, true));
            });
            PluginCall buy = new PluginCall(ID);
            p.purchase(buy);
            Loop.drain();
            answeredOnce(buy);
            eq(true, r(buy, "entitled"), "entitled");
            eq(true, r(buy, "alreadyOwned"), "alreadyOwned");
            eq(0, p.fake().acks, "nothing to acknowledge");
        });

        scenario(() -> {
            SimPlugin p = start("already owned from the sheet -> Pro on, alreadyOwned, acknowledged", (i, f) -> {
                f.sheetCode = BillingResponseCode.ITEM_ALREADY_OWNED;
                f.owned.add(SimData.purchase(ID, false, false));
            });
            PluginCall buy = new PluginCall(ID);
            p.purchase(buy);
            Loop.drain();
            answeredOnce(buy);
            eq(true, r(buy, "alreadyOwned"), "alreadyOwned");
            eq(1, p.fake().acks, "acknowledged");
        });

        scenario(() -> {
            SimPlugin p = start("sheet did not open (disconnected) -> reconnect, reopen once; user cancels", (i, f) -> {
                f.launchAnswers.add(BillingResponseCode.SERVICE_DISCONNECTED);
                f.sheetCode = BillingResponseCode.USER_CANCELED;
            });
            PluginCall buy = new PluginCall(ID);
            p.purchase(buy);
            Loop.drain();
            answeredOnce(buy);
            eq(2, p.fake().launches, "sheet launches");
            eq(2, p.fake().starts, "connections");
            eq(true, r(buy, "cancelled"), "cancelled");
            eq(0, p.fake().purchaseQueries, "no records read after a cancel");
        });

        scenario(() -> {
            SimPlugin p = start("sheet ends with a network error but Play has the payment -> Pro on (trial)", (i, f) -> {
                f.product = SimData.pro(ID, true);
                f.sheetCode = BillingResponseCode.NETWORK_ERROR;
                f.owned.add(SimData.purchase(ID, false, false));
            });
            PluginCall buy = new PluginCall(ID);
            p.purchase(buy);
            Loop.drain();
            answeredOnce(buy);
            eq(true, r(buy, "entitled"), "entitled");
            eq(true, r(buy, "trial"), "trial");
            eq(null, r(buy, "alreadyOwned"), "not 'already owned'");
            eq(1, p.fake().launches, "the sheet is never shown twice");
        });

        scenario(() -> {
            SimPlugin p = start("sheet ends with a network error, no payment -> rejected, code 12", (i, f) ->
                f.sheetCode = BillingResponseCode.NETWORK_ERROR);
            PluginCall buy = new PluginCall(ID);
            p.purchase(buy);
            Loop.drain();
            answeredOnce(buy);
            rejectedWith(buy, 12, OFFLINE);
            eq(1, p.fake().launches, "the sheet is never shown twice");
        });

        scenario(() -> {
            SimPlugin p = start("slow payment method -> pending", (i, f) -> {
                f.sheetPurchases.clear();
                f.sheetPurchases.add(SimData.purchase(ID, true, false));
            });
            PluginCall buy = new PluginCall(ID);
            p.purchase(buy);
            Loop.drain();
            answeredOnce(buy);
            eq(false, r(buy, "entitled"), "not entitled yet");
            eq(true, r(buy, "pending"), "pending");
            eq(0, p.fake().acks, "a pending purchase is not acknowledged");
        });

        scenario(() -> {
            SimPlugin p = start("entitlement check offline -> rejected (the app keeps the last Pro state)", (i, f) ->
                f.purchasesAnswers.addAll(Arrays.asList(12, 12, 12, 12)));
            PluginCall ent = new PluginCall(ID);
            p.isEntitled(ent);
            Loop.drain();
            answeredOnce(ent);
            eq(3, p.fake().purchaseQueries, "records reads");
            rejectedWith(ent, 12, OFFLINE);
        });

        scenario(() -> {
            SimPlugin p = start("restore finds Pro and acknowledges it", (i, f) ->
                f.owned.add(SimData.purchase(ID, false, false)));
            PluginCall restore = new PluginCall(ID);
            p.restore(restore);
            Loop.drain();
            answeredOnce(restore);
            eq(true, r(restore, "entitled"), "entitled");
            eq(1, p.fake().acks, "acknowledged");
        });

        scenario(() -> {
            SimPlugin p = start("app in the background at Subscribe -> rejected, no sheet", (i, f) -> {});
            android.app.Activity saved = com.getcapacitor.Plugin.simActivity;
            com.getcapacitor.Plugin.simActivity = null;
            try {
                PluginCall buy = new PluginCall(ID);
                p.purchase(buy);
                Loop.drain();
                answeredOnce(buy);
                eq("Purchase failed.", buy.rejectMessage, "message");
                eq(0, p.fake().launches, "no sheet");
            } finally {
                com.getcapacitor.Plugin.simActivity = saved;
            }
        });

        // renewal(): the app asks once why somebody switched off Pro's renewal
        renewal("Pro renews", true, true, pro(true));
        renewal("cancelled in the Play Store, still Pro", true, false, pro(false));
        renewal("cancelled, then bought again -> renews", true, true, pro(false), pro(true));
        renewal("a record that does not say -> no answer", true, null, pro(null));
        renewal("one cancelled, one that does not say -> no answer", true, null, pro(false), pro(null));
        renewal("no Pro", false, null);
        renewal("only a pending payment and another product -> not Pro", false, null,
            SimData.purchase(ID, true, false, true), SimData.purchase("another_product", false, true, false));

        scenario(() -> {
            SimPlugin p = start("renewal: offline -> rejected, code 12 (nobody is asked)", (i, f) ->
                f.purchasesAnswers.addAll(Arrays.asList(12, 12, 12, 12)));
            PluginCall ask = new PluginCall(ID);
            p.renewal(ask);
            Loop.drain();
            answeredOnce(ask);
            eq(3, p.fake().purchaseQueries, "records reads");
            rejectedWith(ask, 12, OFFLINE);
        });

        System.out.println();
        if (!failures.isEmpty()) {
            for (String f : failures) System.out.println("FAIL  " + f);
            System.out.println("FAIL  " + failed + " of " + (passed + failed) + " scenarios failed");
            System.exit(1);
        }
        System.out.println("PASS  " + passed + " scenarios");
    }
}
