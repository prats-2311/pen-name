export const PII_TYPES = [
  'PERSON_NAME', 'DATE_OF_BIRTH', 'SSN', 'INSURANCE_ID', 'ADDRESS', 'ACCOUNT_NUMBER', 'PHONE', 'EMAIL', 'OTHER',
] as const;
export type PiiType = (typeof PII_TYPES)[number];

export interface Detection {
  type: PiiType;
  value: string;
  source: 'rules' | 'nano' | 'both' | 'person';
}

export interface Finding {
  line: string;
  issue: string;
  reason: string;
  amount: number;
  confidence: 'low' | 'medium' | 'high';
  source: 'device' | 'cloud';
}

export interface AuditResult {
  findings: Finding[];
  letter: string;
  inferenceSource: 'in_cloud' | 'on_device' | undefined;
  sentChars: number;
  model: string;
  attempts: number;
}
