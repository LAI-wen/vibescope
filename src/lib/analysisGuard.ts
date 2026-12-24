import type { Session } from "../types/index";

export type RawAnalysis = {
  featureId: string | null;
  featureGuess?: string | null;
  summary: string;
  changedFiles: Session["changedFiles"];
  risks: Session["risks"];
  nextSteps: Array<{ text: string }>;
};

export function isValidAnalysis(obj: unknown): obj is RawAnalysis {
  if (!obj || typeof obj !== "object") return false;
  const a = obj as Record<string, unknown>;
  return (
    typeof a.summary === "string" &&
    Array.isArray(a.changedFiles) &&
    (a.changedFiles as unknown[]).every((f) => f !== null && typeof f === "object") &&
    Array.isArray(a.risks) &&
    (a.risks as unknown[]).every((r) => r !== null && typeof r === "object") &&
    Array.isArray(a.nextSteps) &&
    (a.nextSteps as unknown[]).every(
      (s) => s !== null && typeof s === "object" && typeof (s as Record<string, unknown>).text === "string"
    )
  );
}
