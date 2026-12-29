import Foundation
import Capacitor
import StoreKit

/// YardScout Pro subscription via StoreKit 2 — no third-party IAP service.
/// StoreKit 2 cryptographically verifies transactions on-device, which is the
/// right level of enforcement for an app whose Pro gate is client-side anyway.
///
/// JS surface (window.Capacitor.Plugins.Purchases):
///   getProduct({ productId })        -> { available, price, displayName, period,
///                                        periodUnit?, introPrice?, introPeriod?,
///                                        introCycles?, introMode?, introUnit?,
///                                        introValue?, introDays? }
///   purchase({ productId })          -> { entitled, trial?, expires? }
///   restore()                        -> { entitled, trial?, expires? }
///   isEntitled({ productId })        -> { entitled, trial?, expires? }
///   renewal({ productId })           -> { entitled, renews?, expires? }
///   getTransactionJws({ productId }) -> { entitled, jws? }   (ships with 1.4)
///
/// Free trial (2026-11-30): the App Store introductory offer on the Pro
/// subscription is a 7-day FREE_TRIAL. The intro keys are present only when
/// Apple says this Apple ID is eligible (isEligibleForIntroOffer: once per
/// person per subscription group), and product.purchase() applies the offer
/// by itself; nothing extra is passed. introMode / introUnit / introValue /
/// introDays are spelled out here (not left to Swift's description of the
/// enum) so the sheet can say "7-day" whether StoreKit reports the period as
/// 1 week or 7 days. trial / expires: the current entitlement is that free
/// trial and when it ends (ms since 1970), for the "free trial until" line.
@objc(PurchasesPlugin)
public class PurchasesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PurchasesPlugin"
    public let jsName = "Purchases"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProduct", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isEntitled", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "renewal", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getTransactionJws", returnType: CAPPluginReturnPromise),
    ]

    private func productId(from call: CAPPluginCall) -> String {
        return call.getString("productId") ?? "yardscout_pro_monthly"
    }

    static func unitName(_ unit: Product.SubscriptionPeriod.Unit) -> String {
        switch unit {
        case .day: return "day"
        case .week: return "week"
        case .month: return "month"
        case .year: return "year"
        default: return "unknown"
        }
    }

    static func modeName(_ mode: Product.SubscriptionOffer.PaymentMode) -> String {
        switch mode {
        case .freeTrial: return "freeTrial"
        case .payAsYouGo: return "payAsYouGo"
        case .payUpFront: return "payUpFront"
        default: return "other"
        }
    }

    /// "1 week" / "7 days": whole days, or nil for months and years.
    static func days(_ period: Product.SubscriptionPeriod) -> Int? {
        switch period.unit {
        case .day: return period.value
        case .week: return period.value * 7
        default: return nil
        }
    }

    /// Is this verified transaction the free-trial introductory offer?
    static func isFreeTrial(_ transaction: Transaction, product: Product?) async -> Bool {
        if #available(iOS 17.2, *) {
            if let offer = transaction.offer {
                return offer.type == .introductory && offer.paymentMode == .freeTrial
            }
            return false
        }
        // Before iOS 17.2: an introductory transaction is the subscription's
        // only intro offer, so it is the free trial when that offer is free.
        guard transaction.offerType == .introductory else { return false }
        var p = product
        if p == nil, let list = try? await Product.products(for: [transaction.productID]) { p = list.first }
        return p?.subscription?.introductoryOffer?.paymentMode == .freeTrial
    }

    /// { entitled, trial?, expires? } for the current entitlement.
    static func entitlementInfo(productId: String) async -> [String: Any] {
        for await entitlement in Transaction.currentEntitlements {
            if case .verified(let transaction) = entitlement,
               transaction.productID == productId,
               transaction.revocationDate == nil {
                var out: [String: Any] = ["entitled": true]
                if await isFreeTrial(transaction, product: nil) {
                    out["trial"] = true
                    if let exp = transaction.expirationDate {
                        out["expires"] = (exp.timeIntervalSince1970 * 1000).rounded()
                    }
                }
                return out
            }
        }
        return ["entitled": false]
    }

    /// Will Pro renew? { entitled, renews?, expires? } for the one question to
    /// someone who switched the renewal off (docs/app.js WHY PRO WON'T RENEW,
    /// 2026-12-29). A subscription cancelled in iOS Settings stays a current
    /// entitlement until its paid time or its trial ends (expires, ms since
    /// 1970). renews is left out when StoreKit does not say, so "not known" is
    /// never read as "no", and for a purchase shared by the family, which is
    /// somebody else's to cancel. Only looks: no sign-in sheet, no refresh.
    static func renewalInfo(productId: String) async -> [String: Any] {
        for await entitlement in Transaction.currentEntitlements {
            guard case .verified(let transaction) = entitlement,
                  transaction.productID == productId,
                  transaction.revocationDate == nil else { continue }
            var out: [String: Any] = ["entitled": true]
            if let exp = transaction.expirationDate {
                out["expires"] = (exp.timeIntervalSince1970 * 1000).rounded()
            }
            guard transaction.ownershipType == .purchased,
                  let group = transaction.subscriptionGroupID,
                  let statuses = try? await Product.SubscriptionInfo.status(for: group) else { return out }
            for status in statuses {
                guard case .verified(let latest) = status.transaction,
                      latest.originalID == transaction.originalID,
                      case .verified(let info) = status.renewalInfo else { continue }
                out["renews"] = info.willAutoRenew
            }
            return out
        }
        return ["entitled": false]
    }

    @objc func getProduct(_ call: CAPPluginCall) {
        let id = productId(from: call)
        Task {
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    call.resolve(["available": false])
                    return
                }
                var out: [String: Any] = [
                    "available": true,
                    "price": product.displayPrice,
                    "displayName": product.displayName,
                ]
                if let sub = product.subscription {
                    let unit = Self.unitName(sub.subscriptionPeriod.unit)
                    out["period"] = "\(sub.subscriptionPeriod.value) \(unit)"
                    out["periodUnit"] = unit
                    // Intro offer (2026-10-30; a 7-day free trial from
                    // 2026-11-30) — shown only to people Apple says are
                    // eligible (once per Apple ID). StoreKit applies it on
                    // purchase by itself; this is just so the sheet can say so.
                    if let intro = sub.introductoryOffer, await sub.isEligibleForIntroOffer {
                        let iunit = Self.unitName(intro.period.unit)
                        out["introPrice"] = intro.paymentMode == .freeTrial ? "Free" : intro.displayPrice
                        out["introPeriod"] = "\(intro.period.value) \(iunit)"
                        out["introCycles"] = intro.periodCount
                        out["introMode"] = Self.modeName(intro.paymentMode)
                        out["introUnit"] = iunit
                        out["introValue"] = intro.period.value
                        if let d = Self.days(intro.period) { out["introDays"] = d * max(1, intro.periodCount) }
                    }
                }
                call.resolve(out)
            } catch {
                call.resolve(["available": false, "error": error.localizedDescription])
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        let id = productId(from: call)
        Task {
            do {
                guard let product = try await Product.products(for: [id]).first else {
                    call.reject("Product not available.")
                    return
                }
                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    switch verification {
                    case .verified(let transaction):
                        await transaction.finish()
                        var out: [String: Any] = ["entitled": true]
                        // A free trial started (nothing charged today): the
                        // app counts it as a trial, never as a purchase.
                        if await Self.isFreeTrial(transaction, product: product) {
                            out["trial"] = true
                            if let exp = transaction.expirationDate {
                                out["expires"] = (exp.timeIntervalSince1970 * 1000).rounded()
                            }
                        }
                        call.resolve(out)
                    case .unverified:
                        call.reject("Purchase could not be verified.")
                    }
                case .userCancelled:
                    call.resolve(["entitled": false, "cancelled": true])
                case .pending:
                    // Ask-to-buy etc. — entitlement arrives later; the app
                    // re-checks isEntitled on every launch.
                    call.resolve(["entitled": false, "pending": true])
                @unknown default:
                    call.resolve(["entitled": false])
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func restore(_ call: CAPPluginCall) {
        let id = productId(from: call)
        Task {
            // AppStore.sync() forces a refresh from the App Store (sign-in UI
            // may appear); then re-derive entitlement from current state.
            try? await AppStore.sync()
            call.resolve(await Self.entitlementInfo(productId: id))
        }
    }

    @objc func isEntitled(_ call: CAPPluginCall) {
        let id = productId(from: call)
        Task {
            call.resolve(await Self.entitlementInfo(productId: id))
        }
    }

    @objc func renewal(_ call: CAPPluginCall) {
        let id = productId(from: call)
        Task {
            call.resolve(await Self.renewalInfo(productId: id))
        }
    }

    /// The raw StoreKit 2 signed transaction (JWS) for the current Pro
    /// entitlement. The app sends it to the entitlement API's /verify-ios,
    /// which verifies it OFFLINE against Apple's root certificate — that's
    /// how "Use Pro on other devices" links an email without any account.
    @objc func getTransactionJws(_ call: CAPPluginCall) {
        let id = productId(from: call)
        Task {
            for await entitlement in Transaction.currentEntitlements {
                if case .verified(let transaction) = entitlement,
                   transaction.productID == id,
                   transaction.revocationDate == nil {
                    call.resolve(["entitled": true, "jws": entitlement.jwsRepresentation])
                    return
                }
            }
            call.resolve(["entitled": false])
        }
    }

    static func checkEntitled(productId: String) async -> Bool {
        for await entitlement in Transaction.currentEntitlements {
            if case .verified(let transaction) = entitlement,
               transaction.productID == productId,
               transaction.revocationDate == nil {
                return true
            }
        }
        return false
    }
}
