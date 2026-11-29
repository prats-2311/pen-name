// "Take it to any AI" (safe copy) and the privacy profile, same behaviour as the web app's S1–S4 and profile screen.
// Every number on screen comes from the engine's real return values.
import SwiftUI
import PhotosUI
import PenNameEngine

// MARK: Past checks

/// "Your past checks": opt-in, results only, in a protected file on this phone that is kept out of backups.
@MainActor @Observable final class PastChecksModel {
  private(set) var list: [CheckRecord]
  private let url: URL
  init() {
    let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("PenName", isDirectory: true)
    url = dir.appendingPathComponent("past-checks.json")
    list = loadHistory(from: url)
  }
  private func save(_ next: [CheckRecord]) {
    list = next
    try? saveHistory(next, to: url)
    var dir = url.deletingLastPathComponent()
    var values = URLResourceValues(); values.isExcludedFromBackup = true
    try? dir.setResourceValues(values)
  }
  func keep(_ r: CheckRecord) { save(addRecord(list, r)) }
  func delete(_ id: String) { save(removeRecord(list, id)) }
  func deleteAll() { save([]) }
}

// MARK: Profile

@MainActor @Observable final class ProfileModel {
  private(set) var profile: PrivacyProfile
  /// Shown once, the first time something is remembered.
  var showFirstSaveNotice = false
  private let url: URL

  init() {
    let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("PenName", isDirectory: true)
    url = dir.appendingPathComponent("privacy-profile.json")
    profile = loadProfile(from: url)
  }

  func update(_ next: PrivacyProfile) {
    if profile.isEmpty && !next.isEmpty { showFirstSaveNotice = true }
    profile = next
    try? saveProfile(next, to: url)
    // The profile stays on this phone: keep it out of iCloud and device backups.
    var dir = url.deletingLastPathComponent()
    var values = URLResourceValues(); values.isExcludedFromBackup = true
    try? dir.setResourceValues(values)
  }
  func remember(_ phrase: String, _ list: ProfileList) { update(PenNameEngine.remember(profile, phrase, list)) }
  func forget(_ phrase: String) { update(PenNameEngine.forget(profile, phrase)) }
  func setCategory(_ cat: ProfileCategory, _ on: Bool) { update(PenNameEngine.setCategory(profile, cat, on)) }
  func forgetEverything() { update(PrivacyProfile()); showFirstSaveNotice = false }
  func setSharing(age: Bool, state: Bool, sex: Sex?) {
    var next = profile; next.shareAge = age; next.shareState = state; next.shareSex = sex; update(next)
  }
}

