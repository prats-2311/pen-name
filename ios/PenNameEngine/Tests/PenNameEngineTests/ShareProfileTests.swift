import Testing
import Foundation
@testable import PenNameEngine

// Same cases as src/engine/share.test.ts and profile.test.ts.
let erBill = """
MEMORIAL REGIONAL HEALTH SYSTEM
Patient: Sarah Jenkins   DOB: 04/12/1989
Insurance ID: BCBS-A89210492   Account #: MRH-901842-A
Address: 1428 Elm Street, Springfield, IL 62704
Billing Date: 11/04/2026

CPT 99285  Emergency Dept Visit, Level 5          $2,450.00
TOTAL BALANCE DUE                                 $2,450.00
"""
let eob = """
BLUE CROSS EXPLANATION OF BENEFITS
Member ID: BCBS-A89210492
Dear Sarah Jenkins, your claim for 11/04/2026 was processed.
Amount you owe: $2,450.00
"""
let profileBill = """
MEMORIAL REGIONAL HEALTH SYSTEM
Patient: Sarah Jenkins   DOB: 04/12/1989
Insurance ID: BCBS-A89210492   Account #: MRH-901842-A
Employer: Acme Corp   Emergency contact: Emma Jenkins
Attending Physician: Dr. Alan Okafor, MD
Date of Service: 11/02/2026   Billing Date: 11/04/2026

CPT 99285  Emergency Dept Visit, Level 5          $2,450.00
TOTAL BALANCE DUE                                 $2,450.00
"""

struct RulesOnly: ScanDeps {
  func onDeviceAvailable() async -> Bool { false }
  func onDeviceFindPii(_ text: String) async throws -> [Detection] { [] }
  func cloudAudit(_ safeText: String) async throws -> AuditResult { fatalError("not used") }
}
struct FakeModel: ScanDeps {
  var fail = false
  func onDeviceAvailable() async -> Bool { true }
  func onDeviceFindPii(_ text: String) async throws -> [Detection] {
    if fail { throw NSError(domain: "busy", code: 1) }
    return text.contains("Dr. Okafor") ? [Detection(type: .personName, value: "Dr. Okafor", source: .model)] : []
  }
  func cloudAudit(_ safeText: String) async throws -> AuditResult { fatalError("not used") }
}

