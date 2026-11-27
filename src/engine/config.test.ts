import { describe, it, expect } from 'vitest';
import { resolveModels, MODEL_DEFAULTS } from './config';

describe('resolveModels', () => {
  it('uses Remote Config values when set', () => {
    expect(resolveModels({ cloud_model: 'gemini-x', cloud_fallback_model: 'gemini-y', explain_cloud_model: 'gemini-z' }, 'remote')).toEqual({
      audit: 'gemini-x', auditFallback: 'gemini-y', explain: 'gemini-z', source: 'remote',
    });
  });
  it('falls back to defaults for blank or missing values', () => {
    expect(resolveModels({ cloud_model: '  ' }, 'default')).toEqual({
      audit: MODEL_DEFAULTS.cloud_model, auditFallback: MODEL_DEFAULTS.cloud_fallback_model, explain: MODEL_DEFAULTS.explain_cloud_model, source: 'default',
    });
  });
});
