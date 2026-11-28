// Which cloud models to use comes from Firebase Remote Config, so a model can be swapped
// without shipping a new build. Defaults keep the app working if Remote Config is empty or slow.
import type { FirebaseApp } from 'firebase/app';

export const MODEL_DEFAULTS = {
  cloud_model: 'gemini-3.5-flash',
  cloud_fallback_model: 'gemini-3.5-flash-lite',
  explain_cloud_model: 'gemini-3.5-flash-lite',
  // How long the review model thinks before answering. 'low' gives a thought summary to show while waiting;
  // 'minimal' is fastest. Change it in Remote Config without a new build.
  cloud_thinking_level: 'low',
};
const THINKING = ['minimal', 'low', 'medium', 'high'] as const;
export type Thinking = (typeof THINKING)[number];
type Key = keyof typeof MODEL_DEFAULTS;

export interface ModelConfig {
  audit: string;
  auditFallback: string;
  explain: string;
  thinking: Thinking;
  source: 'remote' | 'default';
}

export function resolveModels(values: Partial<Record<Key, string>>, source: ModelConfig['source']): ModelConfig {
  const pick = (k: Key) => values[k]?.trim() || MODEL_DEFAULTS[k];
  const level = values.cloud_thinking_level?.trim().toLowerCase() as Thinking;
  const thinking = THINKING.includes(level) ? level : (MODEL_DEFAULTS.cloud_thinking_level as Thinking);
  return { audit: pick('cloud_model'), auditFallback: pick('cloud_fallback_model'), explain: pick('explain_cloud_model'), thinking, source };
}

export async function loadModelConfig(app: FirebaseApp, timeoutMs = 3000): Promise<ModelConfig> {
  try {
    const { getRemoteConfig, fetchAndActivate, getValue } = await import('firebase/remote-config');
    const rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = 10 * 60 * 1000;
    rc.defaultConfig = MODEL_DEFAULTS;
    await Promise.race([fetchAndActivate(rc), new Promise((r) => setTimeout(r, timeoutMs))]);
    const values = Object.fromEntries((Object.keys(MODEL_DEFAULTS) as Key[]).map((k) => [k, getValue(rc, k).asString()]));
    const fromRemote = (Object.keys(MODEL_DEFAULTS) as Key[]).some((k) => getValue(rc, k).getSource() === 'remote');
    return resolveModels(values, fromRemote ? 'remote' : 'default');
  } catch {
    return resolveModels({}, 'default');
  }
}
