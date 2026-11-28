// swift-tools-version: 6.0
import PackageDescription

// The Pen Name privacy engine for Apple platforms: a line-for-line port of src/engine (web),
// with the same rules, tokens, leak guard and bill checks, and the same tests.
let package = Package(
  name: "PenNameEngine",
  platforms: [.iOS(.v18), .macOS(.v15)],
  products: [.library(name: "PenNameEngine", targets: ["PenNameEngine"])],
  targets: [
    .target(name: "PenNameEngine"),
    .testTarget(name: "PenNameEngineTests", dependencies: ["PenNameEngine"]),
  ]
)
