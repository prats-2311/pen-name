// Real adapters for the iPhone app. Same split as the web app:
//  - covering personal details: Apple's on-device model only (never the cloud), plus the rules
//  - bill review and letter: Gemini through Firebase AI Logic, tokens only
//  - "What is this charge?": Apple's model when available, Gemini when not
import Foundation
import UIKit
import Vision
import FoundationModels
import FirebaseCore
import FirebaseAILogic
import FirebaseRemoteConfig
import PenNameEngine

@Generable struct AuditFinding {
  @Guide(description: "The bill line, copied as written") var line: String
  @Guide(description: "Short plain-words name of the possible issue") var issue: String
  @Guide(description: "One or two plain sentences a patient understands") var reason: String
  @Guide(description: "Dollars possibly overcharged on this line") var amount: Double
  @Guide(description: "low, medium or high") var confidence: String
}
@Generable struct AuditOutput {
  var findings: [AuditFinding]
  @Guide(description: "A short, polite dispute letter to the billing office") var letter: String
}

enum ModelSource: Sendable { case `default`, remote }

/// Cloud model names come from Firebase Remote Config (same keys as the web app), so the review model can be
/// switched on both platforms without a new build. Defaults keep the app working if Remote Config is empty or slow.
actor Models {
  static let shared = Models()
  static let defaults = ["cloud_model": "gemini-3.5-flash", "cloud_fallback_model": "gemini-3.5-flash-lite", "explain_cloud_model": "gemini-3.5-flash-lite"]
  private var values = Models.defaults
  private(set) var source: ModelSource = .default

  func load() async {
    guard FirebaseApp.app() != nil else { return }
    let rc = RemoteConfig.remoteConfig()
    let settings = RemoteConfigSettings(); settings.minimumFetchInterval = 600
    rc.configSettings = settings
    rc.setDefaults(Models.defaults as [String: NSObject])
    // Runs in the background at launch; a review that starts first uses the current (default or cached) names.
    do { _ = try await rc.fetchAndActivate() } catch {
      #if DEBUG
      print("[config] fetch failed: \(error)")
      #endif
    }
    for k in Models.defaults.keys {
      let v = rc.configValue(forKey: k).stringValue.trimmingCharacters(in: .whitespaces)
      if !v.isEmpty { values[k] = v }
    }
    source = Models.defaults.keys.contains { rc.configValue(forKey: $0).source == .remote } ? .remote : .default
  }
  var audit: String { values["cloud_model"]! }
  var auditFallback: String { values["cloud_fallback_model"]! }
  var explain: String { values["explain_cloud_model"]! }
}

private let auditInstructions = """
You help US patients check itemized medical bills for possible billing errors: duplicate charges, services that are \
normally bundled into another charge, quantities or totals that do not add up, unusually high prices for routine items, \
and codes billed at a higher level than the bill supports. Only flag what the bill text supports. Call each one a \
"possible issue", never an accusation, and do not cite laws or regulations. The text contains placeholder tokens like \
[PERSON_NAME_1]; copy them exactly wherever the letter needs the patient name, account number or insurance ID. Never \
guess the real values. The letter asks for an itemized review of the flagged lines and a corrected bill. Format the letter as: \
"Dear Billing Department,", then one short paragraph per flagged charge, then a paragraph asking for the itemized \
review and a corrected bill, then "Sincerely," and [PERSON_NAME_1] on its own line. Put a blank line between \
paragraphs. The text may \
begin with a line "Shared with the patient's OK:" giving age, state or sex. Use it only to check age-specific codes, \
preventive screenings that are usually free at that age, and state-specific billing rules. If sex is not given, never \
assume it. Never judge whether care was medically necessary.
"""

struct AppleDeps: ScanDeps {
  private var ai: FirebaseAI? { FirebaseApp.app() == nil ? nil : FirebaseAI.firebaseAI(backend: .googleAI()) }

  func onDeviceAvailable() async -> Bool { SystemLanguageModel.default.isAvailable }

  /// Apple's model reading the person's own bill is a content transformation, so it uses Apple's permissive
  /// guardrails (plain-text output only); the default guardrails refuse bills because they contain personal data.
  private static let piiModel = SystemLanguageModel(guardrails: .permissiveContentTransformations)

