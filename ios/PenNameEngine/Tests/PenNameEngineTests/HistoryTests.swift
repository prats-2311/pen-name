import Foundation
import Testing
@testable import PenNameEngine

// Same cases as src/engine/history.test.ts.
struct HistoryTests {
  let tokenMap: TokenMap = ["[PERSON_NAME_1]": "Maria Alvarez", "[SSN_1]": "914-00-2817", "[DATE_OF_BIRTH_1]": "06/14/1982",
                            "[INSURANCE_ID_1]": "AET-441092", "[ACCOUNT_NUMBER_1]": "MRH-882019"]
  let letter = "Dear Billing Department,\n\nAccount MRH-882019, member AET-441092, born 06/14/1982, SSN 914-00-2817.\n\nSincerely,\nMaria Alvarez"
  func finding(_ amount: Double) -> Finding {
    Finding(line: "CPT 99285 Maria Alvarez $1,850.00", issue: "Same code billed twice", reason: "Twice.", amount: amount, confidence: .high, source: .device)
  }
  let now = Date(timeIntervalSince1970: 1_795_946_400)

  @Test func keepsResultsAndRecoversProtectedDetails() throws {
    let r = makeRecord(title: "Emergency room visit", printedTotal: "$4,812.00", findings: [finding(1850), finding(92)], letter: letter, tokenMap: tokenMap, now: now)
    #expect(r.flaggedAmount == 1942)
    #expect(r.letter.contains("Maria Alvarez") && r.letter.contains("MRH-882019") && r.letter.contains("[SSN_1]"))
    let json = String(data: try encodeHistory([r]), encoding: .utf8)!
    for v in ["914-00-2817", "06/14/1982", "AET-441092", "CPT 99285 Maria"] { #expect(!json.contains(v)) }
  }

  @Test func newestFirstCappedAndDeletable() {
    var list: [CheckRecord] = []
    for i in 0..<(maxRecords + 3) {
      list = addRecord(list, makeRecord(title: "Bill \(i)", printedTotal: nil, findings: [], letter: "", tokenMap: [:], now: now.addingTimeInterval(Double(i))))
    }
    #expect(list.count == maxRecords && list[0].title == "Bill \(maxRecords + 2)")
    #expect(Set(list.map(\.id)).count == maxRecords)
    #expect(removeRecord(list, list[1].id).count == maxRecords - 1)
  }

  @Test func readsTheWebFormatAndDropsDamagedEntries() throws {
    let r = makeRecord(title: "Bill", printedTotal: nil, findings: [finding(10)], letter: "Hi", tokenMap: [:], now: now)
    let back = parseHistory(try encodeHistory([r]))
    #expect(back == [r])
    let web = #"[{"id":"a","savedAt":"2026-11-29T10:00:00.000Z","title":"Bill","flaggedAmount":10,"findings":[{"issue":"x","amount":10}],"letter":"Hi"},{"title":3},null]"#
    #expect(parseHistory(web.data(using: .utf8)).count == 1)
    #expect(parseHistory("nope".data(using: .utf8)).isEmpty)
  }

  @Test func savingAnEmptyListRemovesTheFile() throws {
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString).appendingPathComponent("history.json")
    try saveHistory([makeRecord(title: "B", printedTotal: nil, findings: [], letter: "", tokenMap: [:], now: now)], to: url)
    #expect(loadHistory(from: url).count == 1)
    try saveHistory([], to: url)
    #expect(!FileManager.default.fileExists(atPath: url.path))
  }
}
