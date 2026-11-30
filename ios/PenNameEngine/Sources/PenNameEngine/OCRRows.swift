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
  return rows.map { $0.sorted { $0.x < $1.x }.map { latinLookalikes($0.text) }.joined(separator: "  ") }.joined(separator: "\n")
}

// Text recognition sometimes reads Latin letters on a bill as Cyrillic or Greek look-alikes ("СРТ" for "CPT"),
// which hides a billing code from the checks. A word made only of Latin letters, digits and look-alikes is folded
// to Latin; a word with any other Cyrillic or Greek letter is a real word and stays as it is.
private let lookalikes: [Character: Character] = [
  "А": "A", "В": "B", "С": "C", "Е": "E", "Н": "H", "К": "K", "М": "M", "О": "O", "Р": "P", "Т": "T", "Х": "X", "У": "Y",
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y",
  "Α": "A", "Β": "B", "Ε": "E", "Η": "H", "Ι": "I", "Κ": "K", "Μ": "M", "Ν": "N", "Ο": "O", "Ρ": "P", "Τ": "T", "Χ": "X", "Υ": "Y", "Ζ": "Z",
]

public func latinLookalikes(_ text: String) -> String {
  text.split(separator: " ", omittingEmptySubsequences: false).map { word -> String in
    let foreign = word.unicodeScalars.contains { (0x0370...0x03FF).contains($0.value) || (0x0400...0x04FF).contains($0.value) }
    guard foreign, word.allSatisfy({ lookalikes[$0] != nil || $0.isASCII || !$0.isLetter }) else { return String(word) }
    return String(word.map { lookalikes[$0] ?? $0 })
  }.joined(separator: " ")
}
