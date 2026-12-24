import UIKit
import Capacitor

/// Registers the in-app plugins (Main.storyboard points here instead of the
/// stock CAPBridgeViewController).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(PurchasesPlugin())
        bridge?.registerPluginInstance(ReviewPlugin())
        bridge?.registerPluginInstance(AppEnvPlugin())
        bridge?.registerPluginInstance(BuzzPlugin())
    }
}

/// Touch feedback (2026-12-22, owner ask): the phone's own taps when something
/// the person did has worked. iOS plays them only on a phone with a Taptic
/// Engine and with System Haptics on, so there is no setting of ours.
/// docs/app.js (buzz) decides when. The Android twin is BuzzPlugin.java. It
/// lives in this file so the Xcode project needs no new entry.
///
/// JS surface (window.Capacitor.Plugins.Buzz):
///   feel({ kind: "off" | "add" | "win" }) -> {}
@objc(BuzzPlugin)
public class BuzzPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BuzzPlugin"
    public let jsName = "Buzz"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "feel", returnType: CAPPluginReturnPromise),
    ]

    @objc func feel(_ call: CAPPluginCall) {
        let kind = call.getString("kind") ?? "off"
        DispatchQueue.main.async {
            switch kind {
            case "win":
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "add":
                UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            default:
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
            call.resolve()
        }
    }
}

/// Is this iPhone one of Apple's test devices? (2026-12-10) TestFlight and
/// App Review run the app with a sandbox App Store receipt, whose file name
/// is "sandboxReceipt"; a customer's App Store install has "receipt".
/// docs/app.js asks once at launch and does not count visits from a test
/// device. The Android twin is AppEnvPlugin.java (Google's Firebase Test Lab
/// phones). It lives in this file so the Xcode project needs no new entry.
///
/// JS surface (window.Capacitor.Plugins.AppEnv):
///   testDevice() -> { testDevice: Bool, version, build, from }
/// version, build and from ("store", else "other") since 2026-12-24: the app
/// counts failures under its build (see AppEnvPlugin.java).
@objc(AppEnvPlugin)
public class AppEnvPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppEnvPlugin"
    public let jsName = "AppEnv"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "testDevice", returnType: CAPPluginReturnPromise),
    ]

    @objc func testDevice(_ call: CAPPluginCall) {
        let receipt = Bundle.main.appStoreReceiptURL?.lastPathComponent
        let info = Bundle.main.infoDictionary
        call.resolve([
            "testDevice": receipt == "sandboxReceipt",
            "version": info?["CFBundleShortVersionString"] as? String ?? "",
            "build": info?["CFBundleVersion"] as? String ?? "",
            "from": receipt == "receipt" ? "store" : "other"
        ])
    }
}