struct ProfileView: View {
  let profiles: ProfileModel
  @State private var typed = ""
  @State private var list: ProfileList = .always
  @State private var confirmForget = false
  var body: some View {
    let p = profiles.profile
    VStack(alignment: .leading, spacing: 18) {
      Text("Your privacy profile").font(.screenTitle)
      Notice(text: "Your profile lives only on this phone. Pen Name never uploads it, and it's kept out of backups.",
             icon: "lock.fill", fg: .coveredInk, bg: .coveredTint)
      Panel {
        Text("Add a phrase").font(.section)
        Picker("List", selection: $list) {
          Text("Always cover").tag(ProfileList.always)
          Text("Never cover").tag(ProfileList.never)
        }
        .pickerStyle(.segmented)
        HStack {
          TextField("A name, employer or clinic", text: $typed).font(.bodyText).textInputAutocapitalization(.never)
            .padding(12).background(RoundedRectangle(cornerRadius: 14).stroke(Color.lineStrong))
          Button("Add") { profiles.remember(typed, list); typed = "" }.font(.atkinson(17, .bold))
            .disabled(typed.trimmingCharacters(in: .whitespaces).isEmpty)
        }
      }
      phraseList("Always cover", p.alwaysCover, empty: "Nothing yet. Cover something while checking a bill and tap \"Always cover this\".")
      phraseList("Never cover", p.neverCover, empty: "Nothing yet.")
      Panel {
        Text("Also cover").font(.section)
        Toggle("Doctor and provider names", isOn: Binding(get: { p.categories.contains(.providerName) }, set: { profiles.setCategory(.providerName, $0) }))
          .font(.atkinson(17, .bold)).tint(.vault)
        Toggle("Dates of service", isOn: Binding(get: { p.categories.contains(.serviceDate) }, set: { profiles.setCategory(.serviceDate, $0) }))
          .font(.atkinson(17, .bold)).tint(.vault)
        Text("Every cover hides context from the review. If you cover provider names, the review can't spot a bill from the wrong provider.")
          .font(.small).foregroundStyle(Color.ink2)
      }
      Panel {
        Text("Share instead, on future bills").font(.section)
        Text("Start every bill with these switched on. Your phone works out the age and state from each bill; only the choice is saved.")
          .font(.small).foregroundStyle(Color.ink2)
        Toggle("Share my age, not my birth date", isOn: Binding(get: { p.shareAge }, set: { profiles.setSharing(age: $0, state: p.shareState, sex: p.shareSex) }))
          .font(.atkinson(17, .bold)).tint(.vault)
        Toggle("Share my state, not my address", isOn: Binding(get: { p.shareState }, set: { profiles.setSharing(age: p.shareAge, state: $0, sex: p.shareSex) }))
          .font(.atkinson(17, .bold)).tint(.vault)
        Picker("Sex for future bills", selection: Binding(get: { p.shareSex }, set: { profiles.setSharing(age: p.shareAge, state: p.shareState, sex: $0) })) {
          Text("Don't share").tag(Sex?.none)
          Text("Female").tag(Sex?.some(.female))
          Text("Male").tag(Sex?.some(.male))
          Text("Intersex").tag(Sex?.some(.intersex))
        }
        .pickerStyle(.menu).tint(.vault)
        Text("You can still change any of these on each bill before it's sent.").font(.small).foregroundStyle(Color.ink3)
      }
      Text("IDs, SSNs, birth dates and contact details are always covered and can't be uncovered.").font(.small).foregroundStyle(Color.ink3)
      Button("Forget everything") { confirmForget = true }.buttonStyle(SecondaryButton()).disabled(p.isEmpty)
        .confirmationDialog("Forget your whole privacy profile?", isPresented: $confirmForget, titleVisibility: .visible) {
          Button("Forget everything", role: .destructive) { profiles.forgetEverything() }
        } message: { Text("This deletes it from this phone. It can't be undone.") }
    }
  }
  func phraseList(_ title: String, _ items: [String], empty: String) -> some View {
    Panel {
      Text(title).font(.section)
      if items.isEmpty { Text(empty).font(.small).foregroundStyle(Color.ink3) }
      ForEach(items, id: \.self) { phrase in
        HStack {
          Text(phrase).font(.bodyText)
          Spacer()
          Button { profiles.forget(phrase) } label: { Image(systemName: "trash") }.accessibilityLabel("Delete \(phrase)").foregroundStyle(Color.blocked)
        }
      }
    }
  }
}

// MARK: Safe copy model

@MainActor @Observable final class ShareModel {
  let deps: AppleDeps
  let profiles: ProfileModel
  var docs: [SourceDoc] = []
  var bundle: ShareBundle?
  var preparing = false
  var reading = false
  var readError: String?
  var reply = ""
  var restored: RestoredReply?
  var shareAge = false { didSet { applyContext() } }
  var shareState = false { didSet { applyContext() } }

  init(deps: AppleDeps, profiles: ProfileModel) { self.deps = deps; self.profiles = profiles }

  func reset() { docs = []; bundle = nil; reply = ""; restored = nil; readError = nil; shareAge = false; shareState = false }

