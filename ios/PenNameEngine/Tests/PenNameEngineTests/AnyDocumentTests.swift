import Testing
@testable import PenNameEngine

// Same documents as src/engine/anyDocument.test.ts: the safe copy is for any document, not only medical bills.
private let docs: [(name: String, text: String, secrets: [String], kept: [String])] = [
  ("lease", "RESIDENTIAL LEASE AGREEMENT\nTenant: Daniel Okafor   Phone: (312) 555-0148\nLandlord: Harbor Lane Properties LLC\nEmail: d.okafor@example.com\nPremises: 88 Lakeview Drive, Apt 4B, Chicago, IL 60614\nMonthly rent: $2,150.00   Security deposit: $2,150.00",
   ["Daniel", "Okafor", "555-0148", "d.okafor", "88 Lakeview", "60614"], ["Monthly rent: $2,150.00"]),
  ("bank letter", "FIRST HARBOR BANK\nAccount holder: Elena Rossi\nAccount #: FHB-55120938\nAddress: 2210 Pine Street, Seattle, WA 98101\nSSN: 912-44-7781\nOverdraft fee charged on 10/14/2026: $35.00",
   ["Elena", "Rossi", "FHB-55120938", "2210 Pine", "98101", "912-44-7781"], ["Overdraft fee", "$35.00"]),
  ("job offer", "OFFER OF EMPLOYMENT\nDear Priya Natarajan,\nCandidate: Priya Natarajan   Date of birth: 02/11/1994\nHome address: 19 Elm Court, Austin, TX 78704\nBase salary: $128,000 per year. Start date: 01/05/2027.",
   ["Priya", "Natarajan", "02/11/1994", "19 Elm", "78704"], ["Base salary: $128,000 per year"]),
  ("insurance policy", "HOMEOWNERS POLICY DECLARATIONS\nPolicyholder: Marcus Bell\nDear Mr. Bell,\nInsured property: 14 Birch Road, Denver, CO 80203\nAnnual premium: $1,480.00",
   ["Marcus", "Bell", "14 Birch", "80203"], ["Annual premium: $1,480.00"]),
]

@Suite("the safe copy works on any document") struct AnyDocumentTests {
  @Test(arguments: docs.indices) func coversThePersonAndKeepsWhatTheAINeeds(_ i: Int) async {
    let d = docs[i]
    let b = await prepareShare([SourceDoc(id: d.name, name: d.name, text: d.text)], RulesOnly())
    let safe = b.docs[0].safeText
    for s in d.secrets { #expect(!safe.contains(s), "\(d.name) leaked \(s)") }
    for k in d.kept { #expect(safe.contains(k)) }
  }

  @Test func aGreetingToAnOfficeOrAnEmployeeIDIsNotAPerson() {
    let names = findByRules("Dear Billing Department,\nDear Sir or Madam,\nEmployee ID: 55213\nLandlord: Harbor Lane Properties LLC").filter { $0.type == .personName }.map(\.value)
    #expect(!names.contains("Billing Department"))
    #expect(!names.joined(separator: " ").contains("Sir"))
    #expect(!names.joined(separator: " ").contains("55213"))
  }
}
