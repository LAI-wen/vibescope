import type { ChangedFile } from "../types/index";

export type HeatDir = {
  name: string;
  files: Array<{
    name: string;
    weight: number;   // 0–1, based on riskLevel
    churn: string;    // human-readable label e.g. "high risk" | "medium risk" | "low risk"
    label: string;    // changeType e.g. "modified"
  }>;
};

export type HeatmapData = {
  dirs: HeatDir[];
  stats: {
    files: number;
    added: number;    // count of created files
    removed: number;  // count of deleted files
  };
  risk: {
    level: "low" | "medium" | "high";
    headline: string;
    notes: Array<{ kind: "warn" | "ok" | "info"; text: string }>;
  } | null;
};

const RISK_WEIGHT: Record<string, number> = { low: 0.2, medium: 0.55, high: 0.9 };

export function buildHeatmap(files: ChangedFile[]): HeatmapData {
  const dirMap = new Map<string, HeatDir["files"]>();

  for (const f of files) {
    const parts = f.path.split("/");
    const fileName = parts.pop() ?? f.path;
    const dirName = parts.length > 0 ? parts.join("/") : "(root)";

    if (!dirMap.has(dirName)) dirMap.set(dirName, []);
    dirMap.get(dirName)!.push({
      name: fileName,
      weight: RISK_WEIGHT[f.riskLevel] ?? 0.2,
      churn: `${f.riskLevel} risk`,
      label: f.changeType,
    });
  }

  const dirs: HeatDir[] = Array.from(dirMap.entries()).map(([name, files]) => ({ name, files }));

  const highRiskFiles = files.filter((f) => f.riskLevel === "high");
  const mediumRiskFiles = files.filter((f) => f.riskLevel === "medium");

  let risk: HeatmapData["risk"] = null;
  if (highRiskFiles.length > 0) {
    risk = {
      level: "high",
      headline: `${highRiskFiles.length} high-risk file${highRiskFiles.length > 1 ? "s" : ""} changed`,
      notes: [
        ...highRiskFiles.map((f) => ({ kind: "warn" as const, text: f.path.split("/").pop() ?? f.path })),
        ...(mediumRiskFiles.length > 0
          ? [{ kind: "info" as const, text: `${mediumRiskFiles.length} medium-risk file${mediumRiskFiles.length > 1 ? "s" : ""}` }]
          : []),
      ],
    };
  } else if (mediumRiskFiles.length > 0) {
    risk = {
      level: "medium",
      headline: `${mediumRiskFiles.length} medium-risk file${mediumRiskFiles.length > 1 ? "s" : ""} changed`,
      notes: mediumRiskFiles.map((f) => ({ kind: "warn" as const, text: f.path.split("/").pop() ?? f.path })),
    };
  } else if (files.length > 0) {
    risk = {
      level: "low",
      headline: "Low-risk changes",
      notes: [{ kind: "ok", text: "All files are low risk" }],
    };
  }

  return {
    dirs,
    stats: {
      files: files.length,
      added: files.filter((f) => f.changeType === "created").length,
      removed: files.filter((f) => f.changeType === "deleted").length,
    },
    risk,
  };
}
