import Foundation

// Deterministic checks on the device: codes billed more than once, and a total that doesn't match the charges.
public struct Charge: Sendable, Equatable {
  public let line: String, code: String, description: String
  public let amount: Double
}

// CPT/HCPCS/RX/revenue codes, NDC drug numbers (00093-7146-56) and dental CDT codes (D0120, with or without "CDT").
private let chargePattern = Pattern(#"^\s*((?:CPT|HCPCS|RX|HC|REV):?\s*[A-Z]?\d{3,5}[A-Z]?|NDC\s*\d{4,5}-\d{3,4}-\d{1,2}|(?:CDT\s*)?D\d{4})\s+(.+?)\s+\$\s?([\d,]+\.\d{2})\s*$"#, [.caseInsensitive])
// A priced line with no code ("Dispensing Fee $12.00") still counts toward the total; payments and what is owed don't.
private let feePattern = Pattern(#"^\s*([A-Za-z][A-Za-z ,&/-]{2,40}?)\s+\$\s?([\d,]+\.\d{2})\s*$"#)
private let notACharge = Pattern(#"paid|payment|adjust|allowed|insurance|credit|balance|owe|total|amount due|discount|deductible|copay|coinsurance"#, [.caseInsensitive])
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
    return Charge(line: squash(raw), code: squash(code.replacingOccurrences(of: #"^([A-Za-z]+)(?::\s*|\s+)"#, with: "$1 ", options: .regularExpression)).uppercased(), description: desc, amount: number(amt))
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
    let fees = text.components(separatedBy: "\n").compactMap { raw -> Double? in
      guard let m = feePattern.firstMatch(raw), let label = m[1], let amt = m[2], chargePattern.firstMatch(raw) == nil, notACharge.firstMatch(label) == nil else { return nil }
      return number(amt)
    }
    let stated = number(t), sum = charges.reduce(0) { $0 + $1.amount } + fees.reduce(0, +)
    if abs(stated - sum) > 0.5 {
      findings.append(Finding(line: squash(line), issue: "Total does not match the charges",
        reason: "The bill says \(money(stated)), but the listed charges add up to \(money(sum)).",
        amount: max(0, ((stated - sum) * 100).rounded() / 100), confidence: .high, source: .device))
    }
  }
  return findings
}

// Gemini's amount is its estimate of the overcharge; the card and the total show what the line actually bills,
// so a line with exactly one price uses that price.
private let pricePattern = Pattern(#"\$\s?([\d,]+\.\d{2})"#)

private func billedAmount(_ f: Finding) -> Finding {
  let prices = pricePattern.matches(f.line)
  guard prices.count == 1, let p = prices[0][1] else { return f }
  var out = f; out.amount = number(p); return out
}

public func mergeFindings(_ device: [Finding], _ cloud: [Finding]) -> [Finding] {
  let taken = Set(device.map { squash($0.line).lowercased() })
  return device + cloud.filter { !taken.contains(squash($0.line).lowercased()) }.map(billedAmount)
}
