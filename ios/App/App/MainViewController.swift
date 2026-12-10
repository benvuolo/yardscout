import UIKit
import Capacitor

/// Registers the in-app plugins (Main.storyboard points here instead of the
/// stock CAPBridgeViewController).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(PurchasesPlugin())
        bridge?.registerPluginInstance(ReviewPlugin())
        bridge?.registerPluginInstance(AppEnvPlugin())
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
///   testDevice() -> { testDevice: Bool }
@objc(AppEnvPlugin)
public class AppEnvPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppEnvPlugin"
    public let jsName = "AppEnv"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "testDevice", returnType: CAPPluginReturnPromise),
    ]

    @objc func testDevice(_ call: CAPPluginCall) {
        let receipt = Bundle.main.appStoreReceiptURL?.lastPathComponent
        call.resolve(["testDevice": receipt == "sandboxReceipt"])
    }
}
