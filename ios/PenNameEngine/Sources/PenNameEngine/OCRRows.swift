import Foundation

/// One recognised text box, in normalised coordinates with y growing downward.
public struct OCRBox: Sendable {
  public let text: String
  public let x: Double, y: Double, height: Double
  public init(text: String, x: Double, y: Double, height: Double) { self.text = text; self.x = x; self.y = y; self.height = height }
}

/// Vision returns a bill's columns as separate boxes. Rebuild the rows: boxes whose vertical centres are
/// within half a line height share a row; each row reads left to right, columns joined by two spaces
/// (which the label rules treat as a field boundary).
public func joinOCRRows(_ boxes: [OCRBox]) -> String {
  var rows: [[OCRBox]] = []
  for b in boxes.sorted(by: { $0.y < $1.y }) {
    if let last = rows.last?.last, abs(last.y - b.y) < max(last.height, b.height) / 2 { rows[rows.count - 1].append(b) } else { rows.append([b]) }
  }
  return rows.map { $0.sorted { $0.x < $1.x }.map(\.text).joined(separator: "  ") }.joined(separator: "\n")
}
