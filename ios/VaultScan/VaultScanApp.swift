import SwiftUI
import FirebaseCore
import FirebaseAppCheck

@main
struct VaultScanApp: App {
  init() {
    #if DEBUG
    AppCheck.setAppCheckProviderFactory(AppCheckDebugProviderFactory())
    #endif
    FirebaseApp.configure()
  }

  var body: some Scene {
    WindowGroup { SpikeView() }
  }
}
