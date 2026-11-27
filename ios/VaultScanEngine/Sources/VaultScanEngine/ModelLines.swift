import Foundation

/// Parses the on-device model's plain-text answer: one personal detail per line as "TYPE | value".
/// Lenient about bullets and the "TYPE: x, value: y" shape small models sometimes use; drops types outside the allow-list.
public func parseModelPiiLines(_ text: String) -> [Detection] {
  text.components(separatedBy: .newlines).compactMap { raw in
    var line = raw.trimmingCharacters(in: .whitespaces)
    line = line.replacingOccurrences(of: #"^[-*•\d.)\s]+"#, with: "", options: .regularExpression)
    let parts: [String]
    if line.contains("|") {
      parts = line.split(separator: "|", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
    } else if let m = line.range(of: #"(?i)^type:\s*(.+?),\s*value:\s*(.+)$"#, options: .regularExpression) {
      let s = String(line[m])
      let t = s.replacingOccurrences(of: #"(?i)^type:\s*(.+?),\s*value:\s*(.+)$"#, with: "$1", options: .regularExpression)
      let v = s.replacingOccurrences(of: #"(?i)^type:\s*(.+?),\s*value:\s*(.+)$"#, with: "$2", options: .regularExpression)
      parts = [t, v]
    } else { return nil }
    guard parts.count == 2, let type = PiiType(modelLabel: parts[0]), !parts[1].isEmpty else { return nil }
    return Detection(type: type, value: parts[1], source: .model)
  }
}
