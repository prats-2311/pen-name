export interface SampleBill {
  id: string;
  title: string;
  facility: string;
  patientLabel: string;
  printedTotal: string;
  lines: string[];
  text: string;
}

export const SAMPLE_BILLS: SampleBill[] = [
  {
    id: 'er-visit',
    title: 'Emergency room visit',
    facility: 'Memorial Regional',
    patientLabel: 'Maria Alvarez',
    printedTotal: '$4,812.00',
    lines: [
      'MEMORIAL REGIONAL HEALTH SYSTEM',
      'Patient: Maria Alvarez   DOB: 06/14/1982',
      'SSN: 914-00-2817   Insurance ID: AET-441092',
      'Address: 742 Oak Street, Austin, TX 78701',
      'Phone: (512) 555-0194   Email: maria.alvarez@example.com',
      'Account #: MRH-882019   Billing Date: 11/04/2026',
      'Attending: Dr. Patel',
      '',
      'CPT 99285  Emergency Dept Visit, Level 5          $2,450.00',
      'CPT 99285  Emergency Dept Physician Review, L5    $1,850.00',
      'CPT 80053  Comprehensive Metabolic Panel            $420.00',
      'RX 00045   Acetaminophen 500mg                       $92.00',
      '',
      'TOTAL BALANCE DUE                                 $4,812.00',
    ],
    text: '',
  },
  {
    id: 'lab-imaging',
    title: 'Outpatient lab & imaging',
    facility: 'Valley Diagnostics',
    patientLabel: 'David Chen',
    printedTotal: '$1,940.00',
    lines: [
      'VALLEY DIAGNOSTICS CENTER',
      'Patient: David Chen   DOB: 09/23/1975',
      'SSN: 928-00-4311   Insurance ID: UHC-773910',
      'Address: 215 Pine Avenue, San Jose, CA 95112',
      'Phone: (415) 555-0138   Email: david.chen@example.com',
      'Account #: VDC-304912   Billing Date: 11/10/2026',
      '',
      'CPT 71046  Chest X-Ray, 2 Views                     $540.00',
      'CPT 80053  Comprehensive Metabolic Panel            $380.00',
      'CPT 36415  Venipuncture                             $120.00',
      '',
      'TOTAL BALANCE DUE                                 $1,940.00',
    ],
    text: '',
  },
  {
    id: 'urgent-care',
    title: 'Urgent care & pharmacy',
    facility: 'Oakridge Clinic',
    patientLabel: 'Priya Nair',
    printedTotal: '$865.00',
    lines: [
      'OAKRIDGE URGENT CARE & PHARMACY',
      'Patient: Priya Nair   DOB: 02/08/1991',
      'SSN: 933-00-7720   Insurance ID: CIG-550184',
      'Address: 88 Cedar Court, Naperville, IL 60540',
      'Phone: (312) 555-0172   Email: priya.nair@example.com',
      'Account #: OUC-619204   Billing Date: 11/12/2026',
      '',
      'CPT 99204  Outpatient Visit, Extended               $485.00',
      'CPT 87880  Strep Assay Rapid Test                    $95.00',
      'RX 00312   Amoxicillin 500mg                        $285.00',
      '',
      'TOTAL BALANCE DUE                                   $865.00',
    ],
    text: '',
  },
  {
    id: 'mammo',
    title: 'Screening mammogram',
    facility: 'Riverbend Imaging',
    patientLabel: 'Grace Liu',
    printedTotal: '$250.00',
    lines: [
      'RIVERBEND IMAGING CENTER',
      'Patient: Grace Liu   DOB: 03/19/1972',
      'Member ID: AET-5531902   Account #: RIC-44120',
      'Address: 15 Maple Row, Raleigh, NC 27601',
      'Service Date: 11/02/2026',
      '',
      'CPT 77067  Screening Mammography, Bilateral       $250.00',
      '',
      'TOTAL BALANCE DUE                                 $250.00',
    ],
    text: '',
  },
].map((b) => ({ ...b, text: b.lines.join('\n') }));

const EOB_LINES = [
  'AETNA HEALTH PLAN — EXPLANATION OF BENEFITS',
  'Member ID: AET-441092   Claim Date: 11/04/2026',
  'Dear Maria Alvarez, your claim from Memorial Regional Health System has been processed.',
  'CPT 99285  Emergency Dept Visit, Level 5          $2,450.00',
  'CPT 99285  Emergency Dept Physician Review, L5    $1,850.00',
  'CPT 80053  Comprehensive Metabolic Panel            $420.00',
  'RX 00045   Acetaminophen 500mg                       $92.00',
  'Amount you owe: $4,812.00',
];

export const SAMPLE_EOB: SampleBill = {
  id: 'eob',
  title: 'Insurance Explanation of Benefits',
  facility: 'Aetna Health Plan',
  patientLabel: 'Maria Alvarez',
  printedTotal: '$4,812.00',
  lines: EOB_LINES,
  text: EOB_LINES.join('\n'),
};

/** Renders a realistic synthetic medical bill PNG image from text lines, mirroring src/spike/spike.ts. */
export function drawBillImage(lines: string[]): { dataUrl: string; base64: string } | null {
  if (typeof document === 'undefined' || (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent))) {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 920;
  canvas.height = Math.max(480, 80 + lines.length * 34);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#161B22';
  ctx.font = '20px "Courier New", monospace';
  lines.forEach((line, i) => {
    ctx.fillText(line, 24, 44 + i * 34);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1] ?? '';
  return { dataUrl, base64 };
}
