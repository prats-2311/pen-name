import Testing
import Foundation
@testable import VaultScanEngine

let mammoBill = """
RIVERBEND IMAGING CENTER
Patient: Grace Liu   DOB: 03/19/1972
Member ID: AET-5531902   Account #: RIC-44120
Address: 15 Maple Row, Raleigh, NC 27601
Service Date: 11/02/2026

CPT 77067  Screening Mammography, Bilateral       $250.00
TOTAL BALANCE DUE                                 $250.00
"""

@Suite struct ContextTests {
  @Test func ageAtServiceDateAndState() {
    let c = deriveContext(mammoBill, [Detection(type: .dateOfBirth, value: "03/19/1972", source: .rules),
                                      Detection(type: .address, value: "15 Maple Row, Raleigh, NC 27601", source: .rules)])
    #expect(c.age == .years(54))
    #expect(c.state == "NC")
  }
  @Test func ninetyPlusAndJunk() {
    let t = "DOB: 01/01/1920\nBilling Date: 11/04/2026\nAddress: 9 Elm St, Paris, ZZ 99999"
    let c = deriveContext(t, [Detection(type: .dateOfBirth, value: "01/01/1920", source: .rules), Detection(type: .address, value: "9 Elm St, Paris, ZZ 99999", source: .rules)])
    #expect(c.age == .ninetyOrOlder)
    #expect(c.state == nil)
    #expect(deriveContext("DOB: soon", [Detection(type: .dateOfBirth, value: "soon", source: .model)]).age == nil)
  }
  @Test func lineOnlyWhatIsOn() {
    var c = PatientContext(age: .years(54), state: "NC", sex: .female)
    #expect(contextLine(c, ContextChoices(age: true, state: false, sex: true)) == "Shared with the patient's OK: age 54; sex female")
    c.sex = nil
    #expect(contextLine(c, ContextChoices()) == "")
    #expect(outgoingText("BODY", "") == "BODY")
  }
  @Test func preventive() {
    let f = checkPreventive(mammoBill, age: 54)
    #expect(f.count == 1 && f[0].issue == "Possibly free preventive care" && f[0].amount == 250 && f[0].source == .device)
    #expect(f[0].reason.contains("40") && f[0].reason.contains("HealthCare.gov"))
    #expect(checkPreventive(mammoBill, age: 35).isEmpty)
    #expect(checkPreventive(mammoBill, age: nil).isEmpty)
    #expect(checkPreventive("HCPCS G0121 Screening Colonoscopy $1,200.00", age: 80).isEmpty)
    #expect(checkPreventive("HCPCS G0121 Screening Colonoscopy $1,200.00", age: 50).count == 1)
  }
  @Test func pipelineSendsOnlyChosenContext() async throws {
    let d = FakeDeps(modelAvailable: false)
    var p = await prepare(mammoBill, d)
    #expect(p.contextOn == ContextChoices())
    #expect(!p.deviceFindings.contains { $0.issue == "Possibly free preventive care" })
    p = setContext(p, ContextChoices(age: true, state: true))
    #expect(p.deviceFindings.contains { $0.issue == "Possibly free preventive care" })
    let r = try await send(p, d)
    let sent = d.sent.value ?? ""
    #expect(sent.hasPrefix("Shared with the patient's OK: age 54; state NC\n\n"))
    #expect(findLeaks(sent, ["03/19/1972", "15 Maple Row, Raleigh, NC 27601", "Grace Liu", "AET-5531902"]).isEmpty)
    #expect(r.sentChars == sent.count)
  }
}
