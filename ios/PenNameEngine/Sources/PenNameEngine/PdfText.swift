import Foundation
import PDFKit

// Bills from patient portals and insurers usually arrive as PDFs. PDFKit reads a PDF's text layer on the device,
// line by line, so the covering rules read it like any other bill (web: src/engine/pdfText.ts with pdf.js).
// A scanned PDF has no text layer: this returns nil and the app reads its first page as a photo instead.

public let pdfMaxPages = 5

public func pdfBillText(_ doc: PDFDocument) -> String? {
  let pages = (0..<min(doc.pageCount, pdfMaxPages)).compactMap { doc.page(at: $0)?.string }
  let text = pages.joined(separator: "\n\n").replacingOccurrences(of: "\u{FFFC}", with: "")
  return hasUsableText(text) ? text : nil
}

/// True when a PDF's text layer has enough to check: words and at least one number.
public func hasUsableText(_ text: String) -> Bool {
  text.filter { !$0.isWhitespace }.count >= 20 && text.contains { $0.isNumber }
}
