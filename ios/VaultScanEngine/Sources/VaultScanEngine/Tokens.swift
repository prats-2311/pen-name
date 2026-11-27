import Foundation

public typealias TokenMap = [String: String]

public func tokenize(_ text: String, _ detections: [Detection]) -> (safeText: String, tokenMap: TokenMap) {
  var counts: [PiiType: Int] = [:]
  var tokenFor: [String: String] = [:]
  var map: TokenMap = [:]
  let position = { (v: String) in text.range(of: v).map { text.distance(from: text.startIndex, to: $0.lowerBound) } ?? Int.max }
  // Tokens in reading order, so [PERSON_NAME_1] is the first name on the page.
  for d in detections.sorted(by: { position($0.value) < position($1.value) }) where tokenFor[d.value] == nil {
    counts[d.type, default: 0] += 1
    let token = "[\(d.type.rawValue)_\(counts[d.type]!)]"
    tokenFor[d.value] = token
    map[token] = d.value
  }
  var safe = text
  // Longer values first so a short value inside a longer one doesn't split it.
  for d in detections.sorted(by: { $0.value.count > $1.value.count }) {
    safe = safe.replacingOccurrences(of: d.value, with: tokenFor[d.value]!)
  }
  return (safe, map)
}

private let tokenPattern = Pattern(#"\[[A-Z_]+_\d+\]"#)

public func restore(_ text: String, _ map: TokenMap) -> String {
  var out = text
  for token in Set(tokenPattern.matches(text).compactMap { $0[0] }) { if let v = map[token] { out = out.replacingOccurrences(of: token, with: v) } }
  return out
}

public func findLeaks(_ text: String, _ raw: [String]) -> [String] { raw.filter { !$0.isEmpty && text.contains($0) } }

func containsToken(_ s: String) -> Bool { tokenPattern.firstMatch(s) != nil }
