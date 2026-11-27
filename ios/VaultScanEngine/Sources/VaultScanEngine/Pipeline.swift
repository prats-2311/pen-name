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
  public var localSeconds: Double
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

public func prepare(_ rawText: String, _ deps: some ScanDeps) async -> Prepared {
  let start = Date()
  let rules = findByRules(rawText)
  var model: [Detection] = []
  var engine = LocalEngine.rules
  var localError: String?
  if await deps.onDeviceAvailable() {
    do { model = try await deps.onDeviceFindPii(rawText); engine = .rulesAndModel } catch { localError = "\(error)" }
  }
  let detections = mergeDetections(rawText, rules: rules, model: model)
  let (safe, map) = tokenize(rawText, detections)
  return Prepared(rawText: rawText, safeText: safe, tokenMap: map, detections: detections, localEngine: engine, localError: localError,
                  deviceFindings: checkBill(safe), localSeconds: Date().timeIntervalSince(start))
}

public func send(_ p: Prepared, _ deps: some ScanDeps) async throws -> ScanResult {
  let leaks = findLeaks(p.safeText, Array(p.tokenMap.values))
  guard leaks.isEmpty else { throw LeakError(count: leaks.count) }
  let start = Date()
  let audit = try await deps.cloudAudit(p.safeText)
  let findings = mergeFindings(p.deviceFindings, audit.findings).map { f in var f = f; f.line = restore(f.line, p.tokenMap); return f }
  return ScanResult(findings: findings, letter: restore(audit.letter, p.tokenMap), safeLetter: audit.letter, model: audit.model,
                    attempts: audit.attempts, sentChars: audit.sentChars, cloudSeconds: Date().timeIntervalSince(start))
}

/// The person taps a word or phrase on the "What we'll send" screen to cover it too.
public func addCover(_ p: Prepared, _ value: String) -> Prepared {
  let v = value.trimmingCharacters(in: .whitespacesAndNewlines)
  guard !v.isEmpty, p.rawText.contains(v), !p.detections.contains(where: { $0.value == v }) else { return p }
  var out = p
  out.detections.append(Detection(type: .other, value: v, source: .person))
  (out.safeText, out.tokenMap) = tokenize(p.rawText, out.detections)
  out.deviceFindings = checkBill(out.safeText)
  return out
}
