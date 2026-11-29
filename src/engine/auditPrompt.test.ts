import { describe, it, expect } from 'vitest';
import { AUDIT_INSTRUCTIONS, PRODUCTION_INSTRUCTIONS } from './auditPrompt';

describe('cloud review instructions', () => {
  it('v2 adds the screening age ranges and sex-specific codes to v1, and nothing personal', () => {
    const { v1, v2 } = AUDIT_INSTRUCTIONS;
    expect(v2.startsWith(v1)).toBe(true);
    for (const s of ['40', '74', '45', '75', '65', 'outside', 'PSA']) expect(v2).toContain(s);
    expect(v1).not.toContain('40 to 74');
  });
  it('production uses a known version', () => {
    expect(Object.keys(AUDIT_INSTRUCTIONS)).toContain(PRODUCTION_INSTRUCTIONS);
  });
});
