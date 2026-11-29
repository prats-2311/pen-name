import Foundation

// Deterministic local detector. Runs on every bill, with or without the on-device model,
// so a model miss alone can never leak a detail. Same patterns as src/engine/rules.ts.
private let labels: [(PiiType, String)] = [
  (.personName, #"Patient(?: Name)?|Name|Guarantor|Responsible Party|Subscriber"#),
  (.dateOfBirth, #"DOB|D\.O\.B\.?|Date of Birth|Birth ?Date"#),
  (.ssn, #"SSN|Social Security(?: No\.?| Number)?"#),
  (.insuranceId, #"Insurance ID|Member ID|Policy (?:ID|No\.?|#)|Subscriber ID|Group (?:ID|No\.?|#)"#),
  (.address, #"Address|Home Address|Mailing Address"#),
  (.accountNumber, #"Account(?: No\.?| Number| ?#)?|Acct\.?(?: ?#)?|MRN|Medical Record(?: No\.?| Number| ?#)?|Patient ID|Claim (?:No\.?|Number|ID|#)|Claim ?#|Encounter(?: No\.?| Number| ID| ?#)?|Visit (?:No\.?|Number|ID|#)|Invoice (?:No\.?|Number|#)|Reference (?:No\.?|Number|#)|Driver'?s Licen[cs]e(?: No\.?| Number| ?#)?|Licen[cs]e (?:No\.?|Number|#)"#),
  (.phone, #"Phone|Tel\.?|Mobile|Cell|Fax"#),
  (.email, #"E-?mail"#),
]
private let otherLabels = #"Claim Date|Billing Date|Statement Date|Service Date|Date of Service|Due Date|Admit Date|Discharge Date|Provider|Physician|Total|Amount Due|Balance"#
private let stop = "(?:" + labels.map(\.1).joined(separator: "|") + "|" + otherLabels + ")"
private let value = #"[ \t]*[:#][ \t]*(\S(?:[^\n\t]*?\S)?)(?=[ \t]+"# + stop + #"[ \t]*[:#]|[ ]{2,}|\t|[ \t]*$)"#

private let labelPatterns: [(PiiType, Pattern)] = labels.map { type, label in
  (type, Pattern(#"(?:^|[ \t]+|\|[ \t]*)(?:"# + label + ")" + value, [.caseInsensitive, .anchorsMatchLines]))
}
private let freePatterns: [(PiiType, Pattern)] = [
  (.ssn, Pattern(#"\b\d{3}-\d{2}-\d{4}\b"#)),
  (.email, Pattern(#"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b"#)),
  (.phone, Pattern(#"(?:\(\d{3}\)\s?|\b\d{3}[-. ])\d{3}[-. ]\d{4}\b"#)),
  (.address, Pattern(#"\b\d{1,6}(?: [A-Z][a-z]+\.?){1,4} (?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd|Court|Ct|Way|Place|Pl|Parkway|Pkwy|Hill|Row|Terrace|Ter|Circle|Cir|Highway|Hwy|Square|Sq|Trail|Trl)\b\.?(?:,? (?:Apt|Unit|Suite|Ste|#)\.? ?\w+)?"#)),
  (.address, Pattern(#"\b[A-Z][a-zA-Z.]+(?: [A-Z][a-zA-Z.]+){0,3}, [A-Z]{2} \d{5}(?:-\d{4})?\b"#)),
]

public func findByRules(_ text: String) -> [Detection] {
  var found: [Detection] = []
  for (type, p) in labelPatterns {
    for m in p.matches(text) { if let v = m[1] { found.append(Detection(type: type, value: v, source: .rules)) } }
  }
  for (type, p) in freePatterns {
    for m in p.matches(text) { if let v = m[0] { found.append(Detection(type: type, value: v, source: .rules)) } }
  }
  return found
}
