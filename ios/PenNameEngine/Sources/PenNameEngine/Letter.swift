import Foundation

// Same as src/engine/letter.ts. Gemini never sees what the on-device checks found, so those findings are
// added to the filled-in letter on the device. Gemini's own text (safeLetter) is unchanged.
public let deviceFindingsIntro = "I also checked the bill myself and found:"

private let signOff = Pattern(#"\n\s*(Sincerely|Regards|Best regards|Kind regards|Thank you|Yours)[^\n]*\n[\s\S]*$"#, [.caseInsensitive])
private let codeIn = Pattern(#"\b(?:CPT|HCPCS|RX)?\s*([A-Z]?\d{4,5})\b"#, [.caseInsensitive])
private let moneyIn = Pattern(#"\$[\d,]+\.\d{2}"#)

private func alreadyCovered(_ letter: String, _ f: Finding) -> Bool {
  if let code = codeIn.firstMatch(f.line)?[1] ?? nil, letter.contains(code) { return true }
  if let money = moneyIn.firstMatch(f.line)?[0] ?? nil { return letter.contains(money) }
  return false
}

public func withDeviceFindings(_ letter: String, _ findings: [Finding]) -> String {
  let add = findings.filter { $0.source == .device && !alreadyCovered(letter, $0) }
  guard !add.isEmpty else { return letter }
  let para = deviceFindingsIntro + "\n" + add.map { "- \($0.issue): \($0.reason)" }.joined(separator: "\n")
  let ns = letter as NSString
  guard let m = signOff.re.firstMatch(in: letter, range: NSRange(location: 0, length: ns.length)) else {
    return letter.trimmingCharacters(in: .whitespacesAndNewlines) + "\n\n" + para
  }
  return withSignOff(ns.substring(to: m.range.location), para, ns.substring(from: m.range.location))
}

private func withSignOff(_ head: String, _ para: String, _ tail: String) -> String {
  var h = head
  while h.last?.isWhitespace == true { h.removeLast() }
  var t = Substring(tail)
  while t.first?.isWhitespace == true { t.removeFirst() }
  return h + "\n\n" + para + "\n\n" + t
}

/// Splits the filled-in letter around the paragraph the device added, so the letter screen can mark it.
public func splitDeviceParagraph(_ letter: String) -> (before: String, device: String?, after: String) {
  guard let start = letter.range(of: deviceFindingsIntro) else { return (letter, nil, "") }
  let before = String(letter[..<start.lowerBound]).trimmingCharacters(in: .whitespacesAndNewlines)
  let rest = letter[start.lowerBound...]
  guard let gap = rest.range(of: #"\n\s*\n"#, options: .regularExpression) else {
    return (before, String(rest).trimmingCharacters(in: .whitespacesAndNewlines), "")
  }
  return (before, String(rest[..<gap.lowerBound]), String(rest[gap.upperBound...]).trimmingCharacters(in: .whitespacesAndNewlines))
}
