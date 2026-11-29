import Foundation

// The privacy profile, same as src/engine/profile.ts: what this person always wants covered (or never covered),
// remembered on this device only. New documents are covered by it automatically; the person can still uncover any
// item for one document.
public enum ProfileCategory: String, CaseIterable, Sendable, Codable {
  case providerName = "PROVIDER_NAME", serviceDate = "SERVICE_DATE"
  var type: PiiType { self == .providerName ? .providerName : .serviceDate }
}

public struct PrivacyProfile: Equatable, Sendable {
  public var alwaysCover: [String]
  public var neverCover: [String]
  public var categories: Set<ProfileCategory>
  /// Which "share instead" switches each bill starts with. The choice is stored, never the age or state itself.
  public var shareAge = false, shareState = false
  public var shareSex: Sex? = nil
  public init(alwaysCover: [String] = [], neverCover: [String] = [], categories: Set<ProfileCategory> = []) {
    self.alwaysCover = alwaysCover; self.neverCover = neverCover; self.categories = categories
  }
  public var isEmpty: Bool { alwaysCover.isEmpty && neverCover.isEmpty && categories.isEmpty && !shareAge && !shareState && shareSex == nil }
}

public enum ProfileList: Sendable { case always, never }

/// Never-cover and per-document uncover cannot reveal these: they identify the person or their accounts outright.
public let protectedTypes: Set<PiiType> = [.ssn, .dateOfBirth, .insuranceId, .accountNumber, .phone, .email]

private func norm(_ s: String) -> String {
  s.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
}
private func same(_ a: String, _ b: String) -> Bool { a.lowercased() == b.lowercased() }

public func remember(_ p: PrivacyProfile, _ phrase: String, _ list: ProfileList) -> PrivacyProfile {
  let v = norm(phrase)
  guard v.count >= 2 else { return p }
  let without = { (xs: [String]) in xs.filter { !same($0, v) } }
  let add = { (xs: [String]) in xs.contains { same($0, v) } ? xs : xs + [v] }
  var out = p
  switch list {
  case .always: out.alwaysCover = add(p.alwaysCover); out.neverCover = without(p.neverCover)
  case .never: out.neverCover = add(without(p.neverCover)); out.alwaysCover = without(p.alwaysCover)
  }
  return out
}

public func forget(_ p: PrivacyProfile, _ phrase: String) -> PrivacyProfile {
  let v = norm(phrase)
  var out = p
  out.alwaysCover.removeAll { same($0, v) }
  out.neverCover.removeAll { same($0, v) }
  return out
}

public func setCategory(_ p: PrivacyProfile, _ cat: ProfileCategory, _ on: Bool) -> PrivacyProfile {
  var out = p
  if on { out.categories.insert(cat) } else { out.categories.remove(cat) }
  return out
}

