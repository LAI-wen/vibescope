const SECTION_START = "<!-- VibeScope:standards:start -->";
const SECTION_END = "<!-- VibeScope:standards:end -->";
const SUMMARY_START = "<!-- VibeScope:prompt-summary:start -->";
const SUMMARY_END = "<!-- VibeScope:prompt-summary:end -->";

export function hasVibescopeSection(content: string): boolean {
  return content.includes(SECTION_START);
}

export function extractPromptSummary(content: string): string | null {
  const start = content.indexOf(SUMMARY_START);
  const end = content.indexOf(SUMMARY_END);
  if (start === -1 || end === -1 || end <= start) return null;
  return content.slice(start + SUMMARY_START.length, end).trim();
}

export function injectVibescopeSection(
  existing: string,
  promptSummary: string,
  fullDoc: string
): string {
  const section = [
    SECTION_START,
    "",
    SUMMARY_START,
    promptSummary,
    SUMMARY_END,
    "",
    fullDoc,
    "",
    SECTION_END,
  ].join("\n");

  if (existing.includes(SECTION_START)) {
    const before = existing.slice(0, existing.indexOf(SECTION_START));
    const endIdx = existing.indexOf(SECTION_END);
    const after = endIdx !== -1 ? existing.slice(endIdx + SECTION_END.length) : "";
    return (before + section + after).trimEnd() + "\n";
  }

  return existing.trimEnd() + (existing.length > 0 ? "\n\n" : "") + section + "\n";
}
