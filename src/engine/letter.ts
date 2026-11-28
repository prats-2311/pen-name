// Gemini writes the letter from the covered text, but it never sees what the on-device checks found.
// Those findings are added on the device so the letter names every problem; Gemini's own text is unchanged.
import type { Finding } from './types';

export const DEVICE_FINDINGS_INTRO = 'I also checked the bill myself and found:';

const SIGN_OFF = /\n\s*(Sincerely|Regards|Best regards|Kind regards|Thank you|Yours)[^\n]*\n[\s\S]*$/i;

function alreadyCovered(letter: string, f: Finding): boolean {
  const code = f.line.match(/\b(?:CPT|HCPCS|RX)?\s*([A-Z]?\d{4,5})\b/i)?.[1];
  if (code && letter.includes(code)) return true;
  const money = f.line.match(/\$[\d,]+\.\d{2}/)?.[0];
  return !!money && letter.includes(money);
}

export function withDeviceFindings(letter: string, findings: Finding[]): string {
  const add = findings.filter((f) => f.source === 'device' && !alreadyCovered(letter, f));
  if (add.length === 0) return letter;
  const para =
    `${DEVICE_FINDINGS_INTRO}\n` + add.map((f) => `- ${f.issue}: ${f.reason}`).join('\n');
  const m = letter.match(SIGN_OFF);
  if (!m || m.index === undefined) return `${letter.trimEnd()}\n\n${para}`;
  return `${letter.slice(0, m.index).trimEnd()}\n\n${para}\n\n${letter.slice(m.index).trimStart()}`;
}
