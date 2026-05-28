import { nanoid } from "nanoid";
import { putSession, getAllProjects } from "./db";
import { QUEUE_SERVER } from "./config";
import type { Feature, Session } from "../types/index";

export function syncFeatures(features: Feature[]): void {
  fetch(`${QUEUE_SERVER}/api/features`, {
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
    status?: "pending" | "done";
    analysisNote?: string;
    analysis?: {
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
  let res: Response;
  // Load all projects so we can match by repoPath
  const allProjects = await getAllProjects().catch(() => []);
  try {
    res = await fetch(`${QUEUE_SERVER}/api/queue`);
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
      const isPending = data.status === "pending" || !data.analysis;
      const analysis = data.analysis;
      // Match commit's projectDir to a project's repoPath; fall back to activeProjectId
      const matchedProject = allProjects.find(
        (p) => p.repoPath && data.projectDir &&
               p.repoPath.replace(/\/$/, "") === data.projectDir.replace(/\/$/, "")
      );
      const resolvedProjectId = matchedProject?.id ?? activeProjectId;
      if (!resolvedProjectId) {
        // No project to assign — delete to prevent queue clog, will reappear if user adds the project
        await fetch(`${QUEUE_SERVER}/api/queue/${encodeURIComponent(file)}`, { method: "DELETE" }).catch(() => {});
        continue;
      }
      const session: Session = {
        id: data.commitHash,
        projectId: resolvedProjectId,
        projectDir: data.projectDir,
        featureId: analysis?.featureId ?? undefined,
        featureGuess: analysis?.featureGuess ?? undefined,
        title: data.commitMessage.split("\n")[0].slice(0, 60),
        commitHash: data.commitHash,
        commitMessage: data.commitMessage,
        summary: analysis?.summary ?? "",
        changedFiles: analysis?.changedFiles ?? [],
        risks: analysis?.risks ?? [],
        nextSteps: analysis?.nextSteps.map((s) => ({
          id: nanoid(),
          text: s.text,
          done: false,
        })) ?? [],
        status: isPending ? "pending" : "done",
        createdAt: data.createdAt,
        analysisNote: data.analysisNote,
      };
      await putSession(session);
      newSessions.push(session);
      processed++;
      // Only delete from queue after confirmed IDB write
      await fetch(`${QUEUE_SERVER}/api/queue/${encodeURIComponent(file)}`, {
        method: "DELETE",
      }).catch(() => {/* best-effort — re-processed next cycle, idempotent via commitHash */});
    } catch {
      // skip malformed item — leave in queue for retry
    }
  }

  // Send macOS notification for each new session
  for (const s of newSessions) {
    const highRisks = (s.risks ?? []).filter((r) => r.severity === "high").length;
    const body = s.status === "pending"
      ? s.analysisNote ?? "Analysis pending until Claude quota returns"
      : highRisks > 0
        ? `${highRisks} high-risk file${highRisks > 1 ? "s" : ""} changed — tap to review`
        : (s.summary ?? "").slice(0, 80);
    // In Electron: use native IPC. In browser: fall back to server osascript endpoint.
    const electronAPI = (window as unknown as { electronAPI?: { notifyOS: (t: string, b: string) => void } }).electronAPI;
    if (electronAPI) {
      electronAPI.notifyOS(s.title, body);
    } else {
      fetch(`${QUEUE_SERVER}/api/notify-os`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: s.title, body }),
      }).catch(() => {/* best-effort */});
    }
  }

  return processed;
}
