import Foundation

/// Union of both detectors: only real occurrences in the text (a model can invent values), one entry per value.
public func mergeDetections(_ text: String, rules: [Detection], model: [Detection]) -> [Detection] {
  var order: [String] = []
  var byValue: [String: Detection] = [:]
  for d in rules + model {
    let v = d.value.trimmingCharacters(in: .whitespacesAndNewlines)
    guard v.count >= 2, text.contains(v) else { continue }
    if var prev = byValue[v] {
      if prev.source != d.source && prev.source != .person { prev.source = .both; byValue[v] = prev }
    } else {
      byValue[v] = Detection(type: d.type, value: v, source: d.source)
      order.append(v)
    }
  }
  return order.compactMap { byValue[$0] }
}
