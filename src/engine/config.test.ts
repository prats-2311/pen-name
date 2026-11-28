import { describe, it, expect } from 'vitest';
import { resolveModels, MODEL_DEFAULTS } from './config';

describe('resolveModels', () => {
  it('uses Remote Config values when set', () => {
    expect(resolveModels({ cloud_model: 'gemini-x', cloud_fallback_model: 'gemini-y', explain_cloud_model: 'gemini-z' }, 'remote')).toEqual({
      audit: 'gemini-x', auditFallback: 'gemini-y', explain: 'gemini-z', thinking: 'low', source: 'remote',
    });
  });
  it('falls back to defaults for blank or missing values', () => {
    expect(resolveModels({ cloud_model: '  ' }, 'default')).toEqual({
      audit: MODEL_DEFAULTS.cloud_model, auditFallback: MODEL_DEFAULTS.cloud_fallback_model, explain: MODEL_DEFAULTS.explain_cloud_model, thinking: 'low', source: 'default',
    });
  });
});

describe('cloud thinking level', () => {
  it('defaults to low, so there is a thought summary to show', () => {
    expect(resolveModels({}, 'default').thinking).toBe('low');
  });
  it('takes low, medium or high from Remote Config, in any casing', () => {
    expect(resolveModels({ cloud_thinking_level: ' MINIMAL ' }, 'remote').thinking).toBe('minimal');
    expect(resolveModels({ cloud_thinking_level: 'high' }, 'remote').thinking).toBe('high');
  });
  it('ignores a value it does not know', () => {
    expect(resolveModels({ cloud_thinking_level: 'turbo' }, 'remote').thinking).toBe('low');
  });
});
