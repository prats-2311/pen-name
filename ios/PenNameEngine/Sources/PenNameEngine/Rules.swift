import Foundation

// Deterministic local detector. Runs on every bill, with or without the on-device model,
// so a model miss alone can never leak a detail. Same patterns as src/engine/rules.ts.
private let labels: [(PiiType, String)] = [
  (.personName, #"Patient(?: Name)?|Name|Guarantor|Responsible Party|Subscriber|Customer|Member(?![ \t]*(?:[Il1]D|#|No\b|Number))|Account Holder|Policy ?holder|Tenant|Landlord|Lessee|Lessor|Candidate|Applicant|Employee|Borrower|Co-Borrower|Beneficiary|Taxpayer|Client|Recipient|Attn"#),
  (.dateOfBirth, #"DOB|D\.O\.B\.?|Date [o0]f Birth|Birth ?[Dd]ate"#),
  (.ssn, #"SSN|Social Security(?: No\.?| Number)?"#),
  (.insuranceId, #"Insurance [Il1]D|Member (?:[Il1]D|No\.?|Number)|Member ?#|Policy (?:[Il1]D|No\.?|#)|Subscriber [Il1]D|Group (?:[Il1]D|No\.?|#)|Cardholder [Il1]D|Card(?:holder)? (?:No\.?|#)"#),
  (.address, #"Address|Home Address|Mailing Address"#),
  (.accountNumber, #"Account(?: No\.?| Number| ?#)?|Acct\.?(?: ?#)?|MRN|Medical Record(?: No\.?| Number| ?#)?|Patient ID|Claim (?:No\.?|Number|ID|#)|Claim ?#|Encounter(?: No\.?| Number| ID| ?#)?|Visit (?:No\.?|Number|ID|#)|Invoice (?:No\.?|Number|#)|Reference (?:No\.?|Number|#)|Driver'?s Licen[cs]e(?: No\.?| Number| ?#)?|Licen[cs]e (?:No\.?|Number|#)|Rx ?#|Rx (?:No\.?|Number)|Prescription (?:No\.?|Number|#)|Accession(?: No\.?| Number| ?#)?|Specimen (?:[Il1]D|No\.?|#)"#),
  (.phone, #"Phone|Tel\.?|Mobile|Cell|Fax"#),
  (.email, #"E-?mail"#),
]
private let otherLabels = #"Claim Date|Billing Date|Statement Date|Service Date|Date of Service|Due Date|Admit Date|Discharge Date|Provider|Physician|Total|Amount Due|Balance"#
private let stop = "(?:" + labels.map(\.1).joined(separator: "|") + "|" + otherLabels + ")"
// A colon, a hash, or a dotted leader ("Patient Name ....... Jane Roe") separates a label from its value.
private let value = #"[ \t]*(?:[:#]|\.{3,})[ \t]*(\S(?:[^\n\t]*?\S)?)(?=[ \t]+"# + stop + #"[ \t]*[:#]|[ ]{2,}|\t|[ \t]*$)"#

// Without a colon ("Patient Acct PT304111", "Group # GRP-1"), take only the next word, and only if it has a digit.
private let bareValue = #"[ \t]+([A-Za-z-]*\d[\w./-]*)(?=[\s,.;]|$)"#
// A priced line ("CPT 99285 ... $2,450.00") is a charge; the rules never look there.
// Only a line that starts with a billing code counts: a one-line transcript of a whole page also ends in a price.
private let chargeLine = Pattern(#"^\s*(?:(?:CPT|HCPCS|NDC|RX|REV|HC|CDT):?\s*[A-Z]?[\d-]{4,}|D\d{4})\b[^\n]*\$[\d,]+\.\d{2}\s*$"#, [.caseInsensitive])
// A one-line transcript has no line ends to stop a labelled value: stop before a billing code or a price, and a
// birth date is only the date itself.
private let beforeCharge = Pattern(#"\s(?:CPT|HCPCS|NDC|RX|REV)\s|\s?\$\s?\d"#)
private let dateToken = Pattern(#"[\dlIoO]{1,2}/[\dlIoO]{1,2}/[\dlIoO]{4}"#)
// "Dear Priya Natarajan," or "Dear Mr. Bell,": the person a letter is written to. A greeting to an office or a
// role ("Dear Billing Department", "Dear Sir or Madam") is not a person.
private let dearName = Pattern(#"^[ \t]*Dear (?:(?:Mr|Mrs|Ms|Mx|Dr)\.? )?((?!(?:Sir|Madam|Billing|Claims|Hiring|Valued|Customer|Patient|Member|Team|Colleague|Friend)\b)[A-Z][A-Za-z'.-]+(?: (?!(?:Department|Office|Team|Committee|Manager|or)\b)[A-Z][A-Za-z'.-]+){0,3}),"#, [.anchorsMatchLines])

private let headedName = Pattern(#"^[ \t]*(?:BILL TO|PATIENT|GUARANTOR|RESPONSIBLE PARTY)[ \t]*:?[ \t]*\n[ \t]*([A-Z][A-Za-z'.-]+(?: [A-Z][A-Za-z'.-]+){1,3})[ \t]*$"#, [.anchorsMatchLines])

private func trimValue(_ type: PiiType, _ raw: String) -> String {
  var v = raw
  if let r = beforeCharge.re.firstMatch(in: raw, range: NSRange(location: 0, length: (raw as NSString).length)) {
    v = (raw as NSString).substring(to: r.range.location)
  }
  v = v.trimmingCharacters(in: .whitespaces)
  if type == .dateOfBirth, let d = dateToken.firstMatch(v)?[0] ?? nil { return d }
  return v
}

private let labelPatterns: [(PiiType, Pattern)] = labels.map { type, label in
  (type, Pattern(#"(?:^|[ \t]+|\|[ \t]*)(?:"# + label + ")(?:" + value + "|" + bareValue + ")", [.caseInsensitive, .anchorsMatchLines]))
}
private let freePatterns: [(PiiType, Pattern)] = [
  (.ssn, Pattern(#"\b\d{3}-\d{2}-\d{4}\b"#)),
  (.email, Pattern(#"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b"#)),
  (.phone, Pattern(#"(?:\(\d{3}\)\s?|\b\d{3}[-. ])\d{3}[-. ]\d{4}\b"#)),
  (.address, Pattern(#"(?:\b\d{1,6}(?:[ \n][A-Z][a-z]+\.?){1,4}[ \n](?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Way|Place|Pl|Parkway|Pkwy|Hill|Row|Terrace|Ter|Circle|Cir|Highway|Hwy|Square|Sq|Trail|Trl)\b|\b\d{1,6}(?:[ \n][A-Z]{2,}\.?){1,4}[ \n](?:STREET|ST|AVENUE|AVE|ROAD|RD|LANE|LN|DRIVE|DR|BOULEVARD|BLVD|COURT|WAY|PLACE|PL|PARKWAY|PKWY|HILL|ROW|TERRACE|TER|CIRCLE|CIR|HIGHWAY|HWY|SQUARE|SQ|TRAIL|TRL)\b)\.?(?:,? (?:Apt|Unit|Suite|Ste|#)\.? ?\w+)?"#)),
  // City, ST 12345 (a photo reader may break the line after the comma or before the ZIP)
  (.address, Pattern(#"\b[A-Z][a-zA-Z.]+(?: [A-Z][a-zA-Z.]+){0,3},[ \t]*\n?[ \t]*[A-Z]{2}[ \t]*\n?[ \t]*\d{5}(?:-\d{4})?\b"#)),
]

public func findByRules(_ text: String) -> [Detection] {
  var found: [Detection] = []
  let notCharges = text.components(separatedBy: "\n").filter { chargeLine.firstMatch($0) == nil }.joined(separator: "\n")
  for (type, p) in labelPatterns {
    for m in p.matches(notCharges) {
      if let raw = m[1] ?? m[2] { let v = trimValue(type, raw); if !v.isEmpty { found.append(Detection(type: type, value: v, source: .rules)) } }
    }
  }
  for m in headedName.matches(text) { if let v = m[1] { found.append(Detection(type: .personName, value: v, source: .rules)) } }
  for m in dearName.matches(text) { if let v = m[1] { found.append(Detection(type: .personName, value: v, source: .rules)) } }
  for (type, p) in freePatterns {
    for m in p.matches(text) { if let v = m[0] { found.append(Detection(type: type, value: v, source: .rules)) } }
  }
  return found
}
