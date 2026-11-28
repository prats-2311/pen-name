export const PII_TYPES = [
  'PERSON_NAME', 'DATE_OF_BIRTH', 'SSN', 'INSURANCE_ID', 'ADDRESS', 'ACCOUNT_NUMBER', 'PHONE', 'EMAIL', 'OTHER',
] as const;
export type PiiType = (typeof PII_TYPES)[number];
// Extra kinds a person can choose to cover through their privacy profile. Kept apart from PII_TYPES so the
// on-device model's schema and the eval are unchanged.
export const PROFILE_TYPES = ['PROVIDER_NAME', 'SERVICE_DATE'] as const;
export type ProfileType = (typeof PROFILE_TYPES)[number];
export const TOKEN_TYPES = [...PII_TYPES, ...PROFILE_TYPES] as const;
export type TokenType = PiiType | ProfileType;

export interface Detection {
  type: TokenType;
  value: string;
  source: 'rules' | 'nano' | 'both' | 'person' | 'profile';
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
  /** Time spent getting the App Check token before the request, measured separately from the model. */
  appCheckMs?: number;
}
