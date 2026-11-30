import Testing
@testable import PenNameEngine

// Same cases as src/engine/chargeColon.test.ts: a reader wrote "CPT: 99285" with a colon.
@Suite("charge codes written with a colon") struct ChargeColonTests {
  @Test func findsTheSameCodeBilledTwiceEvenWithAColon() async {
    let bill = "Patient: Maria Alvarez\nCPT: 99285 Emergency Dept Visit, Level 5 $2,450.00\nCPT 99285 Emergency Dept Physician Review, L5 $1,850.00\nRX: 00045 Acetaminophen 500mg $92.00\nTOTAL BALANCE DUE $4,392.00"
    let p = await prepare(bill, RulesOnly())
    let dup = p.deviceFindings.first { $0.issue == "Same code billed twice" }
    #expect(dup?.reason.hasPrefix("CPT 99285 also appears") == true)
    #expect(!p.deviceFindings.contains { $0.issue.lowercased().contains("total") })
    #expect(p.safeText.contains("CPT: 99285 Emergency Dept Visit, Level 5 $2,450.00"))
  }

  @Test func leavesDentalCodesAsTheyAre() async {
    let p = await prepare("D0120 Periodic oral evaluation $65.00\nD0120 Periodic oral evaluation $65.00", RulesOnly())
    #expect(p.deviceFindings.first { $0.issue == "Same code billed twice" }?.reason.hasPrefix("D0120 also appears") == true)
  }
}