  func onDeviceFindPii(_ text: String) async throws -> [Detection] {
    let session = LanguageModelSession(model: Self.piiModel, instructions:
      "You find personal details in the user's own medical bill so the app can hide them. Never list provider names, billing dates, codes or prices.")
    let r = try await session.respond(to: """
      List every personal detail that identifies the patient or their accounts in this bill: names, date of birth, SSN, \
      insurance or member IDs, home address, account, record, claim, encounter or invoice numbers, licence numbers, phone, fax, email.
      Write one per line exactly as: TYPE | value
      TYPE is one of PERSON_NAME, DATE_OF_BIRTH, SSN, INSURANCE_ID, ADDRESS, ACCOUNT_NUMBER, PHONE, EMAIL. Copy each value exactly. Nothing else.

      \(text)
      """)
    return parseModelPiiLines(r.content)
  }

  func cloudAudit(_ safeText: String) async throws -> AuditResult {
    guard let ai else { throw CloudError.notConfigured }
    var attempts = 0
    var last: Error = CloudError.notConfigured
    for name in [await Models.shared.audit, await Models.shared.auditFallback] {
      for retry in 0...1 {
        attempts += 1
        do {
          let session = LanguageModelSession(model: ai.geminiLanguageModel(name: name), instructions: auditInstructions)
          // Low thinking: this is checking a bill, not a hard problem, and it keeps the wait short.
          let out = try await session.respond(to: safeText, generating: AuditOutput.self, contextOptions: ContextOptions(reasoningLevel: .light)).content
          return AuditResult(findings: out.findings.map {
            Finding(line: $0.line, issue: $0.issue, reason: $0.reason, amount: $0.amount, confidence: Confidence(rawValue: $0.confidence.lowercased()) ?? .medium, source: .cloud)
          }, letter: out.letter, model: name, attempts: attempts, sentChars: safeText.count)
        } catch {
          last = error
          #if DEBUG
          print("[cloud] \(name) attempt \(attempts) failed: \(error)")
          #endif
          if retry == 0 { try? await Task.sleep(for: .milliseconds(800)) }
        }
      }
    }
    throw last
  }

  /// Prefer on-device; fall back to the cloud if the on-device model is missing or fails. Only charge lines are accepted, so personal text never reaches the fallback.
  func explainCharge(_ line: String) async throws -> (text: String, onDevice: Bool) {
    guard let charge = parseCharges(line).first else { throw CloudError.notAChargeLine }
    let prompt = "In two short, plain sentences for a patient, explain what this medical bill item usually is and when it is normally charged. Do not give legal or medical advice.\n\n\(charge.code) \(charge.description)"
    if SystemLanguageModel.default.isAvailable,
       let local = try? await LanguageModelSession(model: SystemLanguageModel.default).respond(to: prompt).content {
      return (local, true)
    }
    guard let ai else { throw CloudError.notConfigured }
    return (try await LanguageModelSession(model: ai.geminiLanguageModel(name: await Models.shared.explain)).respond(to: prompt).content, false)
  }

  /// Translation for the patient: Apple's on-device model first, Gemini through Firebase AI Logic if it can't.
  /// The engine (Translate.swift) has already swapped personal details for stand-ins, so the fallback never sees them.
  func translateAsk(_ prompt: String, _ lang: String) async throws -> (String, Bool) {
    if SystemLanguageModel.default.isAvailable,
       let local = try? await LanguageModelSession(model: SystemLanguageModel.default).respond(to: prompt).content {
      return (local, true)
    }
    guard let ai else { throw CloudError.notConfigured }
    return (try await LanguageModelSession(model: ai.geminiLanguageModel(name: await Models.shared.explain)).respond(to: prompt).content, false)
  }
}

enum CloudError: LocalizedError {
  case notConfigured, notAChargeLine
  var errorDescription: String? {
    switch self {
    case .notConfigured: "Firebase isn't set up in this build."
    case .notAChargeLine: "Only a charge line can be explained."
    }
  }
}

/// Reads a bill photo on the device with Apple's Vision text recognition, rebuilding rows.
func readBill(_ image: UIImage) async throws -> String {
  guard let cg = image.cgImage else { throw CocoaError(.fileReadCorruptFile) }
  return try await withCheckedThrowingContinuation { cont in
    let request = VNRecognizeTextRequest { req, err in
      if let err { return cont.resume(throwing: err) }
      let boxes = (req.results as? [VNRecognizedTextObservation] ?? []).compactMap { o -> OCRBox? in
        guard let s = o.topCandidates(1).first?.string else { return nil }
        let b = o.boundingBox
        return OCRBox(text: s, x: b.minX, y: 1 - b.midY, height: b.height)
      }
      cont.resume(returning: joinOCRRows(boxes))
    }
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    do { try VNImageRequestHandler(cgImage: cg, orientation: .up).perform([request]) } catch { cont.resume(throwing: error) }
  }
}
