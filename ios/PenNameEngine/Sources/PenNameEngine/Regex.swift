import Foundation

/// Small NSRegularExpression helpers so the patterns stay identical to the web engine's.
struct Pattern {
  let re: NSRegularExpression
  init(_ pattern: String, _ options: NSRegularExpression.Options = []) { re = try! NSRegularExpression(pattern: pattern, options: options) }

  func matches(_ s: String) -> [[String?]] {
    let ns = s as NSString
    return re.matches(in: s, range: NSRange(location: 0, length: ns.length)).map { m in
      (0..<m.numberOfRanges).map { i in m.range(at: i).location == NSNotFound ? nil : ns.substring(with: m.range(at: i)) }
    }
  }
  func firstMatch(_ s: String) -> [String?]? { matches(s).first }
}

func escapeRegex(_ s: String) -> String { NSRegularExpression.escapedPattern(for: s) }