private let name = #"(?:Dr\.?\s+)?[A-Z][A-Za-z'-]+(?:\s[A-Z]\.)?(?:\s[A-Z][A-Za-z'-]+){0,2}(?:,\s?(?:MD|DO|NP|PA-C|RN|DPM|DDS))?"#
private let categoryPatterns: [ProfileCategory: [Pattern]] = [
  .providerName: [
    Pattern(#"(?:Attending|Rendering|Referring|Ordering)?\s?(?:Physician|Provider|Doctor|Surgeon)\s*:\s*("# + name + ")"),
    Pattern(#"\b(Dr\.?\s+[A-Z][A-Za-z'-]+(?:\s[A-Z][A-Za-z'-]+)?(?:,\s?(?:MD|DO))?)"#),
  ],
  .serviceDate: [Pattern(#"(?:Date of Service|Service Date|DOS|Admit Date|Admission Date|Discharge Date)\s*[:#]?\s*(\d{1,2}/\d{1,2}/\d{4})"#, .caseInsensitive)],
]

public func findCategory(_ text: String, _ cat: ProfileCategory) -> [Detection] {
  var values: [String] = []
  for re in categoryPatterns[cat]! {
    for m in re.matches(text) { if let v = m[1]?.trimmingCharacters(in: .whitespaces), !values.contains(v) { values.append(v) } }
  }
  // Keep the longest form of overlapping matches ("Dr. Alan Okafor, MD", not also "Dr. Alan Okafor").
  return values.filter { v in !values.contains { $0 != v && $0.contains(v) } }.map { Detection(type: cat.type, value: $0, source: .profile) }
}

/// Runs after detection: drops never-cover items (except protected kinds), then adds remembered phrases and categories.
public func applyProfile(_ text: String, _ detections: [Detection], _ p: PrivacyProfile) -> [Detection] {
  let kept = detections.filter { d in protectedTypes.contains(d.type) || !p.neverCover.contains { same($0, d.value) } }
  var added: [Detection] = []
  let has = { (v: String) in (kept + added).contains { $0.value == v } }
  for phrase in p.alwaysCover {
    for m in Pattern(#"(?<![\w])"# + escapeRegex(phrase) + #"(?![\w])"#, .caseInsensitive).matches(text) {
      if let v = m[0], !has(v) { added.append(Detection(type: .other, value: v, source: .profile)) }
    }
  }
  for cat in ProfileCategory.allCases where p.categories.contains(cat) {
    for d in findCategory(text, cat) where !has(d.value) && !p.neverCover.contains(where: { same($0, d.value) }) { added.append(d) }
  }
  return kept + added
}

/// Same JSON shape as the web profile, so the two platforms describe a profile identically.
public func encodeProfile(_ p: PrivacyProfile) throws -> Data {
  let cats = Dictionary(uniqueKeysWithValues: p.categories.map { ($0.rawValue, true) })
  var obj: [String: Any] = ["version": 1, "alwaysCover": p.alwaysCover, "neverCover": p.neverCover, "categories": cats]
  var sharing: [String: Any] = [:]
  if p.shareAge { sharing["age"] = true }
  if p.shareState { sharing["state"] = true }
  if let sex = p.shareSex { sharing["sex"] = sex.rawValue }
  if !sharing.isEmpty { obj["sharing"] = sharing }
  return try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
}

/// Missing or damaged data gives an empty profile rather than an error.
public func parseProfile(_ data: Data?) -> PrivacyProfile {
  guard let data, let raw = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return PrivacyProfile() }
  let strings = { (x: Any?) in (x as? [Any])?.compactMap { $0 as? String } ?? [] }
  let cats = (raw["categories"] as? [String: Any]) ?? [:]
  var p = PrivacyProfile(alwaysCover: strings(raw["alwaysCover"]), neverCover: strings(raw["neverCover"]),
                         categories: Set(ProfileCategory.allCases.filter { (cats[$0.rawValue] as? Bool) == true }))
  let sharing = (raw["sharing"] as? [String: Any]) ?? [:]
  // JSONSerialization reads true as an NSNumber; compare to true explicitly so 1 or "yes" don't count.
  p.shareAge = (sharing["age"] as? NSNumber).map { CFGetTypeID($0) == CFBooleanGetTypeID() && $0.boolValue } ?? false
  p.shareState = (sharing["state"] as? NSNumber).map { CFGetTypeID($0) == CFBooleanGetTypeID() && $0.boolValue } ?? false
  p.shareSex = (sharing["sex"] as? String).flatMap(Sex.init(rawValue:))
  return p
}

// MARK: Storage on the phone

/// Missing or damaged file gives an empty profile.
public func loadProfile(from url: URL) -> PrivacyProfile { parseProfile(try? Data(contentsOf: url)) }

/// Written with complete file protection: unreadable while the phone is locked. Never synced or uploaded by Pen Name.
/// An empty profile removes the file, so "Forget everything" leaves nothing behind.
public func saveProfile(_ p: PrivacyProfile, to url: URL) throws {
  let fm = FileManager.default
  if p.isEmpty {
    if fm.fileExists(atPath: url.path) { try fm.removeItem(at: url) }
    return
  }
  try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
  #if os(iOS)
  try encodeProfile(p).write(to: url, options: [.atomic, .completeFileProtection])
  #else
  try encodeProfile(p).write(to: url, options: [.atomic])
  #endif
}
