// The flow's state. Every number on screen comes from the engine's real return values.
import SwiftUI
import PDFKit
import FoundationModels
import PenNameEngine

enum Step: Int {
  case landing, add, onDevice, send, findings, letter
  case shareAdd, shareCovered, shareCopy, shareReply, profile, pastChecks

  /// What the header says, e.g. "Step 3 of 5" or "Safe copy · 2 of 4".
  var label: String {
    switch self {
    case .landing: ""
    case .add, .onDevice, .send, .findings, .letter: "Step \(rawValue) of 5"
    case .shareAdd, .shareCovered, .shareCopy, .shareReply: "Safe copy · \(rawValue - Step.shareAdd.rawValue + 1) of 4"
    case .profile: "Your privacy profile"
    case .pastChecks: "Your past checks"
    }
  }
  var isShare: Bool { [.shareAdd, .shareCovered, .shareCopy, .shareReply].contains(self) }
}

struct StepTiming: Identifiable {
  let id: String, label: String
  var state: State = .pending
  var seconds: Double?
  enum State { case pending, running, done, failed }
}

@MainActor @Observable final class ScanModel {
  let deps = AppleDeps()
  let profiles: ProfileModel
  let share: ShareModel
  let pastChecks = PastChecksModel()
  /// The saved record for this run, so "Keep it" never saves the same check twice.
  var savedCheckId: String?
  var billTotal: String?
  func keepCheck() {
    guard savedCheckId == nil, let r = result, let p = prepared else { return }
    let record = makeRecord(title: billTitle, printedTotal: billTotal, findings: r.findings, letter: r.letter, tokenMap: p.tokenMap)
    pastChecks.keep(record)
    savedCheckId = record.id
  }
  var modelSource: ModelSource = .default
  var auditModelName = Models.defaults["cloud_model"]!
  func loadModels() async {
    await Models.shared.load()
    modelSource = await Models.shared.source
    auditModelName = await Models.shared.audit
    #if DEBUG
    print("[config] source=\(modelSource) audit=\(auditModelName)")
    #endif
  }
  /// Where the profile screen's back arrow returns to.
  var profileReturn: Step = .landing

  init() {
    profiles = ProfileModel()
    share = ShareModel(deps: deps, profiles: profiles)
  }
  var step: Step = .landing
  var billTitle = ""
  var steps: [StepTiming] = []
  var readSeconds: Double?
  var prepared: Prepared?
  var history: [Prepared] = []
  var result: ScanResult?
  var sending = false
  var error: String?
  var blocked = false
  var explanations: [String: (text: String, onDevice: Bool)] = [:]
  var onDeviceAvailable: Bool { SystemLanguageModel.default.isAvailable }

  var sentSummary: String? { result.map { "Sent to Google: \($0.sentChars) characters, no personal details" } }

  func reset() { step = .landing; prepared = nil; history = []; result = nil; error = nil; blocked = false; explanations = [:] }

  func start(image: UIImage, title: String, total: String? = nil) async {
    await start(title: title, total: total, failure: "We couldn't read that photo. Try a clearer, straight-on photo of the bill.") { try await readBill(image) }
  }

  /// A PDF bill: its text layer is read on the phone with PDFKit; a scan with no text is read like a photo.
  func start(pdf url: URL) async {
    let scoped = url.startAccessingSecurityScopedResource()
    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
    let doc = PDFDocument(url: url)
    if let doc, let text = pdfBillText(doc) {
      await start(title: "Your bill (PDF)", total: nil, failure: "") { text }
    } else if let page = doc?.page(at: 0) {
      let bounds = page.bounds(for: .mediaBox)
      let scale = 2000 / max(bounds.width, bounds.height, 1)
      await start(image: page.thumbnail(of: CGSize(width: bounds.width * scale, height: bounds.height * scale), for: .mediaBox), title: "Your bill (PDF)")
    } else {
      await start(title: "Your bill (PDF)", total: nil, failure: "We couldn't open this PDF. Try a screenshot or photo of the bill instead.") { throw CocoaError(.fileReadCorruptFile) }
    }
  }

