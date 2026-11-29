import Foundation

/// Union of both detectors: only real occurrences in the text (a model can invent values), one entry per value.
public func mergeDetections(_ text: String, rules: [Detection], model: [Detection]) -> [Detection] {
  var order: [String] = []
  var byValue: [String: Detection] = [:]
  for d in rules + model {
    guard let v = inText(text, d.value.trimmingCharacters(in: .whitespacesAndNewlines)), v.count >= 2 else { continue }
    if var prev = byValue[v] {
      if prev.source != d.source && prev.source != .person { prev.source = .both; byValue[v] = prev }
    } else {
      byValue[v] = Detection(type: d.type, value: v, source: d.source)
      order.append(v)
    }
  }
  let all = order.compactMap { byValue[$0] }
    .filter { !($0.type == .dateOfBirth && $0.source == .model && onlyOtherDates(text, $0.value)) }
    .filter { !($0.source == .model && onlyChargeCodes(text, $0.value)) }
  // Drop a value that only ever appears inside a longer detected value (the street line of a full address).
  return all.filter { d in !onlyInsideLonger(text, d.value, all.map(\.value).filter { $0.count > d.value.count && $0.contains(d.value) }) }
}

private func positions(_ text: String, _ v: String) -> [Range<String.Index>] {
  var out: [Range<String.Index>] = []
  var from = text.startIndex
  while from < text.endIndex, let r = text.range(of: v, range: from..<text.endIndex) {
    out.append(r)
    from = text.index(after: r.lowerBound)
  }
  return out
}

private func onlyInsideLonger(_ text: String, _ v: String, _ longer: [String]) -> Bool {
  guard !longer.isEmpty else { return false }
  let spans = longer.flatMap { positions(text, $0) }
  return positions(text, v).allSatisfy { p in spans.contains { $0.lowerBound <= p.lowerBound && p.upperBound <= $0.upperBound } }
}

// Same as merge.ts: the on-device model sometimes calls the billing date a birth date. A date it alone found is dropped
// when every occurrence follows a billing, statement, claim or service date label; the rules still catch real "DOB:" dates.
private let otherDate = Pattern(#"(billing|statement|claim|service|admission|discharge|due|visit|processed)\s*date\s*[:#]?\s*$|date of service\s*[:#]?\s*$|\bDOS\s*[:#]?\s*$"#, [.caseInsensitive])

private func onlyOtherDates(_ text: String, _ v: String) -> Bool {
  positions(text, v).allSatisfy { r in
    let lineStart = text[..<r.lowerBound].lastIndex(of: "\n").map { text.index(after: $0) } ?? text.startIndex
    let before = String(text[lineStart..<r.lowerBound].suffix(40))
    return otherDate.firstMatch(before) != nil
  }
}

// The on-device model sometimes calls a billing code (D0120, CPT 99285, an NDC number) an ID. A value it alone found is
// dropped when every occurrence is the code at the start of a priced charge line, so the charges stay readable.
private let codePrefix = Pattern(#"^\s*(?:(?:CPT|HCPCS|CDT|NDC|RX)\s*)?$"#, [.caseInsensitive])
private let priced = Pattern(#"\$[\d,]+\.\d{2}\s*$"#)

private func onlyChargeCodes(_ text: String, _ v: String) -> Bool {
  positions(text, v).allSatisfy { r in
    let lineStart = text[..<r.lowerBound].lastIndex(of: "\n").map { text.index(after: $0) } ?? text.startIndex
    let lineEnd = text[r.lowerBound...].firstIndex(of: "\n") ?? text.endIndex
    return codePrefix.firstMatch(String(text[lineStart..<r.lowerBound])) != nil && priced.firstMatch(String(text[r.lowerBound..<lineEnd])) != nil
  }
}

/// A value as it occurs in the text. A photo reader can wrap a line inside a detail ("44 Mesa\nBoulevard") while the
/// model reports it on one line; then the text's own wrapped form is the one to cover. Not in the text at all: nil.
private func inText(_ text: String, _ value: String) -> String? {
  if value.isEmpty { return nil }
  if text.contains(value) { return value }
  let words = value.split(whereSeparator: \.isWhitespace).map(String.init)
  guard words.count > 1 else { return nil }
  return Pattern(words.map(escapeRegex).joined(separator: #"\s+"#)).firstMatch(text)?[0] ?? nil
}
