import Testing
@testable import PenNameEngine

// Same cases as src/engine/translate.test.ts.
struct TranslateTests {
  let tokenMap: TokenMap = ["[PERSON_NAME_1]": "Maria Alvarez", "[ACCOUNT_NUMBER_1]": "MRH-882019"]
  let findings = [
    Finding(line: "CPT 99285 Emergency Dept Physician Review, L5 $1,850.00", issue: "Same code billed twice",
            reason: "CPT 99285 also appears on another line for Maria Alvarez (account MRH-882019).", amount: 1850, confidence: .medium, source: .device),
    Finding(line: "RX 00045 Acetaminophen 500mg $92.00", issue: "Unusually high price", reason: "Two tablets for $92.00 is high.", amount: 92, confidence: .low, source: .cloud),
  ]

  @Test func languagesEnglishFirst() { #expect(translationLanguages.map(\.code) == ["en", "es", "fr", "de", "ja"]) }

  @Test func findingsSendOnlyStandInsAndFillBack() async throws {
    let out = try await translateFindings(findings, lang: "es", tokenMap: tokenMap) { prompt, _ in
      #expect(!prompt.contains("Maria Alvarez") && !prompt.contains("MRH-882019") && prompt.contains("[PERSON_NAME_1]"))
      return (#"{"items":[{"issue":"Mismo código facturado dos veces","reason":"CPT 99285 aparece en otra línea para [PERSON_NAME_1] (cuenta [ACCOUNT_NUMBER_1])."},{"issue":"Precio inusualmente alto","reason":"Dos tabletas por $92.00 es alto."}]}"#, true)
    }
    #expect(out.onDevice && out.items[0].reason.contains("Maria Alvarez") && out.items[1].issue == "Precio inusualmente alto")
  }

  @Test func rejectsChangedAmountsAndBrokenReplies() async {
    await #expect(throws: TranslateError.self) {
      try await translateFindings(findings, lang: "es", tokenMap: tokenMap) { _, _ in (#"{"items":[{"issue":"a","reason":"b"},{"issue":"c","reason":"d"}]}"#, false) }
    }
    await #expect(throws: TranslateError.self) {
      try await translateFindings(findings, lang: "es", tokenMap: tokenMap) { _, _ in ("not json", true) }
    }
  }

  @Test func englishNeedsNoCall() async throws {
    let out = try await translateFindings(findings, lang: "en", tokenMap: tokenMap) { _, _ in Issue.record("called"); return ("", true) }
    #expect(out.items[0].issue == "Same code billed twice")
  }

  @Test func letterCopyCoversDetailsAndKeepsAmounts() async throws {
    let letter = "Dear Billing Department,\n\nPlease review CPT 99285 ($1,850.00) on account MRH-882019.\n\nSincerely,\nMaria Alvarez"
    let out = try await translateLetter(letter, lang: "es", tokenMap: tokenMap) { prompt, _ in
      #expect(!prompt.contains("Maria Alvarez"))
      return (#"{"text":"Estimado Departamento:\n\nRevisen el CPT 99285 ($1,850.00) de la cuenta [ACCOUNT_NUMBER_1].\n\nAtentamente,\n[PERSON_NAME_1]"}"#, true)
    }
    #expect(out.text.contains("Maria Alvarez") && out.text.contains("MRH-882019"))
    await #expect(throws: TranslateError.self) {
      try await translateLetter(letter, lang: "es", tokenMap: tokenMap) { _, _ in (#"{"text":"Revisen la cuenta."}"#, true) }
    }
  }
}
