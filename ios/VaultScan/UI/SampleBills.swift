// Three fictional sample bills (SSNs start with 9, 555 phones, example.com). One has a duplicate code,
// one has a total that doesn't add up. Rendered to images so the whole on-device path runs, photo included.
import UIKit

struct SampleBill: Identifiable {
  let id: String, title: String, subtitle: String
  let lines: [String]
  var image: UIImage { renderBill(lines) }
}

let sampleBills: [SampleBill] = [
  SampleBill(id: "er", title: "Emergency room visit", subtitle: "Memorial Regional · $4,812.00", lines: [
    "MEMORIAL REGIONAL HEALTH SYSTEM",
    "Patient: Maria Alvarez   DOB: 06/14/1982",
    "SSN: 914-00-2817   Insurance ID: AET-441092",
    "Address: 742 Oak Street, Austin, TX 78705",
    "Account #: MRH-882019   Billing Date: 11/04/2026",
    "",
    "CPT 99285  Emergency Dept Visit, Level 5      $2,450.00",
    "CPT 99285  Emergency Dept Physician Review    $1,850.00",
    "CPT 80053  Comprehensive Metabolic Panel        $420.00",
    "RX 00045   Acetaminophen 500mg (2 tablets)       $92.00",
    "",
    "TOTAL BALANCE DUE                             $4,812.00",
  ]),
  SampleBill(id: "xray", title: "Urgent care, wrist X-ray", subtitle: "Northside Urgent Care · $1,385.00", lines: [
    "NORTHSIDE URGENT CARE",
    "Patient: Daniel Kowalski   DOB: 11/22/1968",
    "Member ID: UHC-901275   Account No: NUC-310442",
    "Phone: (212) 555-0147",
    "Statement Date: 10/18/2026",
    "",
    "CPT 99214  Office Visit, Established, Moderate  $310.00",
    "CPT 73110  X-Ray Wrist, 3 Views                 $540.00",
    "CPT 29125  Short Arm Splint Application         $380.00",
    "HCPCS J1885  Ketorolac Injection 15mg            $95.00",
    "",
    "TOTAL BALANCE DUE                             $1,385.00",
  ]),
  SampleBill(id: "mammo", title: "Screening mammogram", subtitle: "Riverbend Imaging · $250.00", lines: [
    "RIVERBEND IMAGING CENTER",
    "Patient: Grace Liu   DOB: 03/19/1972",
    "Member ID: AET-5531902   Account #: RIC-44120",
    "Address: 15 Maple Row, Raleigh, NC 27601",
    "Service Date: 11/02/2026",
    "",
    "CPT 77067  Screening Mammography, Bilateral       $250.00",
    "",
    "TOTAL BALANCE DUE                                 $250.00",
  ]),
  SampleBill(id: "lab", title: "Lab work after a check-up", subtitle: "Valley General · $640.00", lines: [
    "VALLEY GENERAL HOSPITAL",
    "Guarantor: Priya Raman   D.O.B.: 01/05/1992",
    "Social Security No: 913-23-4148   Policy #: BCBS-58642017",
    "Home Address: 3120 Cedar Ave, Austin, TX 78705",
    "MRN: VGH-123757-C",
    "",
    "CPT 80053  Comprehensive Metabolic Panel        $420.00",
    "CPT 85025  Complete Blood Count                 $160.00",
    "CPT 36415  Venipuncture                          $60.00",
    "",
    "TOTAL BALANCE DUE                               $640.00",
  ]),
]

func renderBill(_ lines: [String]) -> UIImage {
  let size = CGSize(width: 1000, height: 120 + CGFloat(lines.count) * 44)
  return UIGraphicsImageRenderer(size: size).image { ctx in
    UIColor.white.setFill(); ctx.fill(CGRect(origin: .zero, size: size))
    let attrs: [NSAttributedString.Key: Any] = [.font: UIFont.monospacedSystemFont(ofSize: 22, weight: .regular), .foregroundColor: UIColor.black]
    for (i, line) in lines.enumerated() { (line as NSString).draw(at: CGPoint(x: 40, y: 50 + CGFloat(i) * 44), withAttributes: attrs) }
  }
}