  func addSamples() {
    docs.append(SourceDoc(id: "er-\(docs.count)", name: "er-bill.png", text: sampleBills[0].lines.joined(separator: "\n")))
    docs.append(SourceDoc(id: "eob-\(docs.count)", name: "eob.txt", text: sampleEOB))
    bundle = nil
  }
  func addPhoto(_ image: UIImage) async {
    reading = true; readError = nil
    defer { reading = false }
    do {
      let text = try await readBill(image)
      guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { throw CloudError.notConfigured }
      docs.append(SourceDoc(id: "photo-\(docs.count)", name: "Photo \(docs.count + 1)", text: text)); bundle = nil
    } catch { readError = "We couldn't read any text in that photo. Try a clearer, straight-on photo." }
  }
  func addText(_ text: String) {
    let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !t.isEmpty else { return }
    docs.append(SourceDoc(id: "text-\(docs.count)", name: "Pasted text \(docs.count + 1)", text: t)); bundle = nil
  }
  func remove(_ id: String) { docs.removeAll { $0.id == id }; bundle = nil }

  func coverAll() async {
    preparing = true
    defer { preparing = false }
    bundle = await prepareShare(docs, deps, profile: profiles.profile)
    applyContext()
  }
  func cover(_ phrase: String) { if let b = bundle { bundle = coverInShare(b, phrase) } }
  func uncover(_ value: String) { if let b = bundle { bundle = uncoverInShare(b, value) } }
  private func applyContext() {
    guard let b = bundle else { return }
    bundle = setShareContext(b, ContextChoices(age: shareAge, state: shareState, sex: false))
  }

  /// The exact text that gets copied; nil plus a reason if the leak guard blocks it.
  var safeCopy: (text: String?, blocked: String?) {
    guard let b = bundle else { return (nil, nil) }
    do { return (try shareText(b), nil) } catch { return (nil, "\(error)") }
  }
  func fillIn() { if let b = bundle { restored = restoreReply(reply, b.tokenMap) } }

  /// True when some covered value also appears in a document whose own detections didn't include it.
  var coveredAcrossDocs: Bool {
    guard let b = bundle, b.docs.count > 1 else { return false }
    return b.tokenMap.values.contains { v in
      b.docs.contains { d in d.rawText.contains(v) && !d.detections.contains { $0.value == v } }
    }
  }
}

let sampleEOB = """
AETNA HEALTH PLAN — EXPLANATION OF BENEFITS
Member ID: AET-441092   Claim Date: 11/04/2026
Dear Maria Alvarez, your claim from Memorial Regional Health System has been processed.
CPT 99285  Emergency Dept Visit, Level 5          $2,450.00
CPT 99285  Emergency Dept Physician Review, L5    $1,850.00
CPT 80053  Comprehensive Metabolic Panel            $420.00
RX 00045   Acetaminophen 500mg                       $92.00
Amount you owe: $4,812.00
"""

// MARK: S1 · Add your documents

struct ShareAddView: View {
  let model: ScanModel
  @Bindable var share: ShareModel
  @State private var pick: PhotosPickerItem?
  @State private var pasted = ""
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      Text("Get a safe copy for any AI chat").font(.screenTitle)
      Text("Add one or more documents. Your phone covers your personal details, then you paste the safe copy into ChatGPT, Gemini or any AI chat.")
        .font(.bodyLarge).foregroundStyle(Color.ink2)
      ForEach(share.docs, id: \.id) { d in
        HStack(alignment: .top) {
          Image(systemName: "doc.text.fill").foregroundStyle(Color.vault)
          VStack(alignment: .leading, spacing: 2) {
            Text(d.name).font(.atkinson(17, .bold))
            Text(d.text.components(separatedBy: "\n").first ?? "").font(.small).foregroundStyle(Color.ink3).lineLimit(1)
          }
          Spacer()
          Button { share.remove(d.id) } label: { Image(systemName: "xmark.circle.fill") }.foregroundStyle(Color.ink3).accessibilityLabel("Remove \(d.name)")
        }
        .padding(14).background(RoundedRectangle(cornerRadius: 14).fill(Color.surface)).overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.line))
      }
      PhotosPicker(selection: $pick, matching: .images) {
        Label(share.reading ? "Reading on this phone…" : "Add a photo", systemImage: "photo.on.rectangle").font(.atkinson(18, .bold))
      }
      .buttonStyle(SecondaryButton()).disabled(share.reading)
      .onChange(of: pick) { _, item in
        Task { if let data = try? await item?.loadTransferable(type: Data.self), let img = UIImage(data: data) { await share.addPhoto(img) }; pick = nil }
      }
      if let e = share.readError { Notice(text: e, icon: "exclamationmark.triangle.fill", fg: .blockedInk, bg: .blockedTint) }
      Panel {
        Text("Or paste text").font(.section)
        TextEditor(text: $pasted).font(.bodyText).frame(minHeight: 90).scrollContentBackground(.hidden)
          .padding(8).background(RoundedRectangle(cornerRadius: 12).stroke(Color.lineStrong))
        Button("Add this text") { share.addText(pasted); pasted = "" }.font(.atkinson(17, .bold)).disabled(pasted.trimmingCharacters(in: .whitespaces).isEmpty)
      }
      Button("Add sample bill and insurance letter") { share.addSamples() }.font(.atkinson(16)).underline()
      Button {
        Task { await share.coverAll(); model.step = .shareCovered }
      } label: {
        if share.preparing { HStack { ProgressView().tint(.white); Text("Covering on this phone…") } } else { Text("Cover personal details") }
      }
      .buttonStyle(PrimaryButton()).disabled(share.docs.isEmpty || share.preparing)
    }
  }
}

