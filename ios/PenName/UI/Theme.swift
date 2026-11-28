// Pen Name design tokens for iOS, from DESIGN.md (shared with the web app).
import SwiftUI

extension Color {
  init(hex: UInt32) { self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255) }
  static let ground = Color(hex: 0xF7F6F2), surface = Color.white
  static let ink = Color(hex: 0x161B22), ink2 = Color(hex: 0x424A53), ink3 = Color(hex: 0x57606A)
  static let line = Color(hex: 0xDDDAD0), lineStrong = Color(hex: 0x767B82)
  static let vault = Color(hex: 0x1E40AF), vaultDark = Color(hex: 0x172554), vaultTint = Color(hex: 0xE8EEF9), vaultInk = Color(hex: 0x1E3A8A)
  static let covered = Color(hex: 0x156150), coveredTint = Color(hex: 0xE2F0EC), coveredInk = Color(hex: 0x0F493C)
  static let person = Color(hex: 0x3B4963), personTint = Color(hex: 0xECEFF5)
  static let cautionTint = Color(hex: 0xFDF1DA), cautionInk = Color(hex: 0x6E4300)
  static let blocked = Color(hex: 0xB42318), blockedTint = Color(hex: 0xFBEAE8), blockedInk = Color(hex: 0x8E1B12)
  static let neutralTint = Color(hex: 0xECEAE3)
}

extension Font {
  static func atkinson(_ size: CGFloat, _ weight: Font.Weight = .regular, relativeTo style: Font.TextStyle = .body) -> Font {
    .custom("Atkinson Hyperlegible Next", size: size, relativeTo: style).weight(weight)
  }
  static let display = atkinson(38, .heavy, relativeTo: .largeTitle)
  static let screenTitle = atkinson(30, .heavy, relativeTo: .title)
  static let section = atkinson(20, .bold, relativeTo: .title3)
  static let bodyLarge = atkinson(18.5, .regular)
  static let bodyText = atkinson(17, .regular)
  static let small = atkinson(16, .regular, relativeTo: .callout)
  static let mono = Font.system(size: 15, design: .monospaced)
}

struct PrimaryButton: ButtonStyle {
  var tint: Color = .vault
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.font(.atkinson(18, .bold)).foregroundStyle(.white)
      .frame(maxWidth: .infinity, minHeight: 58)
      .background(RoundedRectangle(cornerRadius: 14).fill(configuration.isPressed ? Color.vaultDark : tint))
  }
}

struct SecondaryButton: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.font(.atkinson(18, .bold)).foregroundStyle(Color.ink)
      .frame(maxWidth: .infinity, minHeight: 58)
      .background(RoundedRectangle(cornerRadius: 14).fill(configuration.isPressed ? Color.neutralTint : Color.ground))
      .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.ink, lineWidth: 2))
  }
}

struct Panel<Content: View>: View {
  @ViewBuilder var content: Content
  var body: some View {
    VStack(alignment: .leading, spacing: 12) { content }
      .padding(20).frame(maxWidth: .infinity, alignment: .leading)
      .background(RoundedRectangle(cornerRadius: 20).fill(Color.surface))
      .overlay(RoundedRectangle(cornerRadius: 20).stroke(Color.line))
  }
}

/// Status is always a word plus an icon; colour is never the only signal.
struct StatusChip: View {
  let text: String, icon: String, fg: Color, bg: Color
  var body: some View {
    Label(text, systemImage: icon).font(.atkinson(15, .bold)).foregroundStyle(fg)
      .padding(.horizontal, 12).padding(.vertical, 6).background(Capsule().fill(bg))
  }
}

struct TokenChip: View {
  let label: String
  var byPerson = false
  var body: some View {
    Text(label).font(.atkinson(15, .bold)).foregroundStyle(byPerson ? Color.person : Color.coveredInk)
      .padding(.horizontal, 10).padding(.vertical, 3)
      .background(Capsule().fill(byPerson ? Color.personTint : Color.coveredTint))
      .accessibilityLabel("Covered: \(label)")
  }
}

/// "[PERSON_NAME_1]" -> "Name 1"
func friendlyToken(_ token: String) -> String {
  let inner = token.trimmingCharacters(in: CharacterSet(charactersIn: "[]"))
  let parts = inner.split(separator: "_")
  guard let n = parts.last else { return token }
  let names = ["PERSON_NAME": "Name", "DATE_OF_BIRTH": "Date of birth", "SSN": "SSN", "INSURANCE_ID": "Insurance ID",
               "ADDRESS": "Address", "ACCOUNT_NUMBER": "Account number", "PHONE": "Phone", "EMAIL": "Email", "OTHER": "Covered by you"]
  return "\(names[parts.dropLast().joined(separator: "_")] ?? "Covered") \(n)"
}

/// Wraps children onto lines, like text.
struct FlowLayout: Layout {
  var spacing: CGFloat = 6, lineSpacing: CGFloat = 6
  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    rows(proposal.width ?? .infinity, subviews).size
  }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (i, p) in rows(bounds.width, subviews).points.enumerated() {
      subviews[i].place(at: CGPoint(x: bounds.minX + p.x, y: bounds.minY + p.y), proposal: .unspecified)
    }
  }
  private func rows(_ width: CGFloat, _ subviews: Subviews) -> (size: CGSize, points: [CGPoint]) {
    var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0, maxX: CGFloat = 0
    var pts: [CGPoint] = []
    for s in subviews {
      let sz = s.sizeThatFits(.unspecified)
      if x > 0 && x + sz.width > width { x = 0; y += rowH + lineSpacing; rowH = 0 }
      pts.append(CGPoint(x: x, y: y)); x += sz.width + spacing; rowH = max(rowH, sz.height); maxX = max(maxX, x)
    }
    return (CGSize(width: min(maxX, width), height: y + rowH), pts)
  }
}
