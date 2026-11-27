import Testing
@testable import VaultScanEngine

let bill = """
MEMORIAL REGIONAL HEALTH SYSTEM
Patient: Sarah Jenkins   DOB: 04/12/1989
SSN: 942-01-8492   Insurance ID: BCBS-A89210492
Address: 1428 Elm Street, Springfield, IL 62704
Phone: (217) 555-0143   Email: sarah.j@example.com
Account #: MRH-901842-A   Billing Date: 11/04/2026

CPT 99285  Emergency Dept Visit, Level 5          $2,450.00
CPT 36415  Venipuncture                             $180.00
TOTAL BALANCE DUE                                 $2,630.00
"""
let raw = ["Sarah Jenkins", "04/12/1989", "942-01-8492", "BCBS-A89210492", "1428 Elm Street, Springfield, IL 62704", "(217) 555-0143", "sarah.j@example.com", "MRH-901842-A"]

@Suite struct Rules {
  @Test func findsEveryLabelledDetail() {
    let values = findByRules(bill).map(\.value)
    for r in raw { #expect(values.contains(r), "missing \(r)") }
  }
  @Test func leavesBillingDataAlone() {
    let values = findByRules(bill).map(\.value)
    #expect(!values.contains("11/04/2026"))
    #expect(!values.contains { $0.contains("99285") || $0.contains("$") })
  }
  @Test func stopsAtNextLabelWithSingleSpaces() {
    let t = "Patient: Sarah Jenkins DOB: 04/12/1989\nSSN: 942-01-8492 Insurance ID: BCBS-A89210492\nAccount #: MRH-901842-A Billing Date: 11/04/2026"
    let values = findByRules(t).map(\.value)
    for v in ["Sarah Jenkins", "04/12/1989", "942-01-8492", "BCBS-A89210492", "MRH-901842-A"] { #expect(values.contains(v), "missing \(v)") }
    #expect(!values.contains { $0.contains("DOB") || $0.contains("Billing") || $0.contains("Insurance") })
  }
  @Test func findsUnlabelledAddressLinesNotCharges() {
    let t = "Daniel Kowalski\n9 Birch Lane\nAlbany, NY 12203\nCPT 71046 Chest X-Ray, 2 Views $540.00\nCPT 99285 Emergency Dept Visit, Level 5 $2,450.00"
    let values = findByRules(t).map(\.value)
    #expect(values.contains("9 Birch Lane"))
    #expect(values.contains("Albany, NY 12203"))
    #expect(!values.contains { $0.contains("CPT") || $0.contains("Views") || $0.contains("Level") })
  }
  @Test func findsUnlabelledSSNAndEmail() {
    let values = findByRules("call me re 123-45-6789 or a.b@c.org").map(\.value)
    #expect(values.contains("123-45-6789"))
    #expect(values.contains("a.b@c.org"))
  }
}

@Suite struct Merge {
  @Test func unionAllowListAndPresence() {
    let merged = mergeDetections(bill,
      rules: [Detection(type: .ssn, value: "942-01-8492", source: .rules)],
      model: [
        Detection(type: .personName, value: "Sarah Jenkins", source: .model),
        Detection(type: .personName, value: "Not In Text", source: .model),
        Detection(type: .ssn, value: "942-01-8492", source: .model),
      ])
    #expect(merged.map(\.value).sorted() == ["942-01-8492", "Sarah Jenkins"])
    #expect(merged.first { $0.value == "942-01-8492" }?.source == .both)
  }
  @Test func parsesModelTypesAndDropsUnknown() {
    #expect(PiiType(modelLabel: "Date of birth") == .dateOfBirth)
    #expect(PiiType(modelLabel: "BILLING_DATE") == nil)
  }
}

@Suite struct Tokens {
  @Test func replacesReusesAndRestores() {
    let text = "Dear Sarah Jenkins, SSN 942-01-8492. Thanks, Sarah Jenkins"
    let (safe, map) = tokenize(text, [Detection(type: .personName, value: "Sarah Jenkins", source: .rules), Detection(type: .ssn, value: "942-01-8492", source: .rules)])
    #expect(safe == "Dear [PERSON_NAME_1], SSN [SSN_1]. Thanks, [PERSON_NAME_1]")
    #expect(restore(safe, map) == text)
  }
  @Test func longerValuesFirst() {
    let (safe, _) = tokenize("Elm Street and 1428 Elm Street, IL", [Detection(type: .address, value: "1428 Elm Street, IL", source: .rules), Detection(type: .other, value: "Elm Street", source: .model)])
    #expect(safe == "[OTHER_1] and [ADDRESS_1]")
  }
  @Test func leaks() { #expect(findLeaks("hi 942-01-8492", ["942-01-8492", "x@y.z"]) == ["942-01-8492"]) }
}

@Suite struct BillChecksTests {
  let text = """
  Account #: [ACCOUNT_NUMBER_1] Billing Date: 11/04/2026
  CPT 99285 Emergency Dept Visit, Level 5 $2,450.00
  CPT 99285 Emergency Dept Physician Review, L5 $1,850.00
  CPT 80053 Comprehensive Metabolic Panel $420.00
  RX 00045 Acetaminophen 500mg (2 tablets) $75.00
  TOTAL BALANCE DUE $4,975.00
  """
  @Test func parses() {
    let c = parseCharges(text)
    #expect(c.count == 4)
    #expect(c[1].code == "CPT 99285" && c[1].amount == 1850)
  }
  @Test func duplicateAndTotal() {
    let f = checkBill(text)
    #expect(f.contains { $0.issue == "Same code billed twice" && $0.amount == 1850 && $0.source == .device })
    let t = f.first { $0.issue.hasPrefix("Total") }
    #expect(t?.amount == 180)
    #expect(t?.reason.contains("$4,975.00") == true && t?.reason.contains("$4,795.00") == true)
  }
  @Test func cleanBill() { #expect(checkBill("CPT 80053 Panel $420.00\nCPT 36415 Draw $20.00\nTOTAL $440.00").isEmpty) }
}

struct FakeDeps: ScanDeps {
  var modelAvailable = true
  var modelThrows = false
  let sent = Box()
  func onDeviceAvailable() async -> Bool { modelAvailable }
  func onDeviceFindPii(_ text: String) async throws -> [Detection] {
    if modelThrows { throw FakeError.boom }
    return [Detection(type: .personName, value: "Sarah Jenkins", source: .model)]
  }
  func cloudAudit(_ safeText: String) async throws -> AuditResult {
    sent.value = safeText
    return AuditResult(findings: [Finding(line: "CPT 36415", issue: "Possible unbundling", reason: "r", amount: 180, confidence: .medium, source: .cloud)],
                       letter: "Re account [ACCOUNT_NUMBER_1] for [PERSON_NAME_1].", model: "test-model", attempts: 1, sentChars: safeText.count)
  }
}
final class Box: @unchecked Sendable { var value: String? }
enum FakeError: Error { case boom }

@Suite struct PipelineTests {
  @Test func cloudSeesOnlyTokens() async throws {
    let d = FakeDeps()
    let p = await prepare(bill, d)
    let r = try await send(p, d)
    #expect(findLeaks(d.sent.value ?? "", raw).isEmpty)
    #expect(d.sent.value?.contains("CPT 99285") == true)
    #expect(r.letter.contains("Sarah Jenkins") && r.letter.contains("MRH-901842-A"))
    #expect(r.model == "test-model")
  }
  @Test func rulesOnlyWhenModelUnavailable() async {
    let p = await prepare(bill, FakeDeps(modelAvailable: false))
    #expect(p.localEngine == .rules)
    #expect(findLeaks(p.safeText, raw).isEmpty)
  }
  @Test func rulesCarryOnWhenModelThrows() async {
    let p = await prepare(bill, FakeDeps(modelThrows: true))
    #expect(p.localEngine == .rules)
    #expect(p.localError != nil)
    #expect(findLeaks(p.safeText, raw).isEmpty)
  }
  @Test func refusesToSendALeak() async {
    let d = FakeDeps()
    var p = await prepare(bill, d)
    p.safeText += " 942-01-8492"
    await #expect(throws: LeakError.self) { try await send(p, d) }
    #expect(d.sent.value == nil)
  }
  @Test func addCoverWorks() async throws {
    let d = FakeDeps()
    let p = await prepare(bill + "\nRef: Dr. Patel referral", d)
    let c = addCover(p, "Dr. Patel")
    #expect(!c.safeText.contains("Dr. Patel"))
    #expect(c.detections.first { $0.value == "Dr. Patel" }?.source == .person)
    #expect(addCover(c, "not in the bill").safeText == c.safeText)
  }
}

@Suite struct OCRRows {
  @Test func joinsWordsOnTheSameRowLeftToRight() {
    // Vision returns separate boxes for the description and the amount; y grows downward here.
    let boxes: [OCRBox] = [
      OCRBox(text: "$2,450.00", x: 0.70, y: 0.300, height: 0.03),
      OCRBox(text: "CPT 99285 Emergency Dept Visit, Level 5", x: 0.05, y: 0.302, height: 0.03),
      OCRBox(text: "MEMORIAL REGIONAL HEALTH SYSTEM", x: 0.05, y: 0.10, height: 0.03),
      OCRBox(text: "TOTAL BALANCE DUE", x: 0.05, y: 0.40, height: 0.03),
      OCRBox(text: "$2,630.00", x: 0.70, y: 0.399, height: 0.03),
    ]
    #expect(joinOCRRows(boxes) == "MEMORIAL REGIONAL HEALTH SYSTEM\nCPT 99285 Emergency Dept Visit, Level 5  $2,450.00\nTOTAL BALANCE DUE  $2,630.00")
    #expect(parseCharges(joinOCRRows(boxes)).first?.amount == 2450)
  }
}

@Suite struct ModelLines {
  @Test func parsesTypeValueLinesLeniently() {
    let out = """
    PERSON_NAME | Sarah Jenkins
    Date of birth | 04/12/1989
    - SSN | 942-01-8492
    TYPE: insurance ID, value: BCBS-A89210492
    BILLING_DATE | 11/04/2026
    nothing useful here
    """
    let d = parseModelPiiLines(out)
    #expect(d.map(\.value) == ["Sarah Jenkins", "04/12/1989", "942-01-8492", "BCBS-A89210492"])
    #expect(d.map(\.type) == [.personName, .dateOfBirth, .ssn, .insuranceId])
    #expect(d.allSatisfy { $0.source == .model })
  }
}
