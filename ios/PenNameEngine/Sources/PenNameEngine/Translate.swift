import Foundation

// Same as src/engine/translate.ts: findings (and a copy of the letter to read) in the patient's language. The letter
// that is sent stays English. Personal details become stand-ins before translating, so nothing personal can reach the
// cloud fallback, and a translation that changes a billing code or amount is rejected.
public struct TranslationLanguage: Sendable, Identifiable, Hashable { public let code: String, name: String, english: String; public var id: String { code } }
public let translationLanguages: [TranslationLanguage] = [
  .init(code: "en", name: "English", english: "English"), .init(code: "es", name: "Español", english: "Spanish"),
  .init(code: "fr", name: "Français", english: "French"), .init(code: "de", name: "Deutsch", english: "German"),
  .init(code: "ja", name: "日本語", english: "Japanese"),
]

public enum TranslateError: LocalizedError {
  case malformed, wrongCount, changedFacts
  public var errorDescription: String? {
    switch self {
    case .malformed: "The translation came back in an unexpected form."
    case .wrongCount: "The translation came back with the wrong number of items."
    case .changedFacts: "The translation changed codes or amounts, so it was not shown."
    }
  }
}

/// Asks a model to translate; returns the reply text and whether it ran on the device.
public typealias TranslateAsk = @Sendable (_ prompt: String, _ lang: String) async throws -> (String, Bool)

private func cover(_ text: String, _ map: TokenMap) -> String {
  map.sorted { $0.value.count > $1.value.count }.reduce(text) { t, kv in kv.value.isEmpty ? t : t.replacingOccurrences(of: kv.value, with: kv.key) }
}
private func uncover(_ text: String, _ map: TokenMap) -> String { map.reduce(text) { $0.replacingOccurrences(of: $1.key, with: $1.value) } }
private let factPattern = Pattern(#"\$[\d,]+\.\d{2}|\b[A-Z]?\d{4,5}\b"#)
private func facts(_ s: String) -> [String] { factPattern.matches(s).compactMap { $0[0] }.sorted() }
private func json(_ s: String) -> Any? {
  let t = s.replacingOccurrences(of: #"^```\w*\n?|```$"#, with: "", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines)
  return t.data(using: .utf8).flatMap { try? JSONSerialization.jsonObject(with: $0) }
}
private func englishName(_ code: String) -> String { translationLanguages.first { $0.code == code }?.english ?? code }

public func translateFindings(_ findings: [Finding], lang: String, tokenMap: TokenMap, ask: TranslateAsk) async throws -> (items: [(issue: String, reason: String)], onDevice: Bool) {
  if lang == "en" { return (findings.map { ($0.issue, $0.reason) }, true) }
  let source = findings.map { ["issue": cover($0.issue, tokenMap), "reason": cover($0.reason, tokenMap)] }
  let payload = String(data: try JSONSerialization.data(withJSONObject: ["items": source]), encoding: .utf8)!
  let prompt = "Translate each item's \"issue\" and \"reason\" into \(englishName(lang)) for a patient. Plain, simple language. " +
    "Keep every billing code, dollar amount and placeholder like [PERSON_NAME_1] exactly as written. " +
    "Return JSON {\"items\":[{\"issue\":\"…\",\"reason\":\"…\"}]} with the same number of items in the same order.\n\n" + payload
  let (text, onDevice) = try await ask(prompt, lang)
  guard let obj = json(text) as? [String: Any], let raw = obj["items"] as? [[String: Any]] else { throw TranslateError.malformed }
  let items = raw.compactMap { r -> (String, String)? in
    guard let i = r["issue"] as? String, let re = r["reason"] as? String else { return nil }
    return (i, re)
  }
  guard items.count == source.count, raw.count == source.count else { throw TranslateError.wrongCount }
  for (i, it) in items.enumerated() {
    let got = facts(it.0 + " " + it.1)
    if facts(source[i]["issue"]! + " " + source[i]["reason"]!).contains(where: { !got.contains($0) }) { throw TranslateError.changedFacts }
  }
  return (items.map { (uncover($0.0, tokenMap), uncover($0.1, tokenMap)) }, onDevice)
}

/// A translated copy of the letter to read. The letter that is copied or shared stays English.
public func translateLetter(_ letter: String, lang: String, tokenMap: TokenMap, ask: TranslateAsk) async throws -> (text: String, onDevice: Bool) {
  if lang == "en" { return (letter, true) }
  let source = cover(letter, tokenMap)
  let payload = String(data: try JSONSerialization.data(withJSONObject: ["text": source]), encoding: .utf8)!
  let prompt = "Translate this letter into \(englishName(lang)) so the patient can understand it. Keep the paragraphs and line breaks. " +
    "Keep every billing code, dollar amount and placeholder like [PERSON_NAME_1] exactly as written. Return JSON {\"text\":\"…\"}.\n\n" + payload
  let (reply, onDevice) = try await ask(prompt, lang)
  guard let obj = json(reply) as? [String: Any], let text = obj["text"] as? String, !text.isEmpty else { throw TranslateError.malformed }
  let got = facts(text)
  if facts(source).contains(where: { !got.contains($0) }) { throw TranslateError.changedFacts }
  return (uncover(text, tokenMap), onDevice)
}
