import Foundation

// The privacy contract, same as src/engine/pipeline.ts:
//  1. Personal details are found on the device (rules always, plus Apple's on-device model when available).
//  2. The cloud only ever receives tokenized text, and a guard re-checks it before sending.
//  3. The cloud's letter is filled back in on the device.
public protocol ScanDeps: Sendable {
  func onDeviceAvailable() async -> Bool
  func onDeviceFindPii(_ text: String) async throws -> [Detection]
  func cloudAudit(_ safeText: String) async throws -> AuditResult
}

public enum LocalEngine: String, Sendable { case rulesAndModel = "rules+model", rules }

public struct Prepared: Sendable {
  public var rawText: String
  public var safeText: String
  public var tokenMap: TokenMap
  public var detections: [Detection]
  public var localEngine: LocalEngine
  public var localError: String?
  public var deviceFindings: [Finding]
  public var context: PatientContext
  public var contextOn: ContextChoices
  public var localSeconds: Double

  /// Exactly what the cloud receives: the person's chosen context line, then the covered bill.
  public var outgoing: String { outgoingText(safeText, contextLine(context, contextOn)) }
}

public struct ScanResult: Sendable {
  public var findings: [Finding]
  public var letter: String
  public var safeLetter: String
  public var model: String
  public var attempts: Int
  public var sentChars: Int
  public var cloudSeconds: Double
}

public struct LeakError: Error, LocalizedError {
  public let count: Int
  public var errorDescription: String? { "Blocked: \(count) personal detail(s) would leak to the cloud" }
}

public func prepare(_ rawText: String, _ deps: some ScanDeps, profile: PrivacyProfile? = nil) async -> Prepared {
  let start = Date()
  let rules = findByRules(rawText)
  var model: [Detection] = []
  var engine = LocalEngine.rules
  var localError: String?
  if await deps.onDeviceAvailable() {
    do { model = try await deps.onDeviceFindPii(rawText); engine = .rulesAndModel } catch { localError = "\(error)" }
  }
  let found = mergeDetections(rawText, rules: rules, model: model)
  let detections = profile.map { applyProfile(rawText, found, $0) } ?? found
  let (safe, map) = tokenize(rawText, detections)
  var p = Prepared(rawText: rawText, safeText: safe, tokenMap: map, detections: detections, localEngine: engine, localError: localError,
                   deviceFindings: [], context: deriveContext(rawText, detections), contextOn: ContextChoices(), localSeconds: 0)
  p.deviceFindings = deviceChecks(p)
  p.localSeconds = Date().timeIntervalSince(start)
  return p
}

func deviceChecks(_ p: Prepared) -> [Finding] {
  checkBill(p.safeText) + (p.contextOn.age ? checkPreventive(p.safeText, age: p.context.age?.numeric, sex: p.contextOn.sex ? p.context.sex : nil) : [])
}

public enum AgeError: LocalizedError { case outOfRange; public var errorDescription: String? { "Enter an age between 0 and 129." } }

/// The person corrects the age shown before sending. Ages 90 and over are grouped, as everywhere else.
public func withAge(_ p: Prepared, _ age: Int) throws -> Prepared {
  guard (0...129).contains(age) else { throw AgeError.outOfRange }
  var out = p
  out.context.age = age >= 90 ? .ninetyOrOlder : .years(age)
  out.context.ageCorrected = true
  out.deviceFindings = deviceChecks(out)
  return out
}

/// The person switches age, state or sex on or off; the device checks follow.
public func setContext(_ p: Prepared, _ on: ContextChoices, sex: Sex? = nil) -> Prepared {
  var out = p
  out.contextOn = on
  out.context.sex = sex
  out.deviceFindings = deviceChecks(out)
  return out
}

public func send(_ p: Prepared, _ deps: some ScanDeps) async throws -> ScanResult {
  let text = p.outgoing
  let leaks = findLeaks(text, Array(p.tokenMap.values))
  guard leaks.isEmpty else { throw LeakError(count: leaks.count) }
  let start = Date()
  let audit = try await deps.cloudAudit(text)
  let findings = mergeFindings(p.deviceFindings, audit.findings).map { f in var f = f; f.line = restore(f.line, p.tokenMap); return f }
  return ScanResult(findings: findings, letter: restore(withDeviceFindings(audit.letter, p.deviceFindings), p.tokenMap), safeLetter: audit.letter, model: audit.model,
                    attempts: audit.attempts, sentChars: audit.sentChars, cloudSeconds: Date().timeIntervalSince(start))
}

/// The person taps a word or phrase on the "What we'll send" screen to cover it too.
public func addCover(_ p: Prepared, _ value: String) -> Prepared {
  let v = value.trimmingCharacters(in: .whitespacesAndNewlines)
  guard !v.isEmpty, p.rawText.contains(v), !p.detections.contains(where: { $0.value == v }) else { return p }
  var out = p
  out.detections.append(Detection(type: .other, value: v, source: .person))
  (out.safeText, out.tokenMap) = tokenize(p.rawText, out.detections)
  out.deviceFindings = deviceChecks(out)
  return out
}

/// The person uncovers one item for this bill only (e.g. something their profile covered). IDs, SSNs, birth dates and
/// contact details stay covered.
public func uncover(_ p: Prepared, _ value: String) -> Prepared {
  guard let d = p.detections.first(where: { $0.value == value }), !protectedTypes.contains(d.type) else { return p }
  var out = p
  out.detections.removeAll { $0.value == value }
  (out.safeText, out.tokenMap) = tokenize(p.rawText, out.detections)
  out.deviceFindings = deviceChecks(out)
  return out
}
