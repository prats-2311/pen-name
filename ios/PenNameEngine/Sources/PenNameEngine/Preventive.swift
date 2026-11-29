import Foundation

// On-device check: screenings usually free in-network at the patient's age. Age only; sex never decides who is flagged.
// Sources (checked 2026-11-28): USPSTF breast cancer screening 2024 (40-74), USPSTF colorectal screening (45-75),
// HealthCare.gov preventive care (mammograms from 40, bone density for women 65+, no copay in-network on many plans).
private struct Rule { let codes: [String], name: String, min: Int, max: Int?, who: String, source: String; var onlyFor: Sex? = nil }

private let rules = [
  Rule(codes: ["CPT 77067"], name: "screening mammogram", min: 40, max: nil, who: "people aged 40 and over who are recommended breast cancer screening", source: "HealthCare.gov; USPSTF 2024"),
  Rule(codes: ["HCPCS G0121", "CPT 81528", "CPT 82274"], name: "colorectal cancer screening", min: 45, max: 75, who: "adults aged 45 to 75", source: "USPSTF; HealthCare.gov"),
  Rule(codes: ["CPT 77080"], name: "bone density screening", min: 65, max: nil, who: "women aged 65 and over", source: "HealthCare.gov", onlyFor: .female),
]

/// Sex is never assumed; only when the person shares it is a screening recommended for the other sex skipped.
public func checkPreventive(_ text: String, age: Int?, sex: Sex? = nil) -> [Finding] {
  guard let age else { return [] }
  return parseCharges(text).compactMap { c in
    guard let r = rules.first(where: { $0.codes.contains(c.code) }), age >= r.min, r.max.map({ age <= $0 }) ?? true,
          !(r.onlyFor != nil && sex != nil && sex != r.onlyFor) else { return nil }
    return Finding(line: c.line, issue: "Possibly free preventive care",
                   reason: "This looks like a \(r.name). For \(r.who), it is usually covered with no copay when the provider is in your network (\(r.source)). If you were charged for it, ask your insurer and the billing office why.",
                   amount: c.amount, confidence: .medium, source: .device)
  }
}
