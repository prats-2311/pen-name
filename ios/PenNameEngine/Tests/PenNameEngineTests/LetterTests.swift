import Testing
@testable import PenNameEngine

// Same cases as src/engine/letter.test.ts.
struct LetterTests {
  let total = Finding(line: "TOTAL BALANCE DUE $1,940.00", issue: "Total does not match the charges",
                      reason: "The bill says $1,940.00, but the listed charges add up to $1,040.00.", amount: 900, confidence: .high, source: .device)
  let dup = Finding(line: "CPT 99285 Emergency Dept Physician Review, L5 $1,850.00", issue: "Same code billed twice",
                    reason: "CPT 99285 also appears on another line.", amount: 1850, confidence: .medium, source: .device)
  let letter = "Dear Billing Department,\n\nPlease review the venipuncture charge.\n\nSincerely,\n\nDavid Chen"

  @Test func addsDeviceFindingsBeforeSignOff() {
    let out = withDeviceFindings(letter, [total])
    #expect(out.contains("but the listed charges add up to $1,040.00."))
    #expect(out.range(of: "$1,940.00")!.lowerBound < out.range(of: "Sincerely,")!.lowerBound)
    #expect(out.hasSuffix("Sincerely,\n\nDavid Chen"))
    #expect(!out.contains("\n\n\n"))
  }
  @Test func skipsWhatTheLetterAlreadyCovers() {
    let covered = "Dear Billing Department,\n\nCPT code 99285 appears twice.\n\nSincerely,\nDavid Chen"
    #expect(withDeviceFindings(covered, [dup]) == covered)
  }
  @Test func ignoresCloudFindings() {
    var f = total; f.source = .cloud
    #expect(withDeviceFindings(letter, [f]) == letter)
  }
  @Test func appendsWithoutSignOff() {
    let out = withDeviceFindings("Please review my bill.", [total])
    #expect(out.hasPrefix("Please review my bill.\n\n"))
    #expect(out.contains("$1,040.00"))
  }
  @Test func nothingToAdd() { #expect(withDeviceFindings(letter, []) == letter) }
}

// The letter screen marks the paragraph the phone added; copied text stays plain.
struct DeviceParagraphTests {
  @Test func splitsOutTheDeviceParagraph() {
    let letter = "Dear Billing Department,\n\nPlease review.\n\n\(deviceFindingsIntro)\n- Same code billed twice: CPT 99285.\n\nSincerely,\nDavid Chen"
    let parts = splitDeviceParagraph(letter)
    #expect(parts.before == "Dear Billing Department,\n\nPlease review.")
    #expect(parts.device == "\(deviceFindingsIntro)\n- Same code billed twice: CPT 99285.")
    #expect(parts.after == "Sincerely,\nDavid Chen")
  }
  @Test func noDeviceParagraphLeavesLetterWhole() {
    let parts = splitDeviceParagraph("Dear Billing Department,\n\nSincerely,\nDavid Chen")
    #expect(parts.device == nil)
    #expect(parts.before == "Dear Billing Department,\n\nSincerely,\nDavid Chen")
  }
}
