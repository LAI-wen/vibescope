import { nanoid } from "nanoid";
import { putSession } from "./db";
import type { Feature, Session } from "../types/index";

export function syncFeatures(features: Feature[]): void {
  fetch("http://localhost:3333/api/features", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(features),
  }).catch(() => {/* best-effort */});
}

type QueueItem = {
  file: string;
  data: {
    commitHash: string;
    commitMessage: string;
    projectDir: string;
    analysis: {
      featureId: string | null;
      featureGuess?: string | null;
      summary: string;
      changedFiles: Session["changedFiles"];
      risks: Session["risks"];
      nextSteps: Array<{ text: string }>;
    };
    createdAt: string;
  };
};

export async function drainQueue(activeProjectId: string | null): Promise<number> {
  if (!activeProjectId) return 0;
  let res: Response;
  try {
    res = await fetch("http://localhost:3333/api/queue");
  } catch {
    return 0;
  }
  if (!res.ok) return 0;
  let items: QueueItem[];
  try {
    items = await res.json();
  } catch {
    return 0;
  }
  if (items.length === 0) return 0;

  let processed = 0;
  const newSessions: Session[] = [];

  for (const { file, data } of items) {
    try {
      const session: Session = {
        id: data.commitHash,
        projectId: activeProjectId,
        featureId: data.analysis.featureId ?? undefined,
        featureGuess: data.analysis.featureGuess ?? undefined,
        title: data.commitMessage.split("\n")[0].slice(0, 60),
        commitHash: data.commitHash,
        commitMessage: data.commitMessage,
        summary: data.analysis.summary,
        changedFiles: data.analysis.changedFiles,
        risks: data.analysis.risks,
        nextSteps: data.analysis.nextSteps.map((s) => ({
          id: nanoid(),
          text: s.text,
          done: false,
        })),
        status: "done",
        createdAt: data.createdAt,
      };
      await putSession(session);
      newSessions.push(session);
      processed++;
    } catch {
      // skip malformed item
    }
    await fetch(`http://localhost:3333/api/queue/${encodeURIComponent(file)}`, {
      method: "DELETE",
    }).catch(() => {
      // best-effort DELETE — item will be re-processed next cycle (idempotent via commitHash ID)
    });
  }

  // Send macOS notification for each new session
  for (const s of newSessions) {
    const highRisks = s.risks.filter((r) => r.severity === "high").length;
    const body = highRisks > 0
      ? `${highRisks} high-risk file${highRisks > 1 ? "s" : ""} changed — tap to review`
      : s.summary.slice(0, 80);
    fetch("http://localhost:3333/api/notify-os", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: s.title, body, subtitle: "VibeScope" }),
    }).catch(() => {/* best-effort */});
  }

  return processed;
}