  private func start(title: String, total: String?, failure: String, read: () async throws -> String) async {
    billTitle = title; billTotal = total; savedCheckId = nil
    shareAge = false; shareState = false; sex = nil
    result = nil; error = nil; blocked = false; explanations = [:]; history = []
    lang = "en"; letterLang = "en"; translatedFindings = [:]; translatedLetters = [:]; translateError = nil
    steps = [StepTiming(id: "read", label: "Reading your bill"), StepTiming(id: "find", label: "Finding personal details"),
             StepTiming(id: "check", label: "Checking the charges")]
    step = .onDevice
    do {
      mark("read", .running)
      let t = Date()
      let text = try await read()
      readSeconds = Date().timeIntervalSince(t)
      mark("read", .done, readSeconds)
      mark("find", .running)
      let p = await prepare(text, deps, profile: profiles.profile)
      mark("find", .done, p.localSeconds)
      mark("check", .done, 0)
      prepared = p
      // Start from the choices remembered in the privacy profile (off unless the person saved them).
      let saved = profiles.profile
      shareAge = saved.shareAge; shareState = saved.shareState; sex = saved.shareSex
    } catch {
      mark("read", .failed)
      self.error = failure
    }
  }

  func cover(_ phrase: String) {
    guard let p = prepared else { return }
    let next = addCover(p, phrase)
    if next.safeText != p.safeText { history.append(p); prepared = next }
  }
  func undoCover() { if let last = history.popLast() { prepared = last } }
  /// Uncover for this bill only; the engine refuses IDs and contact details.
  func showThisTime(_ value: String) {
    guard let p = prepared else { return }
    let next = uncover(p, value)
    if next.safeText != p.safeText { history.append(p); prepared = next }
  }

  var shareAge = false { didSet { applyContext() } }
  var shareState = false { didSet { applyContext() } }
  var sex: Sex? { didSet { applyContext() } }
  var sharingMatchesProfile: Bool {
    let p = profiles.profile
    return p.shareAge == shareAge && p.shareState == shareState && p.shareSex == sex
  }
  func rememberSharing() { profiles.setSharing(age: shareAge, state: shareState, sex: sex) }
  /// The person corrects the age; false if it's out of range.
  func correctAge(_ n: Int) -> Bool {
    guard let p = prepared, let next = try? withAge(p, n) else { return false }
    prepared = next
    return true
  }

  private func applyContext() {
    guard let p = prepared else { return }
    prepared = setContext(p, ContextChoices(age: shareAge, state: shareState, sex: sex != nil), sex: sex)
  }

  func sendForReview() async {
    guard let p = prepared else { return }
    sending = true; error = nil; blocked = false
    defer { sending = false }
    do {
      result = try await send(p, deps)
      step = .findings
    } catch is LeakError {
      blocked = true
    } catch {
      self.error = "The review didn't finish. Your bill is still covered and nothing personal was sent. Try again."
    }
  }

  // Translation: the findings, and a copy of the letter to read. The letter that is copied or shared stays English.
  var lang = "en"
  var letterLang = "en"
  var translatedFindings: [String: (items: [(issue: String, reason: String)], onDevice: Bool)] = [:]
  var translatedLetters: [String: (text: String, onDevice: Bool)] = [:]
  var translating = false
  var translateError: String?
  func translate(to code: String) async {
    lang = code; letterLang = code; translateError = nil
    guard code != "en", translatedFindings[code] == nil, let r = result, let p = prepared else { return }
    translating = true; defer { translating = false }
    let d = deps
    do { translatedFindings[code] = try await translateFindings(r.findings, lang: code, tokenMap: p.tokenMap) { try await d.translateAsk($0, $1) } }
    catch { translateError = "We couldn't translate these reliably, so we're showing them in English."; lang = "en" }
  }
  func translateLetterCopy(to code: String) async {
    letterLang = code; translateError = nil
    guard code != "en", translatedLetters[code] == nil, let r = result, let p = prepared else { return }
    translating = true; defer { translating = false }
    let d = deps
    do { translatedLetters[code] = try await translateLetter(r.letter, lang: code, tokenMap: p.tokenMap) { try await d.translateAsk($0, $1) } }
    catch { translateError = "We couldn't translate your letter reliably, so we're showing it in English."; letterLang = "en" }
  }

  func explain(_ line: String) async {
    guard explanations[line] == nil else { return }
    if let r = try? await deps.explainCharge(line) { explanations[line] = r }
  }

  private func mark(_ id: String, _ s: StepTiming.State, _ seconds: Double? = nil) {
    if let i = steps.firstIndex(where: { $0.id == id }) { steps[i].state = s; if let seconds { steps[i].seconds = seconds } }
  }
}
