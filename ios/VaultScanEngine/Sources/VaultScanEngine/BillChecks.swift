import Foundation

// Deterministic checks on the device: codes billed more than once, and a total that doesn't match the charges.
public struct Charge: Sendable, Equatable {
  public let line: String, code: String, description: String
  public let amount: Double
}

private let chargePattern = Pattern(#"^\s*((?:CPT|HCPCS|RX|HC|REV|NDC)\s*[A-Z]?\d{3,5}[A-Z]?)\s+(.+?)\s+\$\s?([\d,]+\.\d{2})\s*$"#, [.caseInsensitive])
private let totalPattern = Pattern(#"^\s*(?:TOTAL(?: BALANCE)?(?: DUE)?|BALANCE DUE|AMOUNT DUE|TOTAL CHARGES)\b.*?\$\s?([\d,]+\.\d{2})\s*$"#, [.caseInsensitive, .anchorsMatchLines])

private func number(_ s: String) -> Double { Double(s.replacingOccurrences(of: ",", with: "")) ?? 0 }
private func squash(_ s: String) -> String { s.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression) }

public func money(_ n: Double) -> String {
  let f = NumberFormatter()
  f.numberStyle = .decimal; f.minimumFractionDigits = 2; f.maximumFractionDigits = 2; f.locale = Locale(identifier: "en_US")
  return "$" + (f.string(from: NSNumber(value: n)) ?? "\(n)")
}

public func parseCharges(_ text: String) -> [Charge] {
  text.components(separatedBy: "\n").compactMap { raw in
    guard let m = chargePattern.firstMatch(raw), let code = m[1], let desc = m[2], let amt = m[3] else { return nil }
    return Charge(line: squash(raw), code: squash(code).uppercased(), description: desc, amount: number(amt))
  }
}

public func checkBill(_ text: String) -> [Finding] {
  let charges = parseCharges(text)
  var findings: [Finding] = []
  var seen: [String: Charge] = [:]
  for c in charges {
    guard let first = seen[c.code] else { seen[c.code] = c; continue }
    findings.append(Finding(line: c.line, issue: "Same code billed twice",
      reason: "\(c.code) also appears on the line \"\(first.line)\". Sometimes this is a separate doctor's fee, but it is worth asking the billing office to confirm it is not a duplicate.",
      amount: c.amount, confidence: .medium, source: .device))
  }
  if let m = totalPattern.firstMatch(text), let line = m[0], let t = m[1], !charges.isEmpty {
    let stated = number(t), sum = charges.reduce(0) { $0 + $1.amount }
    if abs(stated - sum) > 0.5 {
      findings.append(Finding(line: squash(line), issue: "Total does not match the charges",
        reason: "The bill says \(money(stated)), but the listed charges add up to \(money(sum)).",
        amount: max(0, ((stated - sum) * 100).rounded() / 100), confidence: .high, source: .device))
    }
  }
  return findings
}

public func mergeFindings(_ device: [Finding], _ cloud: [Finding]) -> [Finding] {
  let taken = Set(device.map { squash($0.line).lowercased() })
  return device + cloud.filter { !taken.contains(squash($0.line).lowercased()) }
}
