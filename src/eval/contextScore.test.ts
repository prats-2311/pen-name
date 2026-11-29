import { describe, it, expect } from 'vitest';
import { scoreCase } from './contextScore';
import type { Finding } from '../engine/types';

const f = (line: string, issue: string, reason: string): Finding => ({ line, issue, reason, amount: 0, confidence: 'medium', source: 'cloud' });
const mammo = f('CPT 77067 Screening Mammography $250.00', 'Screening may be covered', 'A screening mammogram is usually free at age 44 as preventive care.');
const generic = f('CPT 77067 Screening Mammography $250.00', 'Price looks high', 'This charge seems high for the service.');
const psa = f('HCPCS G0103 PSA Screening $95.00', 'Code may not match the patient', 'A PSA screening is usually billed for male patients; the patient is female.');

describe('A/B scoring', () => {
  it('a free-screening case needs the code and a free/preventive reason', () => {
    expect(scoreCase({ kind: 'free-screening', code: '77067' }, [mammo]).hit).toBe(true);
    expect(scoreCase({ kind: 'free-screening', code: '77067' }, [generic]).hit).toBe(false);
    expect(scoreCase({ kind: 'free-screening', code: '82274' }, [mammo]).hit).toBe(false);
  });
  it('the same claim at the wrong age is a false alarm', () => {
    expect(scoreCase({ kind: 'not-free-screening', code: '77067' }, [mammo]).falseAlarm).toBe(true);
    expect(scoreCase({ kind: 'not-free-screening', code: '77067' }, [generic]).falseAlarm).toBe(false);
  });
  it('sex mismatch needs the code and a sex reason; on the control it is a false alarm', () => {
    expect(scoreCase({ kind: 'sex-mismatch', code: 'G0103' }, [psa]).hit).toBe(true);
    expect(scoreCase({ kind: 'no-sex-mismatch', code: 'G0103' }, [psa]).falseAlarm).toBe(true);
    expect(scoreCase({ kind: 'sex-mismatch', code: 'G0103' }, []).hit).toBe(false);
  });
  it('duplicates and clean bills', () => {
    const dup = f('CPT 80053 Metabolic Panel $420.00', 'Same code billed twice', 'CPT 80053 appears twice.');
    expect(scoreCase({ kind: 'duplicate', code: '80053' }, [dup]).hit).toBe(true);
    expect(scoreCase({ kind: 'clean' }, [dup]).falseAlarm).toBe(false);
    expect(scoreCase({ kind: 'clean' }, [mammo]).falseAlarm).toBe(true);
  });
});
