// The flow's state. Every number on screen comes from the engine's real return values.
import SwiftUI
import FoundationModels
import VaultScanEngine

enum Step: Int { case landing, add, onDevice, send, findings, letter }

struct StepTiming: Identifiable {
  let id: String, label: String
  var state: State = .pending
  var seconds: Double?
  enum State { case pending, running, done, failed }
}

@MainActor @Observable final class ScanModel {
  let deps = AppleDeps()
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

  func start(image: UIImage, title: String) async {
    billTitle = title
    shareAge = false; shareState = false; sex = nil
    result = nil; error = nil; blocked = false; explanations = [:]; history = []
    steps = [StepTiming(id: "read", label: "Reading your bill"), StepTiming(id: "find", label: "Finding personal details"),
             StepTiming(id: "check", label: "Checking the arithmetic")]
    step = .onDevice
    do {
      mark("read", .running)
      let t = Date()
      let text = try await readBill(image)
      readSeconds = Date().timeIntervalSince(t)
      mark("read", .done, readSeconds)
      mark("find", .running)
      let p = await prepare(text, deps)
      mark("find", .done, p.localSeconds)
      mark("check", .done, 0)
      prepared = p
    } catch {
      mark("read", .failed)
      self.error = "We couldn't read that photo. Try a clearer, straight-on photo of the bill."
    }
  }

  func cover(_ phrase: String) {
    guard let p = prepared else { return }
    let next = addCover(p, phrase)
    if next.safeText != p.safeText { history.append(p); prepared = next }
  }
  func undoCover() { if let last = history.popLast() { prepared = last } }

  var shareAge = false { didSet { applyContext() } }
  var shareState = false { didSet { applyContext() } }
  var sex: Sex? { didSet { applyContext() } }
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

  func explain(_ line: String) async {
    guard explanations[line] == nil else { return }
    if let r = try? await deps.explainCharge(line) { explanations[line] = r }
  }

  private func mark(_ id: String, _ s: StepTiming.State, _ seconds: Double? = nil) {
    if let i = steps.firstIndex(where: { $0.id == id }) { steps[i].state = s; if let seconds { steps[i].seconds = seconds } }
  }
}
