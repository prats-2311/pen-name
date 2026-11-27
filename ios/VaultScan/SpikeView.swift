// Throwaway spike: proves on-device Apple Foundation Models, Vision OCR, cloud Gemini and the
// hybrid fallback all work through Firebase AI Logic in the simulator before the real app is built.
import SwiftUI
import UIKit
import Vision
import FoundationModels
import FirebaseAILogic
import FirebaseCore

let billLines = [
  "MEMORIAL REGIONAL HEALTH SYSTEM",
  "Patient: Sarah Jenkins   DOB: 04/12/1989",
  "SSN: 942-01-8492   Insurance ID: BCBS-A89210492",
  "Address: 1428 Elm Street, Springfield, IL 62704",
  "Account #: MRH-901842-A   Billing Date: 11/04/2026",
  "",
  "CPT 99285  Emergency Dept Visit, Level 5   $2,450.00",
  "CPT 36415  Venipuncture                      $180.00",
  "TOTAL BALANCE DUE                          $2,630.00",
]

struct SpikeView: View {
  @State private var log = ""
  @State private var running = false

  var body: some View {
    NavigationStack {
      ScrollView {
        Text(log.isEmpty ? "Tap Run spike." : log)
          .font(.system(.footnote, design: .monospaced))
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding()
          .textSelection(.enabled)
      }
      .navigationTitle("VaultScan spike")
      .task { if ProcessInfo.processInfo.arguments.contains("-autorun") { await run() } }
      .toolbar { Button(running ? "Running…" : "Run spike") { Task { await run() } }.disabled(running) }
    }
  }

  func add(_ label: String, _ value: String) {
    log += "## \(label)\n\(value)\n\n"
    print("[spike] \(label): \(value)")
  }

  func run() async {
    running = true
    log = ""
    defer { running = false }
    let system = SystemLanguageModel.default
    let hasFirebase = FirebaseApp.app() != nil
    let cloud = hasFirebase ? FirebaseAI.firebaseAI(backend: .googleAI()).geminiLanguageModel(name: "gemini-3.5-flash-lite") : nil
    add("0. On-device availability", "\(system.availability)")

    // 1. Vision OCR on a rendered bill image (on device).
    var text = billLines.joined(separator: "\n")
    let t0 = Date()
    if let ocr = try? await recognize(renderBill()) {
      text = ocr
      add("1. Vision OCR (\(ms(t0)) ms)", ocr)
    } else {
      add("1. Vision OCR FAILED", "using source text")
    }

    // 2. Only on-device: Apple Foundation Models finds personal details.
    do {
      let t = Date()
      let session = LanguageModelSession(model: system)
      let r = try await session.respond(to:
        "List every personal detail that identifies the patient in this medical bill (name, date of birth, SSN, insurance ID, address, account number). One per line as TYPE: value. Nothing else.\n\n\(text)")
      add("2. Only on-device, Apple Foundation Models (\(ms(t)) ms)", r.content)
    } catch { add("2. Only on-device FAILED", "\(error)") }

    // 3. Only in cloud: Gemini through Firebase AI Logic, tokens only.
    do {
      let t = Date()
      guard let cloud else { throw CocoaError(.featureUnsupported) }
      let session = LanguageModelSession(model: cloud)
      let r = try await session.respond(to: "In one sentence, is anything odd about these charges?\nCPT 99285 Emergency Dept Visit, Level 5 $2,450.00\nCPT 36415 Venipuncture $180.00")
      add("3. Only in cloud, Gemini via Firebase (\(ms(t)) ms)", r.content)
    } catch { add("3. Only in cloud FAILED", "\(error)") }

    // 4. Prefer on-device, fall back to cloud.
    do {
      let t = Date()
      let onDevice = system.isAvailable
      guard onDevice || cloud != nil else { throw CocoaError(.featureUnsupported) }
      let session = onDevice ? LanguageModelSession(model: system) : LanguageModelSession(model: cloud!)
      let r = try await session.respond(to: "In two plain sentences, what is CPT 36415 Venipuncture on a medical bill?")
      add("4. Prefer on-device -> \(onDevice ? "on device" : "cloud") (\(ms(t)) ms)", r.content)
    } catch { add("4. Prefer on-device FAILED", "\(error)") }
  }
}

func ms(_ since: Date) -> Int { Int(Date().timeIntervalSince(since) * 1000) }

func renderBill() -> UIImage {
  let size = CGSize(width: 900, height: 420)
  return UIGraphicsImageRenderer(size: size).image { ctx in
    UIColor.white.setFill()
    ctx.fill(CGRect(origin: .zero, size: size))
    let attrs: [NSAttributedString.Key: Any] = [.font: UIFont.monospacedSystemFont(ofSize: 20, weight: .regular), .foregroundColor: UIColor.black]
    for (i, line) in billLines.enumerated() {
      (line as NSString).draw(at: CGPoint(x: 24, y: 24 + CGFloat(i) * 40), withAttributes: attrs)
    }
  }
}

func recognize(_ image: UIImage) async throws -> String {
  guard let cg = image.cgImage else { throw CocoaError(.fileReadCorruptFile) }
  return try await withCheckedThrowingContinuation { cont in
    let request = VNRecognizeTextRequest { req, err in
      if let err { return cont.resume(throwing: err) }
      let lines = (req.results as? [VNRecognizedTextObservation])?.compactMap { $0.topCandidates(1).first?.string } ?? []
      cont.resume(returning: lines.joined(separator: "\n"))
    }
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    do { try VNImageRequestHandler(cgImage: cg).perform([request]) } catch { cont.resume(throwing: error) }
  }
}
