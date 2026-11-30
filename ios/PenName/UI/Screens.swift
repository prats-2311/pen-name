import SwiftUI
import PhotosUI
import UniformTypeIdentifiers
import PenNameEngine

struct RootView: View {
  @State private var model = ScanModel()
  @State private var showReceipt = false
  var body: some View {
    VStack(spacing: 0) {
      if model.step != .landing { Header(model: model) }
      // Each step starts at its top, not at the scroll position the previous step was left at.
      ScrollViewReader { proxy in
      ScrollView {
        Color.clear.frame(height: 0).id("top")
        Group {
          switch model.step {
          case .landing: LandingView(model: model)
          case .add: AddBillView(model: model)
          case .onDevice: OnDeviceView(model: model)
          case .send: SendView(model: model)
          case .findings: FindingsView(model: model, showReceipt: $showReceipt)
          case .letter: LetterView(model: model, showReceipt: $showReceipt)
          case .shareAdd: ShareAddView(model: model, share: model.share)
          case .shareCovered: ShareCoveredView(model: model, share: model.share)
          case .shareCopy: ShareCopyView(model: model)
          case .shareReply: ShareReplyView(share: model.share)
          case .profile: ProfileView(profiles: model.profiles)
          case .pastChecks: PastChecksView(checks: model.pastChecks)
          }
        }
        .padding(.horizontal, 24).padding(.vertical, 20)
        .frame(maxWidth: 640)
        .frame(maxWidth: .infinity)
      }
      .onChange(of: model.step) { proxy.scrollTo("top", anchor: .top) }
      }
    }
    .background(Color.ground.ignoresSafeArea())
    .foregroundStyle(Color.ink)
    .sheet(isPresented: $showReceipt) { ReceiptView(model: model).presentationDetents([.medium, .large]) }
    .animation(.easeOut(duration: 0.25), value: model.step)
    .task { await model.loadModels() }
    #if DEBUG
    .task { await autoflow() }
    #endif
  }

  #if DEBUG
  /// Launch with `-autoflow er` (or xray/lab) to walk the real flow unattended, for screenshots and checks.
  private func autoflow() async {
    let args = ProcessInfo.processInfo.arguments
    if let i = args.firstIndex(of: "-eval"), args.indices.contains(i + 1) { await runEval(args[i + 1]); return }
    if let i = args.firstIndex(of: "-photoeval"), args.indices.contains(i + 1) { await runPhotoEval(args[i + 1]); return }
    // `-pdf <path>` opens a PDF bill the way the PDF button does (checks the PDF path in the simulator).
    if let i = args.firstIndex(of: "-pdf"), args.indices.contains(i + 1) { await model.start(pdf: URL(fileURLWithPath: args[i + 1])); print("[pdf] title=\(model.billTitle) safe=\((model.prepared?.safeText ?? model.error ?? "-").debugDescription)"); return }
    if args.contains("-profile") { model.step = .profile; return }
    // `-shareflow add|covered|copy|reply` walks the safe-copy path with the sample bill and insurance letter.
    if let i = args.firstIndex(of: "-shareflow"), args.indices.contains(i + 1) {
      let stop = args[i + 1]
      model.step = .shareAdd
      model.share.addSamples()
      guard stop != "add" else { return }
      await model.share.coverAll()
      model.step = .shareCovered
      let b = model.share.bundle
      print("[share] docs=\(b?.docs.count ?? 0) covered=\(b?.tokenMap.count ?? 0) engine=\(b?.localEngine.rawValue ?? "-") acrossDocs=\(model.share.coveredAcrossDocs)")
      guard stop != "covered" else { return }
      model.step = .shareCopy
      print("[share] safeCopy:\n\(model.share.safeCopy.text ?? "BLOCKED \(model.share.safeCopy.blocked ?? "")")")
      guard stop != "copy" else { return }
      model.share.reply = "Dear [person_name_1], about member \\[INSURANCE\\_ID\\_1\\] and [PERSON_NAME_9]."
      model.share.fillIn()
      model.step = .shareReply
      print("[share] restored=\(model.share.restored?.restored ?? -1) unknown=\(model.share.restored?.unknown ?? []) text=\(model.share.restored?.text ?? "")")
      return
    }
    guard let i = args.firstIndex(of: "-autoflow"), args.indices.contains(i + 1),
          let bill = sampleBills.first(where: { $0.id == args[i + 1] }) else { return }
    let stopAt = args.firstIndex(of: "-stopAt").flatMap { args.indices.contains($0 + 1) ? Int(args[$0 + 1]) : nil } ?? 5
    model.step = .add
    await model.start(image: bill.image, title: bill.title, total: bill.subtitle.components(separatedBy: " · ").last)
    print("[flow] prepared engine=\(model.prepared?.localEngine.rawValue ?? "-") covered=\(model.prepared?.detections.count ?? 0) deviceFindings=\(model.prepared?.deviceFindings.count ?? 0) error=\(model.error ?? "none")")
    print("[flow] safeText:\n\(model.prepared?.safeText ?? "")")
    guard stopAt >= 3 else { return }
    model.step = .send
    if args.contains("-shareAge") { model.shareAge = true; model.shareState = true }
    print("[flow] outgoing:\n\(model.prepared?.outgoing ?? "")")
    print("[flow] deviceFindings=\(model.prepared?.deviceFindings.map(\.issue) ?? [])")
    guard stopAt >= 4 else { return }
    await model.sendForReview()
    print("[flow] result model=\(model.result?.model ?? "-") findings=\(model.result?.findings.count ?? 0) error=\(model.error ?? "none") blocked=\(model.blocked)")
    for f in model.result?.findings ?? [] { print("[flow] finding [\(f.source.rawValue)] \(f.issue) | \(f.line) | \(f.amount)") }
    print("[flow] safeLetter:\n\(model.result?.safeLetter ?? "")")
    print("[flow] tokenMap: \(model.prepared?.tokenMap ?? [:])")
    print("[flow] letter:\n\(model.result?.letter ?? "")")
    if stopAt >= 5 { model.step = .letter }
    // `-translate es` translates the findings and a copy of the letter, then shows the findings.
    if let i = args.firstIndex(of: "-translate"), args.indices.contains(i + 1) {
      await model.translate(to: args[i + 1])
      await model.translateLetterCopy(to: args[i + 1])
      let t = model.translatedFindings[args[i + 1]]
      print("[flow] translate onDevice=\(t?.onDevice ?? false) items=\(t?.items.map(\.issue) ?? []) error=\(model.translateError ?? "none")")
      print("[flow] letterCopy onDevice=\(model.translatedLetters[args[i + 1]]?.onDevice ?? false) hasName=\(model.translatedLetters[args[i + 1]]?.text.contains("Maria Alvarez") ?? false)")
      print("[flow] letterCopyText:\n\(model.translatedLetters[args[i + 1]]?.text ?? "-")")
      model.step = .findings
    }
    // `-keepcheck` presses "Keep it" and opens Your past checks.
    if args.contains("-keepcheck") {
      model.keepCheck(); model.keepCheck()
      print("[flow] pastChecks=\(model.pastChecks.list.count) savedLetterHasSSN=\(model.pastChecks.list.first?.letter.contains("914-00-2817") ?? false)")
      model.step = .pastChecks
    }
  }

