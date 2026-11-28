// Gemini's thought summaries arrive as "**Heading**\n\ntext" sections that grow while it works.
// The waiting screen shows only the newest section.
export function latestThought(summary: string): { title: string | null; body: string } | null {
  const text = summary.trim();
  if (!text) return null;
  const sections = text.split(/(?=\*\*[^*\n]+\*\*)/);
  const last = sections[sections.length - 1].trim();
  const m = last.match(/^\*\*([^*\n]+)\*\*\s*([\s\S]*)$/);
  return m ? { title: m[1].trim(), body: m[2].trim() } : { title: null, body: last };
}
