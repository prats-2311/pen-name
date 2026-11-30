import Testing
@testable import PenNameEngine

// Same cases as billChecks.test.ts: cards and totals show what the line bills, not Gemini's overcharge estimate.
@Suite("the amount on a cloud finding") struct BilledAmountTests {
  private func f(_ line: String, _ amount: Double) -> Finding {
    Finding(line: line, issue: "i", reason: "r", amount: amount, confidence: .medium, source: .cloud)
  }
  @Test func usesTheLinesBilledAmountWhenItHasOnePrice() {
    #expect(mergeFindings([], [f("RX 00045 Acetaminophen 500mg $92.00", 90)])[0].amount == 92)
  }
  @Test func keepsGeminisAmountWithNoPriceOrSeveral() {
    #expect(mergeFindings([], [f("Facility fee", 40)])[0].amount == 40)
    #expect(mergeFindings([], [f("CPT 1 $10.00 and CPT 2 $20.00", 40)])[0].amount == 40)
  }
}