// MARK: S2 · What we covered

struct ShareCoveredView: View {
  let model: ScanModel
  @Bindable var share: ShareModel
  @State private var typed = ""
  @State private var lastCovered: String?
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      if let b = share.bundle {
        Text("What we covered").font(.screenTitle)
        Text("Everything below stays on your phone. Nothing has been sent anywhere.").font(.bodyLarge).foregroundStyle(Color.ink2)
        Notice(text: "\(b.tokenMap.count) details covered in \(b.docs.count) document\(b.docs.count == 1 ? "" : "s") · \(b.localEngine == .rulesAndModel ? "Rules + Apple's on-device model" : "Rules only") · \(String(format: "%.1f s", b.localSeconds))",
               icon: "lock.fill", fg: .coveredInk, bg: .coveredTint)
        if share.coveredAcrossDocs {
          Text("Covered in every document, not just where it was first found.").font(.small).foregroundStyle(Color.ink2)
        }
        let profileCount = Set(b.docs.flatMap { $0.detections.filter { $0.source == .profile }.map(\.value) }).count
        if profileCount > 0 { Text("\(profileCount) item\(profileCount == 1 ? "" : "s") covered from your profile.").font(.small).foregroundStyle(Color.ink2) }
        ForEach(Array(b.docs.enumerated()), id: \.offset) { i, d in
          Panel {
            Text("Document \(i + 1) · \(d.name)").font(.atkinson(15, .bold)).foregroundStyle(Color.ink3)
            Text(d.safeText).font(.mono).textSelection(.enabled)
          }
        }
        CoveredList(tokenMap: b.tokenMap, detections: b.docs.flatMap(\.detections), profiles: model.profiles,
                    onShowThisTime: { share.uncover($0) })
        Panel {
          Text("Is anything else private?").font(.section)
          HStack {
            TextField("Type a word or name to cover", text: $typed).font(.bodyText).textInputAutocapitalization(.never)
              .padding(12).background(RoundedRectangle(cornerRadius: 14).stroke(Color.lineStrong))
            Button("Cover") { share.cover(typed); lastCovered = typed; typed = "" }.font(.atkinson(17, .bold)).disabled(typed.isEmpty)
          }
          if let last = lastCovered, !model.profiles.profile.alwaysCover.contains(where: { $0.caseInsensitiveCompare(last) == .orderedSame }) {
            Button("Always cover \"\(last)\"") { model.profiles.remember(last, .always) }.font(.atkinson(16)).underline()
          }
          if model.profiles.showFirstSaveNotice { FirstSaveNotice() }
        }
        if b.context.age != nil || b.context.state != nil {
          Panel {
            Text("Shared to improve the answer").font(.section)
            Text("Off unless you switch it on.").font(.small).foregroundStyle(Color.ink3)
            if let age = b.context.age { Toggle("Age: \(age.description)", isOn: $share.shareAge).font(.atkinson(17, .bold)).tint(.vault) }
            if let st = b.context.state { Toggle("State: \(st)", isOn: $share.shareState).font(.atkinson(17, .bold)).tint(.vault) }
          }
        }
        Button("See your safe copy") { model.step = .shareCopy }.buttonStyle(PrimaryButton())
      }
    }
  }
}

