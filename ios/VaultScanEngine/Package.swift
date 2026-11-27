// swift-tools-version: 6.0
import PackageDescription

// The VaultScan privacy engine for Apple platforms: a line-for-line port of src/engine (web),
// with the same rules, tokens, leak guard and bill checks, and the same tests.
let package = Package(
  name: "VaultScanEngine",
  platforms: [.iOS(.v18), .macOS(.v15)],
  products: [.library(name: "VaultScanEngine", targets: ["VaultScanEngine"])],
  targets: [
    .target(name: "VaultScanEngine"),
    .testTarget(name: "VaultScanEngineTests", dependencies: ["VaultScanEngine"]),
  ]
)
