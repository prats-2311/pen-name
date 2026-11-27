import SwiftUI
import FirebaseCore
import FirebaseAppCheck

@main
struct VaultScanApp: App {
  init() {
    #if DEBUG
    AppCheck.setAppCheckProviderFactory(AppCheckDebugProviderFactory())
    #endif
    if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {
      FirebaseApp.configure()
    }
  }

  var body: some Scene {
    WindowGroup {
      if ProcessInfo.processInfo.arguments.contains("-spike") { SpikeView() } else { RootView() }
    }
  }
}