/// The covered details, with "Show it this time" / "Never cover this" on anything that isn't an ID or contact detail.
struct CoveredList: View {
  let tokenMap: TokenMap
  let detections: [Detection]
  let profiles: ProfileModel
  let onShowThisTime: (String) -> Void
  var body: some View {
    let seen = Dictionary(detections.map { ($0.value, $0) }, uniquingKeysWith: { a, _ in a })
    Panel {
      Text("Stays on this phone").font(.section)
      ForEach(tokenMap.sorted(by: { $0.key < $1.key }), id: \.key) { token, value in
        let d = seen[value]
        VStack(alignment: .leading, spacing: 6) {
          HStack(spacing: 10) {
            TokenChip(label: friendlyToken(token))
            Text(value).font(.bodyText).lineLimit(1)
            Spacer()
            if let d { Text(sourceLabel(d.source)).font(.atkinson(14)).foregroundStyle(Color.ink3) }
          }
          if let d, !protectedTypes.contains(d.type) {
            HStack(spacing: 16) {
              Button("Show it this time") { onShowThisTime(value) }
              if d.source == .profile { Button("Stop covering it") { profiles.forget(value); onShowThisTime(value) } }
              else { Button("Never cover this") { profiles.remember(value, .never); onShowThisTime(value) } }
            }
            .font(.atkinson(15)).underline()
          }
        }
      }
      Text("IDs and contact details always stay covered.").font(.small).foregroundStyle(Color.ink3)
    }
  }
  func sourceLabel(_ s: DetectionSource) -> String {
    switch s { case .rules: "Rules"; case .model: "Apple model"; case .both: "Both"; case .person: "You"; case .profile: "From your profile" }
  }
}

struct FirstSaveNotice: View {
  var body: some View {
    Notice(text: "Pen Name will remember this on this phone only. You can see and delete everything in Your privacy profile.",
           icon: "info.circle.fill", fg: .vaultInk, bg: .vaultTint)
  }
}

// MARK: S3 · Your safe copy

struct ShareCopyView: View {
  let model: ScanModel
  @State private var copied = false
  var body: some View {
    let out = model.share.safeCopy
    VStack(alignment: .leading, spacing: 18) {
      Text("Your safe copy").font(.screenTitle)
      Text("This is exactly what gets copied. Pen Name never sends it anywhere: you choose where it goes.").font(.bodyLarge).foregroundStyle(Color.ink2)
      if let blocked = out.blocked {
        Notice(text: "Pen Name stopped itself: \(blocked). Go back and cover it.", icon: "hand.raised.fill", fg: .blockedInk, bg: .blockedTint)
      }
      if let text = out.text {
        Panel {
          Text("\(text.count) characters").font(.atkinson(14, .bold)).foregroundStyle(Color.ink3).monospacedDigit()
          Text(text).font(.mono).textSelection(.enabled)
        }
        Button(copied ? "Copied" : "Copy safe copy") { UIPasteboard.general.string = text; copied = true }.buttonStyle(PrimaryButton())
        ShareLink(item: text) { Text("Share or save") }.buttonStyle(SecondaryButton())
      }
      Text("Paste it into ChatGPT, Gemini or any AI chat. When it answers, bring the reply back here.").font(.small).foregroundStyle(Color.ink2)
      Button("I have the reply") { model.step = .shareReply }.buttonStyle(SecondaryButton()).disabled(out.text == nil)
    }
  }
}

// MARK: S4 · Fill your details back in