  /// Runs the on-device half (rules + Apple Foundation Models) over the shared eval bills. Never calls the cloud.
  private func runEval(_ set: String) async {
    struct Bill: Decodable { let id: String; let text: String }
    guard let url = Bundle.main.url(forResource: "bills-\(set)", withExtension: "json"),
          let bills = try? JSONDecoder().decode([Bill].self, from: Data(contentsOf: url)) else { print("[eval] missing data"); return }
    for b in bills {
      let p = await prepare(b.text, model.deps)
      let row: [String: Any] = ["id": b.id, "safeText": p.safeText, "localEngine": p.localEngine.rawValue,
                                "localError": p.localError ?? NSNull(), "localMs": Int(p.localSeconds * 1000)]
      if let data = try? JSONSerialization.data(withJSONObject: row), let line = String(data: data, encoding: .utf8) { print("[eval] \(line)") }
    }
    print("[eval-done]")
  }

  /// The full photo path on the phone: Apple Vision reads each eval photo, then the on-device engine covers the details.
  /// `dir` is the repo's eval/photos folder (the simulator can read it from the Mac). Never calls the cloud.
  private func runPhotoEval(_ dir: String) async {
    struct Entry: Decodable { let id: String; let file: String }
    guard let data = FileManager.default.contents(atPath: dir + "/manifest.json"),
          let entries = try? JSONDecoder().decode([Entry].self, from: data) else { print("[photo] missing manifest"); return }
    for e in entries {
      let t0 = Date()
      var row: [String: Any] = ["id": e.id]
      if let img = UIImage(contentsOfFile: dir + "/" + e.file) {
        do {
          let text = try await readBill(img)
          let p = await prepare(text, model.deps)
          row["transcript"] = text; row["safeText"] = p.safeText
        } catch { row["error"] = "\(error)" }
      } else { row["error"] = "could not open image" }
      row["readMs"] = Int(Date().timeIntervalSince(t0) * 1000)
      if let d = try? JSONSerialization.data(withJSONObject: row), let line = String(data: d, encoding: .utf8) { print("[photo] \(line)") }
    }
    print("[photo-done]")
  }
  #endif
}

struct Header: View {
  let model: ScanModel
  var body: some View {
    VStack(spacing: 8) {
      HStack {
        Button { back() } label: { Image(systemName: "arrow.left").font(.system(size: 20, weight: .semibold)) }
          .accessibilityLabel("Back").disabled(model.step == .findings || model.step == .letter ? false : model.sending)
        Text("Pen Name").font(.atkinson(18, .bold))
        Spacer()
        Text(model.step.label).font(.atkinson(15, .bold)).foregroundStyle(Color.ink3)
      }
      HStack {
        if model.step == .pastChecks {
          StatusChip(text: "Saved on this phone only", icon: "lock.fill", fg: .coveredInk, bg: .coveredTint)
        } else if model.step.isShare || model.step == .profile {
          StatusChip(text: "Pen Name sends nothing on this path", icon: "lock.fill", fg: .coveredInk, bg: .coveredTint)
        } else if model.sending {
          StatusChip(text: "Sending to Google, no personal details", icon: "lock.fill", fg: .coveredInk, bg: .coveredTint)
        } else if let sent = model.sentSummary {
          StatusChip(text: sent, icon: "checkmark.shield.fill", fg: .vaultInk, bg: .vaultTint)
        } else {
          StatusChip(text: "Nothing sent yet", icon: "lock.fill", fg: .coveredInk, bg: .coveredTint)
        }
        Spacer()
      }
    }
    .padding(.horizontal, 24).padding(.vertical, 12).background(Color.ground)
    .overlay(alignment: .bottom) { Divider() }
  }
  func back() {
    switch model.step {
    case .add: model.step = .landing
    case .onDevice, .send: model.step = model.step == .send ? .onDevice : .add
    case .findings: model.step = .send
    case .letter: model.step = .findings
    case .shareAdd: model.step = .landing
    case .shareCovered: model.step = .shareAdd
    case .shareCopy: model.step = .shareCovered
    case .shareReply: model.step = .shareCopy
    case .profile: model.step = model.profileReturn
    case .pastChecks: model.step = .landing
    case .landing: break
    }
  }
}

