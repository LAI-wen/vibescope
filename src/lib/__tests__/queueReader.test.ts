import { describe, it, expect } from "vitest";
import { isValidAnalysis } from "../analysisGuard";

describe("isValidAnalysis", () => {
  const valid = {
    featureId: null,
    summary: "Added login page",
    changedFiles: [{ path: "src/Login.tsx", changeType: "created", riskLevel: "low" }],
    risks: [{ title: "Auth flow", severity: "medium", reason: "Needs review" }],
    nextSteps: [{ text: "Write tests" }],
  };

  it("returns true for valid analysis", () => {
    expect(isValidAnalysis(valid)).toBe(true);
  });

  it("returns true when featureId is a string", () => {
    expect(isValidAnalysis({ ...valid, featureId: "feat-123" })).toBe(true);
  });

  it("returns false for null", () => {
    expect(isValidAnalysis(null)).toBe(false);
  });

  it("returns false for non-object", () => {
    expect(isValidAnalysis("string")).toBe(false);
    expect(isValidAnalysis(42)).toBe(false);
  });

  it("returns false when summary is missing", () => {
    const { summary: _s, ...rest } = valid;
    expect(isValidAnalysis(rest)).toBe(false);
  });

  it("returns false when summary is not a string", () => {
    expect(isValidAnalysis({ ...valid, summary: 123 })).toBe(false);
  });

  it("returns false when changedFiles is not an array", () => {
    expect(isValidAnalysis({ ...valid, changedFiles: "not-array" })).toBe(false);
  });

  it("returns false when changedFiles contains a null element", () => {
    expect(isValidAnalysis({ ...valid, changedFiles: [null] })).toBe(false);
  });

  it("returns false when risks is not an array", () => {
    expect(isValidAnalysis({ ...valid, risks: {} })).toBe(false);
  });

  it("returns false when nextSteps is not an array", () => {
    expect(isValidAnalysis({ ...valid, nextSteps: undefined })).toBe(false);
  });

  it("returns false when a nextStep has no text property", () => {
    expect(isValidAnalysis({ ...valid, nextSteps: [{ id: "x" }] })).toBe(false);
  });

  it("returns true with optional featureGuess", () => {
    expect(isValidAnalysis({ ...valid, featureGuess: "New feature" })).toBe(true);
  });

  it("returns true with empty arrays", () => {
    expect(isValidAnalysis({ ...valid, changedFiles: [], risks: [], nextSteps: [] })).toBe(true);
  });
});
