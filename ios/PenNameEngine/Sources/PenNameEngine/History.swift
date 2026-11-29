import Foundation

// Same as src/engine/history.ts. "Your past checks": opt-in, on this phone only, results not bills. The saved letter
// keeps the name and account number a dispute needs; the SSN, birth date and insurance ID are covered again first.
public struct CheckRecord: Equatable, Sendable, Identifiable {
  public struct Item: Equatable, Sendable { public var issue: String, amount: Double }
  public var id: String, savedAt: String, title: String
  public var printedTotal: String?
  public var flaggedAmount: Double
  public var findings: [Item]
  public var letter: String
}

public let maxRecords = 50
private let neverSaved = Pattern(#"^\[(SSN|DATE_OF_BIRTH|INSURANCE_ID)_\d+\]$"#)

public func makeRecord(title: String, printedTotal: String?, findings: [Finding], letter: String, tokenMap: TokenMap, now: Date = Date()) -> CheckRecord {
  var saved = letter
  for (token, value) in tokenMap where !value.isEmpty && neverSaved.firstMatch(token) != nil {
    saved = saved.replacingOccurrences(of: value, with: token)
  }
  let items = findings.map { CheckRecord.Item(issue: $0.issue, amount: $0.amount.isFinite ? $0.amount : 0) }
  let iso = ISO8601DateFormatter(); iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
  let id = String(Int(now.timeIntervalSince1970 * 1000), radix: 36) + "-" + String(UInt32.random(in: 0...UInt32.max), radix: 36)
  return CheckRecord(id: id, savedAt: iso.string(from: now), title: title, printedTotal: printedTotal,
                     flaggedAmount: (items.reduce(0) { $0 + $1.amount } * 100).rounded() / 100, findings: items, letter: saved)
}

public func addRecord(_ list: [CheckRecord], _ r: CheckRecord) -> [CheckRecord] {
  Array(([r] + list.filter { $0.id != r.id }).prefix(maxRecords))
}

public func removeRecord(_ list: [CheckRecord], _ id: String) -> [CheckRecord] { list.filter { $0.id != id } }

public func encodeHistory(_ list: [CheckRecord]) throws -> Data {
  let objs: [[String: Any]] = list.map { r in
    var o: [String: Any] = ["id": r.id, "savedAt": r.savedAt, "title": r.title, "flaggedAmount": r.flaggedAmount, "letter": r.letter,
                            "findings": r.findings.map { ["issue": $0.issue, "amount": $0.amount] }]
    if let t = r.printedTotal { o["printedTotal"] = t }
    return o
  }
  return try JSONSerialization.data(withJSONObject: objs, options: [.sortedKeys])
}

/// Missing or damaged data gives an empty list; damaged entries are dropped.
public func parseHistory(_ data: Data?) -> [CheckRecord] {
  guard let data, let raw = (try? JSONSerialization.jsonObject(with: data)) as? [Any] else { return [] }
  let list: [CheckRecord] = raw.compactMap { x in
    guard let o = x as? [String: Any], let id = o["id"] as? String, let savedAt = o["savedAt"] as? String,
          let title = o["title"] as? String, let flagged = (o["flaggedAmount"] as? NSNumber)?.doubleValue,
          let letter = o["letter"] as? String, let fs = o["findings"] as? [[String: Any]] else { return nil }
    let items = fs.compactMap { f -> CheckRecord.Item? in
      guard let issue = f["issue"] as? String, let amount = (f["amount"] as? NSNumber)?.doubleValue else { return nil }
      return CheckRecord.Item(issue: issue, amount: amount)
    }
    guard items.count == fs.count else { return nil }
    return CheckRecord(id: id, savedAt: savedAt, title: title, printedTotal: o["printedTotal"] as? String,
                       flaggedAmount: flagged, findings: items, letter: letter)
  }
  return Array(list.prefix(maxRecords))
}

public func loadHistory(from url: URL) -> [CheckRecord] { parseHistory(try? Data(contentsOf: url)) }

/// Complete file protection, like the profile. An empty list removes the file.
public func saveHistory(_ list: [CheckRecord], to url: URL) throws {
  let fm = FileManager.default
  if list.isEmpty {
    if fm.fileExists(atPath: url.path) { try fm.removeItem(at: url) }
    return
  }
  try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
  #if os(iOS)
  try encodeHistory(list).write(to: url, options: [.atomic, .completeFileProtection])
  #else
  try encodeHistory(list).write(to: url, options: [.atomic])
  #endif
}