// MARK: Landing

struct FeatureCard: View {
  let title: String, text: String
  var note: String? = nil
  var body: some View {
    Panel {
      Text(title).font(.atkinson(19, .bold))
      Text(text).font(.small).foregroundStyle(Color.ink2)
      if let note { Text(note).font(.atkinson(16, .bold)).foregroundStyle(Color.coveredInk) }
    }
  }
}

struct LandingView: View {
  let model: ScanModel
  var body: some View {
    VStack(alignment: .leading, spacing: 22) {
      Label("Pen Name", systemImage: "checkmark.shield.fill").font(.atkinson(20, .bold)).foregroundStyle(Color.vault)
      Text("Check your medical bill for errors, without giving away who you are.").font(.display)
      Text("Your phone covers your personal details. Google only sees the charges.").font(.bodyLarge).foregroundStyle(Color.ink2)
      ComparisonCard()
      Button("Check a bill") { model.step = .add }.buttonStyle(PrimaryButton())
      Button("Get a safe copy for ChatGPT or Gemini") { model.share.reset(); model.step = .shareAdd }.buttonStyle(SecondaryButton())
      Text("Audit it here, or take the safe copy to any AI you already use. The safe copy works on any document, not only medical bills: a lease, a bank letter, a job offer, an insurance policy.").font(.small).foregroundStyle(Color.ink2)
      Button("Your privacy profile") { model.profileReturn = .landing; model.step = .profile }.font(.atkinson(16)).underline()
      if !model.pastChecks.list.isEmpty {
        Button("Your past checks (\(model.pastChecks.list.count))") { model.step = .pastChecks }.font(.atkinson(16)).underline()
      }
      HStack(alignment: .top, spacing: 10) {
        Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.covered)
        Text("On 15 bill layouts it had never seen, the on-device step covered 120 of 120 personal details, on iPhone (Apple's model) and on Chrome (Gemini Nano).").font(.small)
      }
      .padding(14).background(RoundedRectangle(cornerRadius: 14).fill(Color.coveredTint))
      Text("Better answers, still private").font(.section)
      FeatureCard(title: "Share a little, not who you are",
                  text: "Some billing errors depend on who the patient is. You can share your age instead of your full birth date, your state instead of your address, and your sex only if you choose. That's enough to catch a screening that should have been free.",
                  note: "Each one is off until you turn it on.")
      FeatureCard(title: "Your phone double-checks",
                  text: "Before anything is sent, your phone looks for codes billed twice, totals that don't add up, and screenings that are usually free at your age. What it finds goes into your letter.")
      FeatureCard(title: "See what Google saw",
                  text: "Compare your letter with the version Google wrote, which only has stand-ins like [PERSON_NAME_1]. A receipt shows every step, where it ran and how long it took.")
      Text("Medical bill checker. Not legal or medical advice.").font(.small).foregroundStyle(Color.ink3)
    }
  }
}

struct ComparisonCard: View {
  // The same Maria, details and charges as the web landing card (src/screens/Landing.tsx), adding up to $4,812.
  static let charges: [(String, String)] = [("CPT 99285 ER Visit", "$2,450.00"), ("CPT 99285 ER Review", "$1,850.00"),
                                            ("CPT 80053 Blood Panel", "$420.00"), ("RX 00045 Acetaminophen", "$92.00")]
  var body: some View {
    HStack(alignment: .top, spacing: 10) {
      side(title: "Your bill (stays here)", icon: "doc.text",
           rows: [("Patient", "Maria Alvarez"), ("DOB", "06/14/1982"), ("SSN", "914-00-2817"), ("Insurance", "AET-441092")],
           tint: .cautionTint, fg: .cautionInk, shared: false)
      side(title: "What Google sees", icon: "lock.fill",
           rows: [("Patient", "Name 1"), ("DOB", "Date of birth 1"), ("SSN", "SSN 1"), ("Insurance", "Insurance ID 1")],
           tint: .coveredTint, fg: .coveredInk, shared: true)
    }
  }
  func side(title: String, icon: String, rows: [(String, String)], tint: Color, fg: Color, shared: Bool) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Label(title, systemImage: icon).font(.atkinson(14, .bold))
      Divider()
      ForEach(rows, id: \.0) { r in
        VStack(alignment: .leading, spacing: 2) {
          Text(r.0).font(.atkinson(13)).foregroundStyle(Color.ink3)
          Text(r.1).font(.atkinson(14, .bold)).foregroundStyle(fg).padding(.horizontal, 6).padding(.vertical, 2).background(Capsule().fill(tint))
        }
      }
      if shared {
        VStack(alignment: .leading, spacing: 2) {
          Text("Age 44 · Texas").font(.atkinson(13, .bold)).foregroundStyle(Color.coveredInk)
          Text("Instead of birth date and address, only if you share them").font(.atkinson(12)).foregroundStyle(Color.ink2)
        }
        .padding(8).frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.covered, style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
      }
      Divider()
      ForEach(Self.charges, id: \.0) { c in
        VStack(alignment: .leading, spacing: 0) {
          Text(c.0).font(.atkinson(12)).foregroundStyle(Color.ink2)
          Text(c.1).font(.atkinson(13, .bold))
        }
      }
      Divider()
      HStack { Text("Total").font(.atkinson(13, .bold)); Spacer(); Text("$4,812.00").font(.atkinson(13, .bold)) }
    }
    .padding(12).frame(maxWidth: .infinity, alignment: .leading)
    .background(RoundedRectangle(cornerRadius: 16).fill(Color.surface)).overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.line))
  }
}

