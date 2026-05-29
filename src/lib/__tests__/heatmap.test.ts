import { describe, it, expect } from "vitest";
import { buildHeatmap } from "../heatmap";
import type { ChangedFile } from "../../types/index";

function file(path: string, riskLevel: ChangedFile["riskLevel"], changeType: ChangedFile["changeType"] = "modified"): ChangedFile {
  return { path, riskLevel, changeType };
}

describe("buildHeatmap", () => {
  it("returns empty dirs and null risk for no files", () => {
    const result = buildHeatmap([]);
    expect(result.dirs).toEqual([]);
    expect(result.stats).toEqual({ files: 0, added: 0, removed: 0 });
    expect(result.risk).toBeNull();
  });

  it("groups files by directory", () => {
    const result = buildHeatmap([
      file("src/lib/foo.ts", "low"),
      file("src/lib/bar.ts", "low"),
      file("src/pages/Baz.tsx", "low"),
    ]);
    expect(result.dirs).toHaveLength(2);
    const lib = result.dirs.find((d) => d.name === "src/lib");
    expect(lib?.files).toHaveLength(2);
  });

  it("puts root files in (root)", () => {
    const result = buildHeatmap([file("README.md", "low")]);
    expect(result.dirs[0].name).toBe("(root)");
    expect(result.dirs[0].files[0].name).toBe("README.md");
  });

  it("assigns correct weights", () => {
    const result = buildHeatmap([
      file("a.ts", "low"),
      file("b.ts", "medium"),
      file("c.ts", "high"),
    ]);
    const files = result.dirs.find((d) => d.name === "(root)")!.files;
    expect(files.find((f) => f.name === "a.ts")?.weight).toBe(0.2);
    expect(files.find((f) => f.name === "b.ts")?.weight).toBe(0.55);
    expect(files.find((f) => f.name === "c.ts")?.weight).toBe(0.9);
  });

  it("reports high risk when high-risk files exist", () => {
    const result = buildHeatmap([
      file("danger.ts", "high"),
      file("ok.ts", "low"),
    ]);
    expect(result.risk?.level).toBe("high");
    expect(result.risk?.notes.some((n) => n.kind === "warn" && n.text === "danger.ts")).toBe(true);
  });

  it("includes medium-risk count note in high-risk summary", () => {
    const result = buildHeatmap([
      file("a.ts", "high"),
      file("b.ts", "medium"),
      file("c.ts", "medium"),
    ]);
    expect(result.risk?.level).toBe("high");
    const infoNote = result.risk?.notes.find((n) => n.kind === "info");
    expect(infoNote?.text).toMatch(/2 medium/);
  });

  it("reports medium risk when only medium files exist", () => {
    const result = buildHeatmap([file("a.ts", "medium"), file("b.ts", "medium")]);
    expect(result.risk?.level).toBe("medium");
    expect(result.risk?.headline).toMatch(/2 medium/);
  });

  it("reports low risk for only low-risk files", () => {
    const result = buildHeatmap([file("a.ts", "low")]);
    expect(result.risk?.level).toBe("low");
    expect(result.risk?.notes[0].kind).toBe("ok");
  });

  it("counts added and removed correctly", () => {
    const result = buildHeatmap([
      file("new.ts", "low", "created"),
      file("old.ts", "low", "deleted"),
      file("changed.ts", "low", "modified"),
    ]);
    expect(result.stats.added).toBe(1);
    expect(result.stats.removed).toBe(1);
    expect(result.stats.files).toBe(3);
  });
});
