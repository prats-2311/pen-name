import Foundation

// "Translate, don't just hide" (same as src/engine/context.ts): keep the non-identifying part the review can use,
// worked out on the device. Only what the person switches on is sent, in one visible line.
public enum Age: Equatable, Sendable, CustomStringConvertible {
  case years(Int), ninetyOrOlder
  public var description: String { switch self { case .years(let n): "\(n)"; case .ninetyOrOlder: "90 or older" } }
  public var numeric: Int { switch self { case .years(let n): n; case .ninetyOrOlder: 90 } }
}

public enum Sex: String, CaseIterable, Sendable { case female, male, intersex, another }

public struct PatientContext: Equatable, Sendable {
  public var age: Age?
  public var state: String?
  public var sex: Sex?
  public init(age: Age? = nil, state: String? = nil, sex: Sex? = nil) { self.age = age; self.state = state; self.sex = sex }
}

public struct ContextChoices: Equatable, Sendable {
  public var age = false, state = false, sex = false
  public init(age: Bool = false, state: Bool = false, sex: Bool = false) { self.age = age; self.state = state; self.sex = sex }
}

private let states = Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split(separator: " ").map(String.init))
private let datePattern = Pattern(#"\b(\d{1,2})/(\d{1,2})/(\d{4})\b"#)
private let refPattern = Pattern(#"(?:Service Date|Date of Service|Billing Date|Statement Date|Admit Date)\s*[:#]?\s*(\d{1,2}/\d{1,2}/\d{4})"#, [.caseInsensitive])
private let statePattern = Pattern(#",\s*([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?\s*$"#)

private func parseDate(_ raw: String) -> DateComponents? {
  // Scanned pages read 1 as l or I and 0 as O; fix those inside date-shaped text only.
  let s = raw.replacingOccurrences(of: #"(?<=[\dlIoO/])[lI]|[lI](?=[\dlIoO/])"#, with: "1", options: .regularExpression)
    .replacingOccurrences(of: #"(?<=[\d/])[oO]|[oO](?=[\d/])"#, with: "0", options: .regularExpression)
  guard let m = datePattern.firstMatch(s), let mo = Int(m[1] ?? ""), let d = Int(m[2] ?? ""), let y = Int(m[3] ?? ""),
        (1...12).contains(mo), (1...31).contains(d) else { return nil }
  return DateComponents(year: y, month: mo, day: d)
}

func ageAt(_ dob: DateComponents, _ on: DateComponents) -> Int {
  var age = on.year! - dob.year!
  if (on.month!, on.day!) < (dob.month!, dob.day!) { age -= 1 }
  return age
}

public func deriveContext(_ rawText: String, _ detections: [Detection], today: Date = Date()) -> PatientContext {
  var ctx = PatientContext()
  let todayC = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: today)
  let ref = refPattern.firstMatch(rawText).flatMap { $0[1] }.flatMap(parseDate) ?? todayC
  if let v = detections.first(where: { $0.type == .dateOfBirth })?.value, let dob = parseDate(v) {
    let age = ageAt(dob, ref)
    if age >= 0 && age < 130 { ctx.age = age >= 90 ? .ninetyOrOlder : .years(age) }
  }
  for d in detections where d.type == .address {
    if let st = statePattern.firstMatch(d.value)?[1], states.contains(st) { ctx.state = st; break }
  }
  return ctx
}

public func contextLine(_ ctx: PatientContext, _ on: ContextChoices) -> String {
  var parts: [String] = []
  if on.age, let a = ctx.age { parts.append("age \(a)") }
  if on.state, let s = ctx.state { parts.append("state \(s)") }
  if on.sex, let s = ctx.sex { parts.append("sex \(s.rawValue)") }
  return parts.isEmpty ? "" : "Shared with the patient's OK: " + parts.joined(separator: "; ")
}

public func outgoingText(_ safeText: String, _ line: String) -> String { line.isEmpty ? safeText : "\(line)\n\n\(safeText)" }
