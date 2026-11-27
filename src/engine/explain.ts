// "What is this charge?" The one step that uses the SDK's automatic fallback (PREFER_ON_DEVICE):
// Gemini Nano answers on the device when it can, the cloud answers when it can't. That is safe
// here because the input is only a billing code and its description, never a personal detail.
import { parseCharges } from './billChecks';

export interface ExplainDeps {
  ask: (prompt: string) => Promise<{ text: string; inferenceSource: 'on_device' | 'in_cloud' | undefined }>;
}

export async function explainCharge(line: string, deps: ExplainDeps) {
  const [charge] = parseCharges(line);
  if (!charge || /\[[A-Z_]+_\d+\]/.test(line)) throw new Error('Only a charge line can be explained');
  const res = await deps.ask(
    `In two short, plain sentences for a patient, explain what this medical bill item usually is and when it is normally charged. ` +
      `Do not give legal or medical advice.\n\n${charge.code} ${charge.description}`,
  );
  return { text: res.text.trim(), inferenceSource: res.inferenceSource };
}
