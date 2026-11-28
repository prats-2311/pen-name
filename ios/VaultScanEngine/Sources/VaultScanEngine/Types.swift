import Foundation

public enum PiiType: String, CaseIterable, Sendable, Codable {
  case personName = "PERSON_NAME", dateOfBirth = "DATE_OF_BIRTH", ssn = "SSN", insuranceId = "INSURANCE_ID"
  case address = "ADDRESS", accountNumber = "ACCOUNT_NUMBER", phone = "PHONE", email = "EMAIL", other = "OTHER"
  // Kinds a person can choose to cover through their privacy profile; the on-device model never emits them.
  case providerName = "PROVIDER_NAME", serviceDate = "SERVICE_DATE"

  public static let profileOnly: Set<PiiType> = [.providerName, .serviceDate]

  /// Accepts what an on-device model writes ("Date of birth", "insurance id", "SSN"); nil for anything outside the allow-list.
  public init?(modelLabel: String) {
    let key = modelLabel.uppercased().replacingOccurrences(of: "[^A-Z]+", with: "_", options: .regularExpression).trimmingCharacters(in: CharacterSet(charactersIn: "_"))
    let aliases: [String: PiiType] = ["NAME": .personName, "PATIENT_NAME": .personName, "DOB": .dateOfBirth, "SOCIAL_SECURITY_NUMBER": .ssn,
                                      "MEMBER_ID": .insuranceId, "POLICY_ID": .insuranceId, "HOME_ADDRESS": .address, "ACCOUNT": .accountNumber,
                                      "PHONE_NUMBER": .phone, "E_MAIL": .email]
    guard let t = PiiType(rawValue: key) ?? aliases[key], !PiiType.profileOnly.contains(t) else { return nil }
    self = t
  }
}

public enum DetectionSource: String, Sendable { case rules, model, both, person, profile }

public struct Detection: Sendable, Equatable {
  public var type: PiiType
  public var value: String
  public var source: DetectionSource
  public init(type: PiiType, value: String, source: DetectionSource) { self.type = type; self.value = value; self.source = source }
}

public enum Confidence: String, Sendable, Codable { case low, medium, high }
public enum FindingSource: String, Sendable { case device, cloud }

public struct Finding: Sendable, Equatable {
  public var line: String, issue: String, reason: String
  public var amount: Double
  public var confidence: Confidence
  public var source: FindingSource
  public init(line: String, issue: String, reason: String, amount: Double, confidence: Confidence, source: FindingSource) {
    self.line = line; self.issue = issue; self.reason = reason; self.amount = amount; self.confidence = confidence; self.source = source
  }
}

public struct AuditResult: Sendable {
  public var findings: [Finding]
  public var letter: String
  public var model: String
  public var attempts: Int
  public var sentChars: Int
  public init(findings: [Finding], letter: String, model: String, attempts: Int, sentChars: Int) {
    self.findings = findings; self.letter = letter; self.model = model; self.attempts = attempts; self.sentChars = sentChars
  }
}
