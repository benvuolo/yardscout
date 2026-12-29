import SwiftUI

/// Apple's test store only works inside an app; this is that app.
@main
struct HostApp: App {
    var body: some Scene {
        WindowGroup { Text("Purchases test") }
    }
}
