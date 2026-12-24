import { describe, it, expect } from "vitest";
import { isValidAnalysis } from "../analysisGuard";

const VALID = {
  featureId: null,
  summary: "Fixed a bug",
  changedFiles: [{ path: "src/foo.ts", changeType: "modified", riskLevel: "low" }],
  risks: [{ title: "None", severity: "low", reason: "small change" }],
  nextSteps: [{ text: "Write tests" }],
};

describe("isValidAnalysis", () => {
  it("returns true for a fully valid analysis", () => {
    expect(isValidAnalysis(VALID)).toBe(true);
  });

  it("returns true with featureId as a string", () => {
    expect(isValidAnalysis({ ...VALID, featureId: "feat-1" })).toBe(true);
  });

  it("returns true with optional featureGuess set", () => {
    expect(isValidAnalysis({ ...VALID, featureGuess: "auth rewrite" })).toBe(true);
  });

  it("returns true with empty arrays", () => {
    expect(isValidAnalysis({ ...VALID, changedFiles: [], risks: [], nextSteps: [] })).toBe(true);
  });

  it("returns false for null", () => {
    expect(isValidAnalysis(null)).toBe(false);
  });

  it("returns false for a string", () => {
    expect(isValidAnalysis("analysis")).toBe(false);
  });

  it("returns false when summary is missing", () => {
    const { summary: _, ...rest } = VALID;
    expect(isValidAnalysis(rest)).toBe(false);
  });

  it("returns false when summary is not a string", () => {
    expect(isValidAnalysis({ ...VALID, summary: 42 })).toBe(false);
  });

  it("returns false when changedFiles is not an array", () => {
    expect(isValidAnalysis({ ...VALID, changedFiles: "oops" })).toBe(false);
  });

  it("returns false when risks is not an array", () => {
    expect(isValidAnalysis({ ...VALID, risks: null })).toBe(false);
  });

  it("returns false when nextSteps is not an array", () => {
    expect(isValidAnalysis({ ...VALID, nextSteps: {} })).toBe(false);
  });

  it("returns false when a nextStep is null", () => {
    expect(isValidAnalysis({ ...VALID, nextSteps: [null] })).toBe(false);
  });

  it("returns false when a nextStep has no text field", () => {
    expect(isValidAnalysis({ ...VALID, nextSteps: [{ label: "foo" }] })).toBe(false);
  });

  it("returns false when a nextStep text is not a string", () => {
    expect(isValidAnalysis({ ...VALID, nextSteps: [{ text: 123 }] })).toBe(false);
  });

  it("returns false when changedFiles contains a non-object", () => {
    expect(isValidAnalysis({ ...VALID, changedFiles: ["not-an-object"] })).toBe(false);
  });
});