// MARK: 1. Add your bill

struct AddBillView: View {
  let model: ScanModel
  @State private var pick: PhotosPickerItem?
  @State private var choosingPdf = false
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      Text("Add your bill").font(.screenTitle)
      Text("Your phone reads it. Nothing is sent until you check what we'll send.").font(.bodyLarge).foregroundStyle(Color.ink2)
      PhotosPicker(selection: $pick, matching: .images) {
        Label("Choose a photo of your bill", systemImage: "photo.on.rectangle").font(.atkinson(18, .bold)).foregroundStyle(.white)
          .frame(maxWidth: .infinity, minHeight: 58).background(RoundedRectangle(cornerRadius: 14).fill(Color.vault))
      }
      .onChange(of: pick) { _, item in
        Task {
          if let data = try? await item?.loadTransferable(type: Data.self), let img = UIImage(data: data) { await model.start(image: img, title: "Your bill") }
        }
      }
      Button { choosingPdf = true } label: {
        Label("Choose a PDF of your bill", systemImage: "doc.richtext").font(.atkinson(18, .bold)).foregroundStyle(Color.ink)
          .frame(maxWidth: .infinity, minHeight: 58).background(RoundedRectangle(cornerRadius: 14).stroke(Color.ink, lineWidth: 2))
      }
      .fileImporter(isPresented: $choosingPdf, allowedContentTypes: [.pdf]) { picked in
        if case .success(let url) = picked { Task { await model.start(pdf: url) } }
      }
      Text("Or try a sample bill").font(.section).padding(.top, 8)
      ForEach(sampleBills) { bill in
        Button { Task { await model.start(image: bill.image, title: bill.title, total: bill.subtitle.components(separatedBy: " · ").last) } } label: {
          HStack {
            Image(systemName: "doc.text.fill").font(.system(size: 22)).foregroundStyle(Color.vault)
            VStack(alignment: .leading, spacing: 2) {
              Text(bill.title).font(.atkinson(17, .bold))
              Text(bill.subtitle).font(.small).foregroundStyle(Color.ink3)
            }
            Spacer()
            Image(systemName: "chevron.right").foregroundStyle(Color.ink3)
          }
          .padding(16).background(RoundedRectangle(cornerRadius: 14).fill(Color.surface)).overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.line))
        }
        .buttonStyle(.plain)
      }
      Text("These are fictional people. Photos and PDFs are read on your phone.").font(.small).foregroundStyle(Color.ink3)
    }
  }
}

// MARK: 2. On your device

struct OnDeviceView: View {
  let model: ScanModel
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      Text("Covering your personal details on this phone").font(.screenTitle)
      Text("Everything below stays on your phone. Nothing has been sent.").font(.bodyLarge).foregroundStyle(Color.ink2)
      ForEach(model.steps) { s in
        HStack {
          switch s.state {
          case .done: Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.covered)
          case .running: ProgressView()
          case .failed: Image(systemName: "xmark.octagon.fill").foregroundStyle(Color.blocked)
          case .pending: Image(systemName: "circle").foregroundStyle(Color.ink3)
          }
          Text(s.label).font(.atkinson(17, .bold)).foregroundStyle(s.state == .done ? Color.coveredInk : Color.ink)
          Spacer()
          Text(s.state == .done ? (s.seconds.map { String(format: "%.1f s", $0) } ?? "Done") : s.state == .running ? "Working" : "").font(.small).foregroundStyle(Color.ink3).monospacedDigit()
        }
        .padding(14).background(RoundedRectangle(cornerRadius: 14).fill(Color.surface)).overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.line))
        .accessibilityElement(children: .combine)
      }
      if let error = model.error { Notice(text: error, icon: "exclamationmark.triangle.fill", fg: .blockedInk, bg: .blockedTint) }
      if let p = model.prepared {
        let profileCount = p.detections.filter { $0.source == .profile }.count
        if profileCount > 0 { Text("\(profileCount) item\(profileCount == 1 ? "" : "s") covered from your profile.").font(.small).foregroundStyle(Color.ink2) }
        CoveredList(tokenMap: p.tokenMap, detections: p.detections, profiles: model.profiles, onShowThisTime: { model.showThisTime($0) })
        if p.localEngine == .rules {
          Notice(text: model.onDeviceAvailable
                 ? "Apple's on-device model couldn't run just now, so Pen Name used its built-in rules only. Nothing has been sent. Check the next screen carefully."
                 : "This phone can't run Apple's on-device model (turn on Apple Intelligence in Settings), so Pen Name used its built-in rules only. Nothing has been sent.",
                 icon: "info.circle.fill", fg: .cautionInk, bg: .cautionTint)
        }
        Button("Review what will be sent") { model.step = .send }.buttonStyle(PrimaryButton())
      }
    }
  }
  func sourceLabel(_ s: DetectionSource) -> String {
    switch s { case .rules: "Rules"; case .model: "Apple model"; case .both: "Both"; case .person: "You"; case .profile: "Your profile" }
  }
}

