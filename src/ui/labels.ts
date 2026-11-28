import type { Detection } from '../engine/types';

export const DETAIL_LABELS: Record<Detection['type'], string> = {
  PERSON_NAME: 'Name',
  DATE_OF_BIRTH: 'Date of birth',
  SSN: 'SSN',
  INSURANCE_ID: 'Insurance ID',
  ADDRESS: 'Address',
  ACCOUNT_NUMBER: 'Account number',
  PHONE: 'Phone',
  EMAIL: 'Email',
  PROVIDER_NAME: 'Doctor or hospital',
  SERVICE_DATE: 'Service date',
  OTHER: 'Covered by you',
};

export function detailLabel(type: Detection['type'] | string): string {
  return (DETAIL_LABELS as Record<string, string>)[type] ?? type.toLowerCase().replace(/_/g, ' ');
}
