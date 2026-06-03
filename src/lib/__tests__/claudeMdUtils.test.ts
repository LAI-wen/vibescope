import { describe, it, expect } from "vitest";
import {
  hasVibescopeSection,
  extractPromptSummary,
  injectVibescopeSection,
} from "../claudeMdUtils";

const MARKERS = {
  sectionStart: "<!-- VibeScope:standards:start -->",
  sectionEnd: "<!-- VibeScope:standards:end -->",
  summaryStart: "<!-- VibeScope:prompt-summary:start -->",
  summaryEnd: "<!-- VibeScope:prompt-summary:end -->",
};

describe("hasVibescopeSection", () => {
  it("returns false for empty string", () => {
    expect(hasVibescopeSection("")).toBe(false);
  });

  it("returns false for content without VibeScope markers", () => {
    expect(hasVibescopeSection("# My CLAUDE.md\nSome content")).toBe(false);
  });

  it("returns true when section start marker is present", () => {
    expect(hasVibescopeSection(MARKERS.sectionStart)).toBe(true);
  });
});

describe("extractPromptSummary", () => {
  it("returns null when no markers", () => {
    expect(extractPromptSummary("no markers here")).toBeNull();
  });

  it("returns null when only start marker", () => {
    expect(extractPromptSummary(MARKERS.summaryStart)).toBeNull();
  });

  it("extracts content between markers", () => {
    const content = `${MARKERS.summaryStart}\n- Rule 1\n- Rule 2\n${MARKERS.summaryEnd}`;
    expect(extractPromptSummary(content)).toBe("- Rule 1\n- Rule 2");
  });

  it("trims whitespace from extracted content", () => {
    const content = `${MARKERS.summaryStart}\n\n  - Rule\n\n${MARKERS.summaryEnd}`;
    expect(extractPromptSummary(content)).toBe("- Rule");
  });

  it("returns null when end marker appears before start", () => {
    const content = `${MARKERS.summaryEnd}\n${MARKERS.summaryStart}`;
    expect(extractPromptSummary(content)).toBeNull();
  });
});

describe("injectVibescopeSection", () => {
  it("appends section to empty string", () => {
    const result = injectVibescopeSection("", "- Rule", "## Docs");
    expect(result).toContain(MARKERS.sectionStart);
    expect(result).toContain(MARKERS.sectionEnd);
    expect(result).toContain("- Rule");
    expect(result).toContain("## Docs");
  });

  it("appends section to existing content without VibeScope section", () => {
    const result = injectVibescopeSection("# My notes\n", "- Rule", "## Docs");
    expect(result).toContain("# My notes");
    expect(result).toContain(MARKERS.sectionStart);
  });

  it("replaces existing VibeScope section, preserving surrounding content", () => {
    const existing = `# Manual notes\n\n${MARKERS.sectionStart}\nold\n${MARKERS.sectionEnd}\n\n# After`;
    const result = injectVibescopeSection(existing, "- New Rule", "## New Docs");
    expect(result).toContain("# Manual notes");
    expect(result).toContain("# After");
    expect(result).toContain("- New Rule");
    expect(result).not.toContain("old");
  });

  it("puts promptSummary between the prompt-summary markers", () => {
    const result = injectVibescopeSection("", "- My Rule", "## Full Doc");
    expect(result).toContain(`${MARKERS.summaryStart}\n- My Rule\n${MARKERS.summaryEnd}`);
  });
});