struct Notice: View {
  let text: String, icon: String, fg: Color, bg: Color
  var body: some View {
    HStack(alignment: .top, spacing: 10) { Image(systemName: icon); Text(text).font(.small) }
      .foregroundStyle(fg).padding(14).frame(maxWidth: .infinity, alignment: .leading)
      .background(RoundedRectangle(cornerRadius: 14).fill(bg))
  }
}

// MARK: 3. What we'll send

struct SendView: View {
  @Bindable var model: ScanModel
  @State private var selected: Set<Int> = []
  @State private var typed = ""
  @State private var exact = false
  @State private var lastCovered: String?
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      Text("What we'll send to Google").font(.screenTitle)
      Text("Read every word. Nothing leaves your phone until you tap Send for review.").font(.bodyLarge).foregroundStyle(Color.ink2)
      if let p = model.prepared {
        Panel {
          HStack {
            Text(exact ? "Exact text" : "Tap any word to cover it").font(.atkinson(15, .bold)).foregroundStyle(Color.ink3)
            Spacer()
            Toggle("Show exact text", isOn: $exact).labelsHidden().accessibilityLabel("Show exact text")
            Text("Exact text").font(.atkinson(14)).foregroundStyle(Color.ink3)
          }
          if exact {
            Text(p.outgoing).font(.mono).textSelection(.enabled)
          } else {
            let line = contextLine(p.context, p.contextOn)
            if !line.isEmpty { Text(line).font(.atkinson(15, .bold)).foregroundStyle(Color.vaultInk) }
            WordView(text: p.safeText, selected: $selected)
          }
        }
        if !selected.isEmpty {
          Button("Cover \"\(phrase(p.safeText))\"") { let ph = phrase(p.safeText); model.cover(ph); lastCovered = ph; selected = [] }.buttonStyle(SecondaryButton())
        }
        if let last = lastCovered, !model.profiles.profile.alwaysCover.contains(where: { $0.caseInsensitiveCompare(last) == .orderedSame }) {
          Button("Always cover \"\(last)\" on future bills") { model.profiles.remember(last, .always) }.font(.atkinson(16)).underline()
        }
        if model.profiles.showFirstSaveNotice { FirstSaveNotice() }
        Panel {
          Text("Is anything else private?").font(.section)
          HStack {
            TextField("Type a word or name to cover", text: $typed).font(.bodyText).textInputAutocapitalization(.never)
              .padding(12).background(RoundedRectangle(cornerRadius: 14).stroke(Color.lineStrong))
            Button("Cover") { model.cover(typed); lastCovered = typed; typed = "" }.font(.atkinson(17, .bold)).disabled(typed.isEmpty)
          }
          if !model.history.isEmpty { Button("Undo last cover") { model.undoCover() }.font(.atkinson(16)).underline() }
        }
        ContextPanel(model: model, context: p.context)
        Notice(text: "We will send \(p.outgoing.count) characters to Google Gemini. Your name, SSN, address, date of birth and IDs are not in it.", icon: "lock.fill", fg: .coveredInk, bg: .coveredTint)
        if model.blocked {
          Notice(text: "Pen Name stopped itself: something private was still in the text. Cover it above, then try again.", icon: "hand.raised.fill", fg: .blockedInk, bg: .blockedTint)
        }
        if let e = model.error { Notice(text: e, icon: "exclamationmark.triangle.fill", fg: .blockedInk, bg: .blockedTint) }
        Button { Task { await model.sendForReview() } } label: {
          if model.sending { HStack { ProgressView().tint(.white); Text("Gemini is reviewing the charges…") } } else { Text("Send for review") }
        }
        .buttonStyle(PrimaryButton()).disabled(model.sending)
      }
    }
  }
  func phrase(_ text: String) -> String {
    let words = text.split(whereSeparator: \.isWhitespace).map(String.init)
    return selected.sorted().compactMap { words.indices.contains($0) ? words[$0] : nil }.joined(separator: " ")
      .trimmingCharacters(in: CharacterSet(charactersIn: ",.;:"))
  }
}