struct ShareReplyView: View {
  @Bindable var share: ShareModel
  @State private var copied = false
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      Text("Fill your details back in").font(.screenTitle)
      Text("Paste the AI's reply. Your phone puts your real details back in.").font(.bodyLarge).foregroundStyle(Color.ink2)
      TextEditor(text: $share.reply).font(.bodyText).frame(minHeight: 160).scrollContentBackground(.hidden)
        .padding(8).background(RoundedRectangle(cornerRadius: 12).fill(Color.surface)).overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.lineStrong))
      Button("Fill in my details") { share.fillIn(); copied = false }.buttonStyle(PrimaryButton())
        .disabled(share.reply.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
      if let r = share.restored {
        Notice(text: "Filled in \(r.restored) detail\(r.restored == 1 ? "" : "s") on this phone.", icon: "checkmark.circle.fill", fg: .coveredInk, bg: .coveredTint)
        if !r.unknown.isEmpty {
          Notice(text: "The AI used \(r.unknown.count) token\(r.unknown.count == 1 ? "" : "s") Pen Name didn't create: \(r.unknown.joined(separator: ", ")). We left \(r.unknown.count == 1 ? "it" : "them") as \(r.unknown.count == 1 ? "it is" : "they are").",
                 icon: "info.circle.fill", fg: .cautionInk, bg: .cautionTint)
        }
        Panel { Text(r.text).font(.bodyText).textSelection(.enabled) }
        Button(copied ? "Copied" : "Copy reply") { UIPasteboard.general.string = r.text; copied = true }.buttonStyle(PrimaryButton())
        ShareLink(item: r.text) { Text("Share or save") }.buttonStyle(SecondaryButton())
      }
      Text("You can paste another reply and keep going. Closing Pen Name forgets the covered details.").font(.small).foregroundStyle(Color.ink3)
    }
  }
}

// MARK: Past checks screen

struct PastChecksView: View {
  let checks: PastChecksModel
  @State private var open: String?
  @State private var confirmAll = false
  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      Text("Your past checks").font(.screenTitle)
      Notice(text: "Saved only on this phone, protected by your phone's lock and kept out of backups. The bill itself is never saved.",
             icon: "lock.fill", fg: .coveredInk, bg: .coveredTint)
      if checks.list.isEmpty {
        Text("Nothing saved yet. At the end of a check, choose \"Keep it\" to see it here.").font(.bodyText).foregroundStyle(Color.ink2)
      }
      ForEach(checks.list) { r in
        Panel {
          Button { open = open == r.id ? nil : r.id } label: {
            HStack(alignment: .top) {
              VStack(alignment: .leading, spacing: 4) {
                Text(r.title).font(.atkinson(18, .bold)).foregroundStyle(Color.ink)
                Text([day(r.savedAt), r.printedTotal].compactMap { $0 }.joined(separator: " · ")).font(.small).foregroundStyle(Color.ink2)
                Text(r.flaggedAmount > 0 ? "\(money(r.flaggedAmount)) flagged" : "Nothing flagged").font(.atkinson(16, .bold))
                  .foregroundStyle(r.flaggedAmount > 0 ? Color.cautionInk : Color.ink3)
              }
              Spacer()
              Image(systemName: open == r.id ? "chevron.up" : "chevron.down").foregroundStyle(Color.ink3)
            }
          }
          .buttonStyle(.plain)
          if open == r.id {
            ForEach(Array(r.findings.enumerated()), id: \.offset) { _, f in
              Text("• \(f.issue)\(f.amount > 0 ? " · " + money(f.amount) : "")").font(.small)
            }
            Text(r.letter).font(.bodyText).textSelection(.enabled)
            Button("Copy letter") { UIPasteboard.general.string = r.letter }.buttonStyle(PrimaryButton())
            Button("Delete this check", role: .destructive) { checks.delete(r.id); open = nil }.font(.atkinson(16)).underline()
          }
        }
      }
      if !checks.list.isEmpty {
        Button("Delete all") { confirmAll = true }.buttonStyle(SecondaryButton())
          .confirmationDialog("Delete all your past checks?", isPresented: $confirmAll, titleVisibility: .visible) {
            Button("Delete all", role: .destructive) { checks.deleteAll(); open = nil }
          } message: { Text("This can't be undone.") }
      }
    }
  }
  func day(_ iso: String) -> String? {
    let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    guard let d = f.date(from: iso) else { return nil }
    return d.formatted(date: .abbreviated, time: .omitted)
  }
  func money(_ v: Double) -> String { v.formatted(.currency(code: "USD")) }
}
