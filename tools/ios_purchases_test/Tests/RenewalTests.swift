import StoreKit
import StoreKitTest
import XCTest
@testable import Host

/// PurchasesPlugin.renewal() against Apple's test store (2026-12-29): what the
/// app learns before it asks someone why they switched Pro's renewal off
/// (docs/app.js WHY PRO WON'T RENEW). Bought, switched off, on again, ended.
final class RenewalTests: XCTestCase {
    private let id = "yardscout_pro_monthly"
    private var store: SKTestSession!

    override func setUp() async throws {
        store = try SKTestSession(configurationFileNamed: "Products")
        store.resetToDefaultState()
        store.disableDialogs = true
        store.clearTransactions()
    }

    /// The plugin's answer once it is the expected one, or the last one after
    /// 15 s: the simulator's store passes a change on with a delay.
    private func look(_ entitled: Bool, _ renews: Bool?) async -> [String: Any] {
        var said: [String: Any] = [:]
        for _ in 0..<60 {
            said = await PurchasesPlugin.renewalInfo(productId: id)
            if said["entitled"] as? Bool == entitled && said["renews"] as? Bool == renews { break }
            try? await Task.sleep(nanoseconds: 250_000_000)
        }
        return said
    }

    func testRenewalOnOffAndEnded() async throws {
        var said = await look(false, nil)
        XCTAssertEqual(said["entitled"] as? Bool, false, "nothing bought: \(said)")
        XCTAssertNil(said["renews"], "nothing bought: \(said)")

        _ = try await store.buyProduct(identifier: id)
        said = await look(true, true)
        XCTAssertEqual(said["entitled"] as? Bool, true, "bought: \(said)")
        XCTAssertEqual(said["renews"] as? Bool, true, "bought: \(said)")
        let end = try XCTUnwrap(said["expires"] as? Double, "bought: \(said)")
        let days = (end / 1000 - Date().timeIntervalSince1970) / 86400
        XCTAssertTrue((27...32).contains(days), "a month from now, in ms since 1970: \(days) days")

        let bought = try XCTUnwrap(store.allTransactions().last).identifier
        try store.disableAutoRenewForTransaction(identifier: bought)
        said = await look(true, false)
        XCTAssertEqual(said["entitled"] as? Bool, true, "switched off, still Pro: \(said)")
        XCTAssertEqual(said["renews"] as? Bool, false, "switched off: \(said)")
        XCTAssertEqual(said["expires"] as? Double, end, "switched off, same end: \(said)")
        let pro = await PurchasesPlugin.entitlementInfo(productId: id)
        XCTAssertEqual(pro["entitled"] as? Bool, true, "switched off, isEntitled still says Pro: \(pro)")

        try store.enableAutoRenewForTransaction(identifier: bought)
        said = await look(true, true)
        XCTAssertEqual(said["renews"] as? Bool, true, "switched on again: \(said)")

        try store.expireSubscription(productIdentifier: id)
        said = await look(false, nil)
        XCTAssertEqual(said["entitled"] as? Bool, false, "ended: \(said)")
        XCTAssertNil(said["renews"], "ended: \(said)")
    }

    /// The method answers from JavaScript only when it is in this list.
    func testTheAppCanCallIt() {
        let plugin = PurchasesPlugin()
        let names = plugin.pluginMethods.map { $0.name }
        for name in ["getProduct", "purchase", "restore", "isEntitled", "renewal", "getTransactionJws"] {
            XCTAssertTrue(names.contains(name), "\(name) is not in pluginMethods: \(names)")
            XCTAssertTrue(plugin.responds(to: NSSelectorFromString("\(name):")), "no such method: \(name)")
        }
    }
}