/// "Translate, don't just hide": the person chooses which non-identifying facts help the review.
struct ContextPanel: View {
  @Bindable var model: ScanModel
  let context: PatientContext
  @State private var justSaved = false
  @State private var editingAge = false
  @State private var ageText = ""
  @State private var ageError: String?
  var body: some View {
    if context.age != nil || context.state != nil {
      Panel {
        Text("Shared to improve the review").font(.section)
        Text("Off unless you switch it on. Your date of birth and address stay on your phone.").font(.small).foregroundStyle(Color.ink3)
        if let age = context.age {
          Toggle(isOn: $model.shareAge) {
            VStack(alignment: .leading, spacing: 2) {
              Text("Age: \(age.description)").font(.atkinson(17, .bold))
              Text("Worked out on your phone. Helps spot screenings that are usually free at your age.").font(.small).foregroundStyle(Color.ink2)
            }
          }
          .tint(.vault)
          if context.ageCorrected {
            Text("You changed this to \(age.description).").font(.small).foregroundStyle(Color.ink2)
          } else if let from = context.ageFrom {
            Text(from.onLabel == "today"
                 ? "From birth date \(from.birthDate) and today's date. Only the age is sent."
                 : "From birth date \(from.birthDate) and \(from.onLabel) \(from.onDate). Only the age is sent.")
              .font(.small).foregroundStyle(Color.ink3)
          }
          if editingAge {
            HStack {
              TextField("Age", text: $ageText).keyboardType(.numberPad).font(.bodyText)
                .padding(10).background(RoundedRectangle(cornerRadius: 12).stroke(Color.lineStrong)).frame(maxWidth: 120)
              Button("Save") {
                if let n = Int(ageText.trimmingCharacters(in: .whitespaces)), model.correctAge(n) { editingAge = false; ageError = nil }
                else { ageError = "Enter an age between 0 and 129." }
              }.font(.atkinson(16, .bold))
              Button("Cancel") { editingAge = false; ageError = nil }.font(.atkinson(16))
            }
            if let ageError { Text(ageError).font(.small).foregroundStyle(Color.blockedInk) }
          } else {
            Button("Change") { ageText = ""; editingAge = true }.font(.atkinson(16)).underline()
          }
        }
        if let state = context.state {
          Toggle(isOn: $model.shareState) {
            VStack(alignment: .leading, spacing: 2) {
              Text("State: \(state)").font(.atkinson(17, .bold))
              Text("Some billing rules differ by state.").font(.small).foregroundStyle(Color.ink2)
            }
          }
          .tint(.vault)
        }
        VStack(alignment: .leading, spacing: 6) {
          Text("Sex (optional)").font(.atkinson(17, .bold))
          Picker("Sex", selection: $model.sex) {
            Text("Don't share").tag(Sex?.none)
            Text("Female").tag(Sex?.some(.female))
            Text("Male").tag(Sex?.some(.male))
            Text("Intersex").tag(Sex?.some(.intersex))
          }
          .pickerStyle(.menu).tint(.vault)
          Text("Only used for codes that usually apply to one sex. Findings never assume it.").font(.small).foregroundStyle(Color.ink3)
        }
        if model.sharingMatchesProfile {
          if justSaved {
            Text("Saved to your privacy profile. Future bills start with these choices.").font(.atkinson(16, .bold)).foregroundStyle(Color.coveredInk)
          } else if model.shareAge || model.shareState || model.sex != nil {
            Text("These choices came from your privacy profile.").font(.small).foregroundStyle(Color.ink2)
          }
        } else {
          Button("Remember these choices for next time") { model.rememberSharing(); justSaved = true }
            .font(.atkinson(16, .bold)).foregroundStyle(Color.vaultInk).underline()
        }
      }
    }
  }
}

struct WordView: View {
  let text: String
  @Binding var selected: Set<Int>
  var body: some View {
    // Word indices run across the whole text (matching SendView.phrase), but each bill line keeps its own row.
    let lines = text.components(separatedBy: "\n").filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
    let offsets = lines.reduce(into: [0]) { acc, line in acc.append(acc.last! + line.split(whereSeparator: \.isWhitespace).count) }
    VStack(alignment: .leading, spacing: 8) {
      ForEach(Array(lines.enumerated()), id: \.offset) { li, line in
        let words = line.split(whereSeparator: \.isWhitespace).map(String.init)
        FlowLayout(spacing: 5, lineSpacing: 6) {
          ForEach(Array(words.enumerated()), id: \.offset) { wi, w in
            let i = offsets[li] + wi
            if let token = tokenIn(w) {
              TokenChip(label: friendlyToken(token), byPerson: token.hasPrefix("[OTHER"))
            } else {
              Text(w).font(.atkinson(16)).padding(.horizontal, 3).padding(.vertical, 2)
                .background(RoundedRectangle(cornerRadius: 6).fill(selected.contains(i) ? Color.personTint : .clear))
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(selected.contains(i) ? Color.person : .clear))
                .onTapGesture { if selected.contains(i) { selected.remove(i) } else { selected.insert(i) } }
                .accessibilityAddTraits(.isButton).accessibilityHint("Select to cover")
            }
          }
        }
      }
    }
  }
  func tokenIn(_ w: String) -> String? {
    guard let r = w.range(of: #"\[[A-Z_]+_\d+\]"#, options: .regularExpression) else { return nil }
    return String(w[r])
  }
}

// MARK: 4. What we found

