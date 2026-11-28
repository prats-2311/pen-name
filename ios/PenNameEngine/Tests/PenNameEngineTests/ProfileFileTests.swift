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
