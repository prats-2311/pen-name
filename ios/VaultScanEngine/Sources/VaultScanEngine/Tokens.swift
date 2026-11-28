import Foundation

public typealias TokenMap = [String: String]

public func tokenize(_ text: String, _ detections: [Detection]) -> (safeText: String, tokenMap: TokenMap) {
  let r = tokenizeAll([(text, detections)])
  return (r.safeTexts[0], r.tokenMap)
}

/// One token map across several documents: a value found in any document is covered in all of them, and the same value
/// gets the same token everywhere. Tokens in `keep` hold their numbers, so text already pasted elsewhere still restores.
public func tokenizeAll(_ docs: [(text: String, detections: [Detection])], keep: TokenMap = [:]) -> (safeTexts: [String], tokenMap: TokenMap) {
  let all = docs.flatMap(\.detections)
  let joined = docs.map(\.text).joined(separator: "\n")
  var counts: [PiiType: Int] = [:]
  var tokenFor: [String: String] = [:]
  var map: TokenMap = [:]
  for (token, value) in keep where all.contains(where: { $0.value == value }) {
    tokenFor[value] = token
    map[token] = value
    if let m = keptToken.firstMatch(token), let t = m[1].flatMap(PiiType.init(rawValue:)), let n = m[2].flatMap({ Int($0) }) {
      counts[t] = max(counts[t, default: 0], n)
    }
  }
  let position = { (v: String) in joined.range(of: v).map { joined.distance(from: joined.startIndex, to: $0.lowerBound) } ?? Int.max }
  // Tokens in reading order, so [PERSON_NAME_1] is the first name on the first page.
  for d in all.sorted(by: { position($0.value) < position($1.value) }) where tokenFor[d.value] == nil {
    counts[d.type, default: 0] += 1
    let token = "[\(d.type.rawValue)_\(counts[d.type]!)]"
    tokenFor[d.value] = token
    map[token] = d.value
  }
  // Longer values first so a short value inside a longer one doesn't split it.
  let longestFirst = tokenFor.keys.sorted { $0.count > $1.count }
  let safeTexts = docs.map { doc in longestFirst.reduce(doc.text) { $0.replacingOccurrences(of: $1, with: tokenFor[$1]!) } }
  return (safeTexts, map)
}

private let keptToken = Pattern(#"^\[([A-Z_]+)_(\d+)\]$"#)

private let tokenPattern = Pattern(#"\[[A-Z_]+_\d+\]"#)

public func restore(_ text: String, _ map: TokenMap) -> String {
  var out = text
  for token in Set(tokenPattern.matches(text).compactMap { $0[0] }) { if let v = map[token] { out = out.replacingOccurrences(of: token, with: v) } }
  return out
}

public func findLeaks(_ text: String, _ raw: [String]) -> [String] { raw.filter { !$0.isEmpty && text.contains($0) } }

func containsToken(_ s: String) -> Bool { tokenPattern.firstMatch(s) != nil }
