import Foundation
import PDFKit
import Testing
@testable import PenNameEngine

// The same test PDFs as the web tests (eval/pdf/render.ts): a portal statement with text, and a scan.
private func testPdf(_ name: String) -> PDFDocument {
  let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../../../eval/pdf/\(name)").standardized
  return PDFDocument(url: root)!
}

@Suite("bills that arrive as PDFs") struct PdfTests {
  @Test func portalStatementIsReadAndCoveredLikeAnyBill() async {
    let text = pdfBillText(testPdf("er-bill.pdf"))
    #expect(text?.contains("CPT 99285 Emergency Dept Visit, Level 5 $2,450.00") == true)
    let p = await prepare(text ?? "", RulesOnly())
    for v in ["Maria", "Alvarez", "06/14/1982", "914-00-2817", "AET-441092", "742 Oak", "78701", "555-0194", "maria.alvarez", "MRH-882019"] {
      #expect(!p.safeText.contains(v), "leaked \(v)")
    }
    for v in ["CPT 99285", "$2,450.00", "$1,850.00", "$4,812.00"] { #expect(p.safeText.contains(v)) }
    #expect(p.deviceFindings.contains { $0.issue == "Same code billed twice" })
  }

  @Test func scannedPdfHasNoTextSoItGoesThePhotoWay() {
    #expect(pdfBillText(testPdf("er-bill-scan.pdf")) == nil)
  }
}

@Suite("photo text with look-alike letters") struct LookalikeTests {
  @Test func cyrillicLookalikesInACodeAreReadAsLatin() async {
    // Apple Vision read "CPT" on a scanned PDF as Cyrillic С, Р and Т; the duplicate check must still see the code.
    let text = joinOCRRows([
      OCRBox(text: "СРТ 99285  Emergency Dept Visit, Level 5  $2,450.00", x: 0, y: 0.1, height: 0.02),
      OCRBox(text: "CPT 99285  Emergency Dept Physician Review, L5  $1,850.00", x: 0, y: 0.2, height: 0.02),
    ])
    #expect(text.hasPrefix("CPT 99285"))
    let p = await prepare(text, RulesOnly())
    #expect(p.deviceFindings.contains { $0.issue == "Same code billed twice" })
  }

  @Test func realNonLatinWordsStayAsTheyAre() {
    #expect(joinOCRRows([OCRBox(text: "Москва", x: 0, y: 0.1, height: 0.02)]) == "Москва")
  }
}