@Suite struct ShareTests {
  @Test func oneTokenMapAcrossDocuments() {
    let r = tokenizeAll([("Patient: Ann Lee", [Detection(type: .personName, value: "Ann Lee", source: .rules)]),
                         ("Bob Ray and Ann Lee", [Detection(type: .personName, value: "Bob Ray", source: .model)])])
    #expect(r.safeTexts == ["Patient: [PERSON_NAME_1]", "[PERSON_NAME_2] and [PERSON_NAME_1]"])
    #expect(r.tokenMap == ["[PERSON_NAME_1]": "Ann Lee", "[PERSON_NAME_2]": "Bob Ray"])
  }
  @Test func coversInEveryDocument() async {
    let b = await prepareShare([SourceDoc(id: "a", name: "bill.txt", text: erBill), SourceDoc(id: "b", name: "eob.txt", text: eob)], RulesOnly())
    #expect(b.docs[1].safeText.contains("Dear [PERSON_NAME_1]"))
    #expect(b.docs[1].safeText.contains("Member ID: [INSURANCE_ID_1]"))
    #expect(!b.docs[1].safeText.contains("Sarah"))
    #expect(b.localEngine == .rules)
  }
  @Test func usesModelAndRecordsFailure() async {
    let b = await prepareShare([SourceDoc(id: "a", name: "n", text: "Seen by Dr. Okafor")], FakeModel())
    #expect(b.docs[0].safeText == "Seen by [PERSON_NAME_1]")
    #expect(b.localEngine == .rulesAndModel)
    let c = await prepareShare([SourceDoc(id: "a", name: "n", text: erBill)], FakeModel(fail: true))
    #expect(c.localEngine == .rules)
    #expect(c.localError != nil)
  }
  @Test func contextFromWhicheverDocument() async {
    let b = await prepareShare([SourceDoc(id: "b", name: "eob", text: eob), SourceDoc(id: "a", name: "bill", text: erBill)], RulesOnly())
    #expect(b.context.age == .years(37))
    #expect(b.context.state == "IL")
  }
  @Test func shareTextNoteNoNamesNoLeaks() async throws {
    let b = await prepareShare([SourceDoc(id: "a", name: "Sarah_Jenkins_bill.pdf", text: erBill), SourceDoc(id: "b", name: "eob.txt", text: eob)], RulesOnly())
    let out = try shareText(b)
    #expect(out.lowercased().contains("keep every token exactly as written"))
    #expect(out.contains("Document 1 of 2") && out.contains("Document 2 of 2"))
    #expect(!out.contains("Sarah") && !out.contains("eob.txt"))
    for v in b.tokenMap.values { #expect(!out.contains(v)) }
    #expect(!(try shareText(b)).contains("Shared with the patient"))
    #expect(try shareText(setShareContext(b, ContextChoices(age: true))).contains("Shared with the patient's OK: age 37"))
    var tampered = b
    tampered.docs[0].safeText += "\nSarah Jenkins"
    #expect(throws: LeakError.self) { try shareText(tampered) }
  }
  @Test func coverKeepsTokenNumbers() async {
    let b = await prepareShare([SourceDoc(id: "a", name: "a", text: erBill), SourceDoc(id: "b", name: "b", text: eob)], RulesOnly())
    let c = coverInShare(b, "MEMORIAL REGIONAL HEALTH SYSTEM")
    #expect(!c.docs[0].safeText.contains("MEMORIAL REGIONAL"))
    for (t, v) in b.tokenMap { #expect(c.tokenMap[t] == v) }
    #expect(coverInShare(c, "not on any page").tokenMap == c.tokenMap)
  }
  @Test func restoreReplyTolerant() {
    let map = ["[PERSON_NAME_1]": "Sarah Jenkins", "[INSURANCE_ID_1]": "BCBS-A89210492", "[OTHER_1]": "Memorial"]
    let r = restoreReply("Dear [PERSON_NAME_1], about member [INSURANCE_ID_1]:", map)
    #expect(r.text == "Dear Sarah Jenkins, about member BCBS-A89210492:")
    #expect(r.restored == 2 && r.unknown.isEmpty)
    #expect(restoreReply("Hi [person_name_1]", map).text == "Hi Sarah Jenkins")
    #expect(restoreReply("Hi [PERSON NAME 1]", map).text == "Hi Sarah Jenkins")
    #expect(restoreReply(#"Hi \[PERSON\_NAME\_1\]"#, map).text == "Hi Sarah Jenkins")
    #expect(restoreReply("Hi **PERSON_NAME_1**", map).text == "Hi **Sarah Jenkins**")
    let u = restoreReply("The other 1 is fine. Ask [PERSON_NAME_2].", map)
    #expect(u.text == "The other 1 is fine. Ask [PERSON_NAME_2].")
    #expect(u.restored == 0 && u.unknown == ["[PERSON_NAME_2]"])
  }
}

@Suite struct ProfileTests {
  @Test func rememberForget() {
    var p = remember(PrivacyProfile(), "  Acme   Corp ", .always)
    p = remember(p, "acme corp", .always)
    #expect(p.alwaysCover == ["Acme Corp"])
    p = remember(p, "ACME CORP", .never)
    #expect(p.alwaysCover.isEmpty && p.neverCover == ["ACME CORP"])
    #expect(forget(p, "acme corp").neverCover.isEmpty)
    #expect(remember(p, " x ", .always) == p)
    #expect(setCategory(PrivacyProfile(), .providerName, true).categories == [.providerName])
  }
  @Test func categories() {
    #expect(findCategory(profileBill, .providerName).map(\.value) == ["Dr. Alan Okafor, MD"])
    #expect(findCategory(profileBill, .serviceDate).map(\.value) == ["11/02/2026"])
    #expect(findCategory("Seen by Dr. Patel today", .providerName).map(\.value) == ["Dr. Patel"])
  }
  @Test func applyWholeWordsAnyCase() {
    let p = remember(remember(PrivacyProfile(), "acme corp", .always), "Emma", .always)
    let out = applyProfile(profileBill + "\nACME CORP plan; Emmanuel", [], p)
    #expect(out.filter { $0.source == .profile }.map(\.value).sorted() == ["ACME CORP", "Acme Corp", "Emma"])
    #expect(applyProfile("Contact: Emmanuel Diaz", [], remember(PrivacyProfile(), "Emma", .always)).isEmpty)
    #expect(applyProfile(profileBill, [], setCategory(PrivacyProfile(), .serviceDate, true)) == [Detection(type: .serviceDate, value: "11/02/2026", source: .profile)])
  }
  @Test func neverCoverRespectsProtected() {
    let p = remember(remember(PrivacyProfile(), "memorial regional health system", .never), "BCBS-A89210492", .never)
    let out = applyProfile(profileBill, [Detection(type: .other, value: "MEMORIAL REGIONAL HEALTH SYSTEM", source: .rules),
                                         Detection(type: .insuranceId, value: "BCBS-A89210492", source: .rules)], p)
    #expect(out.map(\.value) == ["BCBS-A89210492"])
    let d = Detection(type: .personName, value: "Sarah Jenkins", source: .rules)
    #expect(applyProfile(profileBill, [d], remember(PrivacyProfile(), "Sarah Jenkins", .always)) == [d])
  }
  @Test func pipelineUsesProfile() async {
    let profile = setCategory(remember(PrivacyProfile(), "Acme Corp", .always), .providerName, true)
    let p = await prepare(profileBill, RulesOnly(), profile: profile)
    #expect(!p.safeText.contains("Acme Corp") && p.safeText.contains("[PROVIDER_NAME_1]"))
    let q = uncover(p, "Acme Corp")
    #expect(q.safeText.contains("Acme Corp") && q.safeText.contains("[PROVIDER_NAME_1]"))
    #expect(uncover(p, "BCBS-A89210492").safeText == p.safeText)
    #expect(await prepare(profileBill, RulesOnly()).safeText.contains("Acme Corp"))
    let b = await prepareShare([SourceDoc(id: "a", name: "a", text: profileBill), SourceDoc(id: "b", name: "b", text: "Acme Corp HR letter")], RulesOnly(), profile: profile)
    #expect(b.docs[1].safeText == "[OTHER_1] HR letter")
    #expect(restoreReply("Ask [provider_name_1] or PROVIDER_NAME_1", b.tokenMap).text == "Ask Dr. Alan Okafor, MD or Dr. Alan Okafor, MD")
    let c = uncoverInShare(b, "Acme Corp")
    #expect(try! shareText(c).contains("Acme Corp HR letter"))
    #expect(c.tokenMap["[PROVIDER_NAME_1]"] == "Dr. Alan Okafor, MD")
    #expect(uncoverInShare(b, "04/12/1989").docs[0].safeText == b.docs[0].safeText)
  }
  @Test func modelCannotEmitProfileTypes() {
    #expect(PiiType(modelLabel: "PROVIDER_NAME") == nil)
    #expect(PiiType(modelLabel: "service date") == nil)
  }
  @Test func storageRoundTripAndJunk() throws {
    let p = setCategory(remember(PrivacyProfile(), "Acme Corp", .always), .serviceDate, true)
    #expect(parseProfile(try encodeProfile(p)) == p)
    #expect(parseProfile(nil) == PrivacyProfile())
    #expect(parseProfile(Data("{nope".utf8)) == PrivacyProfile())
    let junk = #"{"alwaysCover":[1,"Acme Corp"],"neverCover":"x","categories":{"BAD":true,"SERVICE_DATE":true}}"#
    #expect(parseProfile(Data(junk.utf8)) == PrivacyProfile(alwaysCover: ["Acme Corp"], neverCover: [], categories: [.serviceDate]))
  }
}

@Suite struct OverlapTests {
  @Test func fullAddressOnceNotItsParts() {
    let text = "Address: 742 Oak Street, Austin, TX 78701\nPhone: (512) 555-0194"
    let out = mergeDetections(text, rules: [Detection(type: .address, value: "742 Oak Street, Austin, TX 78701", source: .rules),
                                            Detection(type: .address, value: "742 Oak Street", source: .rules),
                                            Detection(type: .address, value: "Austin, TX 78701", source: .rules)],
                              model: [Detection(type: .phone, value: "(512) 555-0194", source: .model)])
    #expect(out.map(\.value) == ["742 Oak Street, Austin, TX 78701", "(512) 555-0194"])
  }
  @Test func keepsPartSeenOnItsOwn() {
    let text = "Patient: Maria Alvarez\nGuarantor: Maria Alvarez Ruiz"
    let out = mergeDetections(text, rules: [Detection(type: .personName, value: "Maria Alvarez", source: .rules),
                                            Detection(type: .personName, value: "Maria Alvarez Ruiz", source: .rules)], model: [])
    #expect(Set(out.map(\.value)) == ["Maria Alvarez", "Maria Alvarez Ruiz"])
  }
}

// Same cases as the web "dates the on-device model mistakes for a birth date".
@Suite struct OtherDateTests {
  @Test func dropsBillingDateCalledBirthDate() {
    let text = "Patient: Maria Alvarez   DOB: 06/14/1982\nAccount #: MRH-882019   Billing Date: 11/04/2026\nClaim Date: 11/04/2026"
    let out = mergeDetections(text, rules: [Detection(type: .dateOfBirth, value: "06/14/1982", source: .rules)],
                              model: [Detection(type: .dateOfBirth, value: "06/14/1982", source: .model),
                                      Detection(type: .dateOfBirth, value: "11/04/2026", source: .model)])
    #expect(out.map(\.value) == ["06/14/1982"])
  }
  @Test func keepsUnlabelledDate() {
    let t = "Born 03/02/1990\nStatement Date: 03/02/1990"
    #expect(mergeDetections(t, rules: [], model: [Detection(type: .dateOfBirth, value: "03/02/1990", source: .model)]).count == 1)
  }
}

// Same cases as src/engine/identifiers.test.ts.
struct MoreIdentifierTests {
  let bill = """
  Claim #: CLM-2026-55810   Claim Date: 11/04/2026
  Encounter No: ENC-7781   Visit ID: V-99120
  Invoice Number: INV-30412
  Fax: (512) 555-0177
  Driver's License: TX-08812345
  CPT 99285  Emergency Dept Visit, Level 5          $2,450.00
  """
  @Test func coversClaimEncounterVisitInvoiceFaxAndLicence() {
    let found = findByRules(bill)
    let values = found.map(\.value)
    for v in ["CLM-2026-55810", "ENC-7781", "V-99120", "INV-30412", "TX-08812345"] { #expect(values.contains(v)) }
    #expect(found.first { $0.value == "(512) 555-0177" }?.type == .phone)
    #expect(!values.contains { $0.contains("11/04/2026") || $0.contains("99285") })
  }
}

// Same cases as src/engine/formats.test.ts.
struct FormatFixTests {
  @Test func labelsTheRulesMissed() {
    let text = """
    Rx#: RX5550123   Prescriber: Dr. Kim
    BIN 610014   Cardholder ID ZK4410982
    Subscriber ID ZK4410982   Group # GRP-77001
    Accession #: ACC-0991234   Specimen ID: SP44012
    Member lD: ZK44 109 82   Date 0f Birth: 0l/23/l975
    MEMBER: JUNE ALVAREZ
    Patient Acct PT998877   Member # MEM44556677
    """
    let values = findByRules(text).map(\.value)
    for v in ["RX5550123", "ZK4410982", "GRP-77001", "ACC-0991234", "SP44012", "ZK44 109 82", "0l/23/l975", "JUNE ALVAREZ", "PT998877", "MEM44556677"] {
      #expect(values.contains(v), "\(v)")
    }
    let sentence = findByRules("Please reference account PT312333 or call us from 503-555-0133.").map(\.value)
    #expect(sentence.contains("PT312333") && !sentence.contains { $0.contains("or call") })
  }
  @Test func chargeLinesStayVisible() {
    let bill = "D0120 Periodic Oral Evaluation $65.00\nNDC 00093-7146-56 Atorvastatin 20mg Tab #30 $45.00\nCPT 99442 Telehealth Encounter 20 min $90.00\nPatient: June Alvarez"
    #expect(findByRules(bill).map(\.value) == ["June Alvarez"])
    let model = [Detection(type: .accountNumber, value: "D0120", source: .model), Detection(type: .accountNumber, value: "00093-7146-56", source: .model),
                 Detection(type: .personName, value: "June Alvarez", source: .model)]
    #expect(mergeDetections(bill, rules: [], model: model).map(\.value) == ["June Alvarez"])
  }
  @Test func dentalAndPharmacyChecks() {
    let dental = checkBill("D0120 Periodic Oral Evaluation $65.00\nD1110 Prophylaxis, Adult $110.00\nD0120 Periodic Oral Evaluation $65.00\n\nTOTAL DUE $240.00")
    #expect(dental.contains { $0.issue.hasPrefix("Same code") } && !dental.contains { $0.issue.hasPrefix("Total") })
    let ok = "NDC 00093-7146-56 Atorvastatin 20mg Tab #30 $45.00\nDispensing Fee $12.00\n\nTOTAL DUE $57.00"
    #expect(!checkBill(ok).contains { $0.issue.hasPrefix("Total") })
    #expect(checkBill(ok.replacingOccurrences(of: "$57.00", with: "$132.00")).contains { $0.issue.hasPrefix("Total") })
    #expect(!checkBill("CPT 99214 Office Visit, Established Billed $210.00\n\nYOU MAY OWE $40.00").contains { $0.issue.hasPrefix("Total") })
  }
  @Test func scannedDateAge() {
    let c = deriveContext("Service Date: 11/02/2026", [Detection(type: .dateOfBirth, value: "0l/23/l975", source: .rules)])
    #expect(c.age == .years(51))
  }
}

// Same cases as src/engine/photoWrap.test.ts.
struct PhotoWrapTests {
  @Test func wrappedCityStateZip() {
    #expect(findByRules("Mailing  58 Larch Road, Salem,\nOR 97301\nAccount  PT1").contains { $0.value.contains("Salem") && $0.value.contains("97301") })
    #expect(findByRules("who lives at 9 Ridge Way, Flagstaff, AZ\n86001.").contains { $0.value.contains("Flagstaff") && $0.value.contains("86001") })
    #expect(!findByRules("Salem, OR 97301\nCPT 99283 Emergency Dept Visit $890.00").contains { $0.value.contains("CPT") })
  }
}

// Same cases as the web: a women-only screening is skipped only when the person shared a different sex.
struct SharedSexScreeningTests {
  @Test func boneDensity() {
    let bill = "CPT 77080  Bone Density Scan (DXA), Axial $300.00"
    #expect(checkPreventive(bill, age: 70).count == 1)
    #expect(checkPreventive(bill, age: 70, sex: .male).isEmpty)
    #expect(checkPreventive(bill, age: 70, sex: .female).count == 1)
  }
}

// Same cases as the web: streets and model detections wrapped across lines.
struct WrappedStreetTests {
  let text = "This statement is for Ana Ruiz, who lives at 44 Mesa\nBoulevard, Santa Fe, NM 87501."
  @Test func streetRule() { #expect(findByRules(text).map(\.value).contains("44 Mesa\nBoulevard")) }
  @Test func modelDetectionOnOneLine() {
    #expect(mergeDetections(text, rules: [], model: [Detection(type: .address, value: "44 Mesa Boulevard", source: .model)]).map(\.value).contains("44 Mesa\nBoulevard"))
    #expect(mergeDetections(text, rules: [], model: [Detection(type: .address, value: "12 Invented Road", source: .model)]).isEmpty)
  }
}

// Same cases as the web: one-line transcripts and unlabelled names under a heading (found by the Gemma 4 runs).
struct OneLineAndHeadedNameTests {
  let oneLine = "MEMBER: ANA RUIZ Member ID: ZX12 345 67 Date Of Birth: 03/03/1970 12 OAK STREET BOISE, ID 83702 Claim Number 2026999 CPT 99214 Office Visit, Established Billed $210.00 CPT 85025 Complete Blood Count Billed $48.00 YOU MAY OWE $50.00"
  @Test func birthDateIsOnlyTheDate() { #expect(findByRules(oneLine).filter { $0.type == .dateOfBirth }.map(\.value) == ["03/03/1970"]) }
  @Test func noValueRunsIntoACharge() { #expect(!findByRules(oneLine).contains { $0.value.contains("CPT") || $0.value.contains("$") }) }
  @Test func nameUnderBillTo() {
    #expect(findByRules("RIVERBEND HEALTH\nBILL TO\nJune Okafor\n9 Elm Lane\nReno, NV 89501").map(\.value).contains("June Okafor"))
    #expect(findByRules("BILL TO\n9 Elm Lane\nReno, NV 89501").filter { $0.type == .personName }.isEmpty)
  }
}

// Same cases as the web: all-caps street lines, and the apartment ending still attached to Title Case streets.
struct AllCapsStreetTests {
  @Test func allCaps() { #expect(findByRules("MEMBER: ANA RUIZ\n742 BIRCH HOLLOW ROAD\nBOISE, ID 83702").map(\.value).contains("742 BIRCH HOLLOW ROAD")) }
  @Test func notACTScan() { #expect(findByRules("CPT 74177 ABDOMEN PELVIS CT $3,200.00").filter { $0.type == .address }.isEmpty) }
  @Test func apartmentStillAttached() { #expect(findByRules("58 Larch Road Apt 4B\nSalem, OR 97301").map(\.value).contains("58 Larch Road Apt 4B")) }
}

// Same case as the web: a dotted leader separates a label from its value.
struct DottedLeaderTests {
  @Test func nameAfterDots() {
    let v = findByRules("Patient Name .......... June Okafor\nBirth Date .......... 02/02/1980").map { "\($0.type.rawValue):\($0.value)" }
    #expect(v.contains("PERSON_NAME:June Okafor") && v.contains("DATE_OF_BIRTH:02/02/1980"))
  }
}

// Same cases as src/engine/ageSource.test.ts: where the age came from (device only), and correcting it.
struct AgeSourceTests {
  let bill = "RIVERBEND IMAGING CENTER\nPatient: Grace Liu   DOB: 03/19/1972\nAddress: 15 Maple Row, Raleigh, NC 27601\nService Date: 11/02/2026\n\nCPT 77067  Screening Mammography, Bilateral       $250.00"
  @Test func ageFromIsShownButNeverSent() async {
    let p = await prepare(bill, RulesOnly())
    #expect(p.context.age == .years(54))
    #expect(p.context.ageFrom?.birthDate == "03/19/1972" && p.context.ageFrom?.onDate == "11/02/2026" && p.context.ageFrom?.onLabel == "Service Date")
    let sent = setContext(p, ContextChoices(age: true, state: true)).outgoing
    #expect(sent.contains("age 54") && !sent.contains("03/19/1972"))
  }
  @Test func correctingTheAge() async throws {
    let p = setContext(await prepare(bill, RulesOnly()), ContextChoices(age: true))
    let younger = try withAge(p, 35)
    #expect(younger.context.age == .years(35) && younger.context.ageCorrected)
    #expect(!younger.deviceFindings.contains { ($0.issue + $0.reason).localizedCaseInsensitiveContains("mammogram") })
    #expect(p.deviceFindings.contains { ($0.issue + $0.reason).localizedCaseInsensitiveContains("mammogram") })
    #expect(younger.outgoing.contains("age 35"))
    #expect(try withAge(p, 95).context.age == .ninetyOrOlder)
    #expect(throws: (any Error).self) { try withAge(p, -1) }
    #expect(throws: (any Error).self) { try withAge(p, 130) }
  }
}