struct FindingsView: View {
  let model: ScanModel
  @Binding var showReceipt: Bool
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      if let r = model.result {
        let total = Dictionary(r.findings.map { ($0.line, $0.amount) }, uniquingKeysWith: max).values.reduce(0, +)
        StatusChip(text: "Review complete", icon: "checkmark.seal.fill", fg: .cautionInk, bg: .cautionTint)
        Text(r.findings.isEmpty ? "We didn't find anything to question" : "We found \(r.findings.count) charge\(r.findings.count == 1 ? "" : "s") worth asking about").font(.screenTitle)
        if r.findings.isEmpty {
          Text("It's still fine to ask for an itemized bill.").font(.bodyLarge).foregroundStyle(Color.ink2)
        } else {
          Text("\(money(total)) in charges worth asking about, across distinct lines.").font(.bodyLarge).foregroundStyle(Color.ink2)
        }
        if !r.findings.isEmpty { LanguageRow(label: "Explain these in", selection: model.lang) { code in Task { await model.translate(to: code) } } }
        if !r.findings.isEmpty { Text("Your letter stays in English for the billing office.").font(.small).foregroundStyle(Color.ink3) }
        if model.translating { HStack { ProgressView(); Text("Translating…").font(.small) } }
        if let e = model.translateError { Notice(text: e, icon: "exclamationmark.triangle.fill", fg: .cautionInk, bg: .cautionTint) }
        let t = model.lang == "en" ? nil : model.translatedFindings[model.lang]
        ForEach(Array(r.findings.enumerated()), id: \.offset) { i, f in FindingCard(model: model, finding: f, translated: t.flatMap { $0.items.indices.contains(i) ? $0.items[i] : nil }) }
        if let t { Text(t.onDevice ? "Translated on your phone" : "Translated in the cloud (no personal details sent)").font(.small).foregroundStyle(Color.ink3) }
        Button("See your letter") { model.step = .letter }.buttonStyle(PrimaryButton())
        Button("How this ran") { showReceipt = true }.font(.atkinson(16)).underline().frame(maxWidth: .infinity)
      }
    }
  }
}

/// A language menu for translations.
struct LanguageRow: View {
  let label: String
  let selection: String
  let choose: (String) -> Void
  var body: some View {
    HStack {
      Text(label).font(.atkinson(16, .bold))
      Picker(label, selection: Binding(get: { selection }, set: { choose($0) })) {
        ForEach(translationLanguages) { Text($0.name).tag($0.code) }
      }
      .pickerStyle(.menu).tint(.vault)
      if selection != "en" { Button("Show English") { choose("en") }.font(.atkinson(16)).underline() }
    }
  }
}

struct FindingCard: View {
  let model: ScanModel
  let finding: Finding
  var translated: (issue: String, reason: String)? = nil
  var body: some View {
    Panel {
      HStack {
        if finding.source == .device {
          StatusChip(text: "Checked on your phone", icon: "iphone", fg: .coveredInk, bg: .coveredTint)
        } else {
          StatusChip(text: "Reviewed by Gemini", icon: "cloud.fill", fg: .vaultInk, bg: .vaultTint)
        }
        Spacer()
        if finding.amount > 0 { Text(money(finding.amount)).font(.atkinson(18, .heavy)).monospacedDigit() }
      }
      Text(translated?.issue ?? finding.issue).font(.atkinson(18, .bold))
      Text(finding.line).font(.atkinson(15)).padding(10).frame(maxWidth: .infinity, alignment: .leading).background(RoundedRectangle(cornerRadius: 10).fill(Color.ground))
      Text(translated?.reason ?? finding.reason).font(.bodyText).foregroundStyle(Color.ink2)
      Text("Confidence: \(finding.confidence.rawValue.capitalized)").font(.small).foregroundStyle(Color.ink3)
      if let ex = model.explanations[finding.line] {
        VStack(alignment: .leading, spacing: 4) {
          Text(ex.text).font(.small)
          Text(ex.onDevice ? "Answered on your phone" : "Answered by Gemini in the cloud").font(.atkinson(14, .bold)).foregroundStyle(Color.ink3)
        }
        .padding(12).background(RoundedRectangle(cornerRadius: 10).fill(Color.neutralTint))
      } else if !parseCharges(finding.line).isEmpty {
        Button("What is this charge?") { Task { await model.explain(finding.line) } }.font(.atkinson(16)).underline()
      }
    }
  }
}

// MARK: 5. Your letter

