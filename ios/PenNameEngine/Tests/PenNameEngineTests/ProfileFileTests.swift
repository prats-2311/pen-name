import Testing
import Foundation
@testable import PenNameEngine

@Suite struct ProfileFileTests {
  func tempURL() -> URL { FileManager.default.temporaryDirectory.appendingPathComponent("pp-\(UUID().uuidString)/profile.json") }

  @Test func roundTrip() throws {
    let url = tempURL()
    let p = setCategory(remember(PrivacyProfile(), "Acme Corp", .always), .providerName, true)
    try saveProfile(p, to: url)
    #expect(loadProfile(from: url) == p)
  }
  @Test func missingFileIsEmpty() { #expect(loadProfile(from: tempURL()).isEmpty) }
  @Test func damagedFileIsEmpty() throws {
    let url = tempURL()
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try Data("not json".utf8).write(to: url)
    #expect(loadProfile(from: url).isEmpty)
  }
  @Test func forgetEverythingRemovesTheFile() throws {
    let url = tempURL()
    try saveProfile(remember(PrivacyProfile(), "Acme", .always), to: url)
    try saveProfile(PrivacyProfile(), to: url)
    #expect(!FileManager.default.fileExists(atPath: url.path))
  }
}

// Same as the web: the profile remembers which "share instead" switches to start with, never the values.
struct SharingDefaultsTests {
  @Test func savesChoicesNotValues() throws {
    var p = PrivacyProfile()
    p.shareAge = true; p.shareSex = .female
    let json = String(data: try encodeProfile(p), encoding: .utf8)!
    #expect(json.contains(#""sharing":{"age":true,"sex":"female"}"#))
    let back = parseProfile(json.data(using: .utf8))
    #expect(back.shareAge && !back.shareState && back.shareSex == .female)
    #expect(!back.isEmpty)
  }
  @Test func readsTheWebFormatAndDropsJunk() {
    let p = parseProfile(#"{"alwaysCover":[],"sharing":{"age":"yes","state":true,"sex":"robot"}}"#.data(using: .utf8))
    #expect(!p.shareAge && p.shareState && p.shareSex == nil)
  }
  @Test func nothingSharedByDefault() {
    let p = PrivacyProfile()
    #expect(!p.shareAge && !p.shareState && p.shareSex == nil && p.isEmpty)
  }
}
