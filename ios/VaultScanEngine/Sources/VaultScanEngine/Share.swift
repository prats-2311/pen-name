import Foundation

// "Take it to any AI", same as src/engine/share.ts: the person adds one or more documents, VaultScan covers the
// personal details on the device, and they paste the covered text into any AI chat. When the AI answers, they paste
// the reply back and the real details are filled in on the device.
public struct SourceDoc: Sendable {
  public var id: String, name: String, text: String
  public init(id: String, name: String, text: String) { self.id = id; self.name = name; self.text = text }
}

public struct SharedDoc: Sendable {
  public var id: String
  /// Shown on the device only; file names often carry the patient's name, so they are never exported.
  public var name: String
  public var rawText: String
  public var safeText: String
  public var detections: [Detection]
}

public struct ShareBundle: Sendable {
  public var docs: [SharedDoc]
  public var tokenMap: TokenMap
  public var localEngine: LocalEngine
  public var localError: String?
  public var context: PatientContext
  public var contextOn: ContextChoices
  public var localSeconds: Double
}

public let shareNote = "Prepared with VaultScan. Personal details were replaced on my device with tokens such as [PERSON_NAME_1]. "
  + "Please keep every token exactly as written in your reply."

public func prepareShare(_ sources: [SourceDoc], _ deps: some ScanDeps, profile: PrivacyProfile? = nil) async -> ShareBundle {
  let start = Date()
  let useModel = await deps.onDeviceAvailable()
  var engine: LocalEngine = useModel ? .rulesAndModel : .rules
  var localError: String?
  var docs: [SharedDoc] = []
  for src in sources {
    var model: [Detection] = []
    if useModel && localError == nil {
      do { model = try await deps.onDeviceFindPii(src.text) } catch { localError = "\(error)"; engine = .rules }
    }
    let merged = mergeDetections(src.text, rules: findByRules(src.text), model: model)
    let detections = profile.map { applyProfile(src.text, merged, $0) } ?? merged
    docs.append(SharedDoc(id: src.id, name: src.name, rawText: src.text, safeText: "", detections: detections))
  }
  var context = PatientContext()
  for d in docs {
    let c = deriveContext(d.rawText, d.detections)
    if context.age == nil { context.age = c.age }
    if context.state == nil { context.state = c.state }
  }
  var b = ShareBundle(docs: docs, tokenMap: [:], localEngine: engine, localError: localError, context: context, contextOn: ContextChoices(), localSeconds: 0)
  rebuild(&b, keep: [:])
  b.localSeconds = Date().timeIntervalSince(start)
  return b
}

private func rebuild(_ b: inout ShareBundle, keep: TokenMap) {
  let r = tokenizeAll(b.docs.map { ($0.rawText, $0.detections) }, keep: keep)
  for i in b.docs.indices { b.docs[i].safeText = r.safeTexts[i] }
  b.tokenMap = r.tokenMap
}

/// The exact text the person copies or shares. Throws rather than let a covered detail out.
public func shareText(_ b: ShareBundle) throws -> String {
  let n = b.docs.count
  let body = b.docs.enumerated().map { i, d in n > 1 ? "=== Document \(i + 1) of \(n) ===\n\(d.safeText)" : d.safeText }.joined(separator: "\n\n")
  let out = "\(shareNote)\n\n\(outgoingText(body, contextLine(b.context, b.contextOn)))"
  let leaks = findLeaks(out, Array(b.tokenMap.values))
  guard leaks.isEmpty else { throw LeakError(count: leaks.count) }
  return out
}

public func setShareContext(_ b: ShareBundle, _ on: ContextChoices, sex: Sex? = nil) -> ShareBundle {
  var out = b
  out.contextOn = on
  out.context.sex = sex
  return out
}

/// The person taps a phrase to cover it; it is covered in every document, and existing tokens keep their numbers.
public func coverInShare(_ b: ShareBundle, _ value: String) -> ShareBundle {
  let v = value.trimmingCharacters(in: .whitespacesAndNewlines)
  guard !v.isEmpty, b.docs.contains(where: { $0.rawText.contains(v) }), !b.tokenMap.values.contains(v) else { return b }
  var out = b
  for i in out.docs.indices where out.docs[i].rawText.contains(v) { out.docs[i].detections.append(Detection(type: .other, value: v, source: .person)) }
  rebuild(&out, keep: b.tokenMap)
  return out
}

/// The person uncovers one item in every document for this copy only. Protected kinds stay covered.
public func uncoverInShare(_ b: ShareBundle, _ value: String) -> ShareBundle {
  let hits = b.docs.flatMap(\.detections).filter { $0.value == value }
  guard !hits.isEmpty, !hits.contains(where: { protectedTypes.contains($0.type) }) else { return b }
  var out = b
  for i in out.docs.indices { out.docs[i].detections.removeAll { $0.value == value } }
  rebuild(&out, keep: b.tokenMap)
  return out
}

public struct RestoredReply: Sendable, Equatable {
  public var text: String
  public var restored: Int
  /// Tokens in the reply that VaultScan never issued (the AI made them up); left as they are.
  public var unknown: [String]
}

private let typeAlternation = PiiType.allCases.map(\.rawValue).joined(separator: "|")
// Chat apps reshape tokens: lower case, spaces for underscores, Markdown escapes, or dropped brackets.
private let bracketed = Pattern(#"\\?\[\s*([A-Za-z]+(?:(?:\\?_|\s)+[A-Za-z]+)*)(?:\\?_|\s)+(\d+)\s*\\?\]"#)
private let bare = Pattern(#"\b("# + typeAlternation + #")_(\d+)\b"#)
private let issuedShape = Pattern(#"^\[("# + typeAlternation + #")_\d+\]$"#)

public func restoreReply(_ reply: String, _ map: TokenMap) -> RestoredReply {
  var restored = 0
  var unknown: [String] = []
  func pass(_ text: String, _ pattern: Pattern) -> String {
    let ns = text as NSString
    var out = text
    for m in pattern.re.matches(in: text, range: NSRange(location: 0, length: ns.length)).reversed() {
      let type = ns.substring(with: m.range(at: 1)).replacingOccurrences(of: "\\", with: "")
        .replacingOccurrences(of: #"\s+"#, with: "_", options: .regularExpression).uppercased()
      let token = "[\(type)_\(ns.substring(with: m.range(at: 2)))]"
      if let value = map[token] {
        restored += 1
        out = (out as NSString).replacingCharacters(in: m.range, with: value)
      } else if issuedShape.firstMatch(token) != nil, !unknown.contains(token) {
        unknown.insert(token, at: 0)
      }
    }
    return out
  }
  let text = pass(pass(reply, bracketed), bare)
  return RestoredReply(text: text, restored: restored, unknown: unknown)
}