struct LetterView: View {
  let model: ScanModel
  @Binding var showReceipt: Bool
  @State private var shown = ""
  @State private var asWritten = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      if let r = model.result, let p = model.prepared {
        Text("Your letter is ready").font(.screenTitle)
        Text("Google wrote this without knowing your name. Your phone filled it in.").font(.bodyLarge).foregroundStyle(Color.ink2)
        Picker("Version", selection: $asWritten) {
          Text("Filled in on your phone").tag(false)
          Text("As Google wrote it").tag(true)
        }
        .pickerStyle(.segmented)
        LanguageRow(label: "Read it in", selection: model.letterLang) { code in Task { await model.translateLetterCopy(to: code) } }
        if model.translating { HStack { ProgressView(); Text("Translating…").font(.small) } }
        if let e = model.translateError { Notice(text: e, icon: "exclamationmark.triangle.fill", fg: .cautionInk, bg: .cautionTint) }
        Panel {
          if let copy = model.letterLang == "en" ? nil : model.translatedLetters[model.letterLang] {
            Text("Translated copy to read · Your letter is sent in English").font(.atkinson(15, .bold)).foregroundStyle(Color.vaultInk)
            Text(copy.text).font(.bodyText).textSelection(.enabled)
            Text(copy.onDevice ? "Translated on your phone" : "Translated in the cloud (no personal details sent)").font(.small).foregroundStyle(Color.ink3)
          } else if asWritten {
            Text(r.safeLetter).font(.bodyText).textSelection(.enabled)
          } else {
            LetterBody(text: shown)
          }
        }
        Button("Copy letter") { UIPasteboard.general.string = r.letter }.buttonStyle(PrimaryButton())
        ShareLink(item: r.letter) { Text("Share or save") }.buttonStyle(SecondaryButton())
        Panel {
          Text("What to do next").font(.section)
          Text("1. Ask the hospital for a full itemized bill with codes.\n2. Ask your insurer for the Explanation of Benefits for this visit.\n3. Call the billing office and mention the flagged lines.").font(.small)
        }
        Panel {
          Text("Keep this check on this phone?").font(.section)
          Text("Saves the date, what was flagged and your letter, protected by your phone's lock and kept out of backups. The bill itself is never saved.")
            .font(.small).foregroundStyle(Color.ink2)
          if model.savedCheckId == nil {
            Button("Keep it") { model.keepCheck() }.buttonStyle(SecondaryButton())
          } else {
            Button("Saved to Your past checks") { model.step = .pastChecks }.font(.atkinson(16, .bold)).foregroundStyle(Color.coveredInk).underline()
          }
        }
        Button("How this ran") { showReceipt = true }.font(.atkinson(16)).underline().frame(maxWidth: .infinity)
        Button("Check another bill") { model.reset() }.font(.atkinson(16)).underline().frame(maxWidth: .infinity)
          // Animate over the same letter that gets copied: Gemini's text plus what the phone's own checks found.
          .task { await fillIn(withDeviceFindings(r.safeLetter, p.deviceFindings), p.tokenMap, final: r.letter) }
      }
    }
  }
  /// The hero moment: tokens turn into the person's real details, one by one, on the phone.
  func fillIn(_ safe: String, _ map: TokenMap, final: String) async {
    shown = safe
    guard !reduceMotion else { shown = final; return }
    try? await Task.sleep(for: .milliseconds(700))
    for (token, value) in map.sorted(by: { $0.key < $1.key }) where shown.contains(token) {
      withAnimation(.easeOut(duration: 0.5)) { shown = shown.replacingOccurrences(of: token, with: value) }
      try? await Task.sleep(for: .milliseconds(450))
    }
    shown = final
  }
}

/// The filled-in letter, with the paragraph the phone added marked. Copy and share use the plain text.
struct LetterBody: View {
  let text: String
  var body: some View {
    let parts = splitDeviceParagraph(text)
    VStack(alignment: .leading, spacing: 14) {
      if !parts.before.isEmpty { Text(parts.before).font(.bodyText).textSelection(.enabled) }
      if let device = parts.device {
        VStack(alignment: .leading, spacing: 4) {
          Text("Added on your device").font(.atkinson(16, .bold)).foregroundStyle(Color.vaultInk)
          Text(device).font(.bodyText).textSelection(.enabled)
        }
        .padding(.vertical, 10).padding(.horizontal, 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.vaultTint.opacity(0.4))
        .overlay(alignment: .leading) { Rectangle().fill(Color.vault).frame(width: 3) }
      }
      if !parts.after.isEmpty { Text(parts.after).font(.bodyText).textSelection(.enabled) }
    }
    .contentTransition(.opacity)
  }
}

// MARK: How this ran

struct ReceiptView: View {
  let model: ScanModel
  var body: some View {
    NavigationStack {
      List {
        if let s = model.readSeconds { row("Reading the photo", "Apple Vision, on this phone", String(format: "%.1f s", s)) }
        if let p = model.prepared {
          let by = Dictionary(grouping: p.detections, by: \.source).mapValues(\.count)
          row("Covering details", p.localEngine == .rulesAndModel ? "Rules + Apple Foundation Models, on this phone" : "Rules only, on this phone",
              "\(p.detections.count) covered · rules \(by[.rules] ?? 0), model \(by[.model] ?? 0), both \(by[.both] ?? 0), you \(by[.person] ?? 0)")
          row("Bill checks", "On this phone", "\(p.deviceFindings.count) found")
        }
        if let r = model.result {
          row("Review", "\(r.model), in the cloud via Firebase AI Logic", String(format: "%.1f s · %d characters sent · attempt %d", r.cloudSeconds, r.sentChars, r.attempts))
          row("Letter filled in", "On this phone", "\(model.prepared?.tokenMap.count ?? 0) details restored")
        }
        if let p = model.prepared { row("Covered from your profile", "On this phone", "\(p.detections.filter { $0.source == .profile }.count)") }
        if model.modelSource == .remote { row("Cloud model", "Set by Remote Config", model.auditModelName) }
        row("App Check", model.result != nil ? "Verified by Firebase on the review request" : (model.error != nil ? "Review did not finish" : "Checked when the review is sent"),
            "Requests without a valid App Check token are refused")
      }
      .navigationTitle("How this ran")
    }
  }
  func row(_ title: String, _ detail: String, _ value: String) -> some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(title).font(.atkinson(17, .bold))
      Text(detail).font(.small).foregroundStyle(Color.ink2)
      Text(value).font(.small).foregroundStyle(Color.ink3).monospacedDigit()
    }
  }
}
