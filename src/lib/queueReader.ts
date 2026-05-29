import { nanoid } from "nanoid";
import { putSession, getSession, getAllProjects } from "./db";
import { QUEUE_SERVER } from "./config";
import { useAppStore } from "../store/useAppStore";
import type { Feature, Session } from "../types/index";

export function syncFeatures(features: Feature[]): void {
  fetch(`${QUEUE_SERVER}/api/features`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(features),
  }).catch(() => {/* best-effort */});
}

type RawAnalysis = {
  featureId: string | null;
  featureGuess?: string | null;
  summary: string;
  changedFiles: Session["changedFiles"];
  risks: Session["risks"];
  nextSteps: Array<{ text: string }>;
};

function isValidAnalysis(obj: unknown): obj is RawAnalysis {
  if (!obj || typeof obj !== "object") return false;
  const a = obj as Record<string, unknown>;
  return (
    typeof a.summary === "string" &&
    Array.isArray(a.changedFiles) &&
    (a.changedFiles as unknown[]).every((f) => f !== null && typeof f === "object") &&
    Array.isArray(a.risks) &&
    (a.risks as unknown[]).every((r) => r !== null && typeof r === "object") &&
    Array.isArray(a.nextSteps) &&
    (a.nextSteps as unknown[]).every((s) => s !== null && typeof s === "object" && typeof (s as Record<string, unknown>).text === "string")
  );
}

type QueueItem = {
  file: string;
  data: {
    commitHash: string;
    commitMessage: string;
    projectDir: string;
    branch?: string;
    tool?: string;
    durationSecs?: number;
    turns?: number;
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

// Per-file retry counts — reset only when the item is successfully processed or deleted
const _retries = new Map<string, number>();
const MAX_RETRIES = 3;

// Projects cache — avoids re-reading IDB on every drain cycle (every 30s)
let _cachedProjects: import("../types/index").Project[] | null = null;
let _draining = false;

export function setupProjectsCache(): () => void {
  const handler = (e: Event) => {
    if ((e as CustomEvent).detail?.store === "projects") _cachedProjects = null;
  };
  window.addEventListener("vs-db-changed", handler);
  return () => window.removeEventListener("vs-db-changed", handler);
}

export async function drainQueue(activeProjectId: string | null): Promise<number> {
  if (_draining) return 0;
  _draining = true;
  try {
  let res: Response;
  // Use cache to avoid re-reading IDB on every drain cycle; invalidated on project changes
  if (!_cachedProjects) _cachedProjects = await getAllProjects().catch(() => []);
  const allProjects = _cachedProjects;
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
  let failed = 0;
  const newSessions: Session[] = [];

  for (const { file, data } of items) {
    try {
      const rawAnalysis = data.analysis;
      const analysis: RawAnalysis | undefined = isValidAnalysis(rawAnalysis) ? rawAnalysis : undefined;
      const isPending = data.status === "pending" || !analysis;
      // Match commit's projectDir to a project's repoPath; fall back to activeProjectId
      const matchedProject = allProjects.find(
        (p) => p.repoPath && data.projectDir &&
               p.repoPath.replace(/\/$/, "") === data.projectDir.replace(/\/$/, "")
      );
      const resolvedProjectId = matchedProject?.id ?? activeProjectId;
      if (!resolvedProjectId) {
        await fetch(`${QUEUE_SERVER}/api/queue/${encodeURIComponent(file)}`, { method: "DELETE" }).catch(() => {});
        continue;
      }
      const analysisNote = !analysis && rawAnalysis
        ? "Analysis output was malformed — check ~/.vibescope/hook.log"
        : data.analysisNote;
      const session: Session = {
        id: data.commitHash,
        projectId: resolvedProjectId,
        projectDir: data.projectDir,
        featureId: analysis?.featureId ?? undefined,
        featureGuess: analysis?.featureGuess ?? undefined,
        branch: data.branch,
        tool: data.tool,
        durationSecs: data.durationSecs,
        turns: data.turns,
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
        analysisNote,
      };
      // Idempotency: skip only if existing session is already done/error.
      // If existing is pending and we now have a full analysis, overwrite it.
      const existing = await getSession(data.commitHash);
      const shouldWrite = !existing || (existing.status === "pending" && !isPending);
      if (shouldWrite) {
        await putSession(session);
        if (!existing) newSessions.push(session);
      }
      processed++;
      _retries.delete(file);
      await fetch(`${QUEUE_SERVER}/api/queue/${encodeURIComponent(file)}`, {
        method: "DELETE",
      }).catch(() => {});
    } catch {
      const retries = (_retries.get(file) ?? 0) + 1;
      _retries.set(file, retries);
      if (retries >= MAX_RETRIES) {
        _retries.delete(file);
        await fetch(`${QUEUE_SERVER}/api/queue/${encodeURIComponent(file)}`, { method: "DELETE" }).catch(() => {});
        const hash = file.replace(/\.json$/, "").slice(0, 7);
        useAppStore.getState().setToast({
          title: "Session dropped",
          body: `Commit ${hash} failed 3 times and was removed — check ~/.vibescope/hook.log`,
          sessionId: null,
        });
        continue; // already toasted; don't count toward the generic error toast
      }
      failed++;
    }
  }

  if (failed > 0) {
    useAppStore.getState().setToast({
      title: "Queue processing error",
      body: `${failed} session${failed > 1 ? "s" : ""} failed — check ~/.vibescope/hook.log`,
      sessionId: null,
    });
  }

  // Send notification for each new done session
  const electronAPI = (window as Window).electronAPI;
  for (const s of newSessions) {
    const failed = s.status === "pending";
    const highRiskFiles = (s.risks ?? [])
      .filter((r) => r.severity === "high")
      .map((r) => r.title);
    if (electronAPI?.notifyAnalysisComplete) {
      const matchedProject = allProjects.find((p) => p.id === s.projectId);
      electronAPI.notifyAnalysisComplete({
        sessionId: s.id,
        projectName: matchedProject?.name ?? "",
        highRiskFiles,
        summary: s.summary ?? "",
        failed,
        failureReason: s.analysisNote,
        notifyHighRisk: (localStorage.getItem("vs-notify-high-risk") ?? "true") === "true",
        notifyAll: (localStorage.getItem("vs-notify-all") ?? "true") === "true",
        notifyFailures: (localStorage.getItem("vs-notify-failures") ?? "true") === "true",
      });
    } else {
      const highRisks = highRiskFiles.length;
      const body = failed
        ? s.analysisNote ?? "Analysis pending until Claude quota returns"
        : highRisks > 0
          ? `${highRisks} high-risk item${highRisks > 1 ? "s" : ""} — tap to review`
          : (s.summary ?? "").slice(0, 80);
      fetch(`${QUEUE_SERVER}/api/notify-os`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: s.title, body }),
      }).catch(() => {/* best-effort */});
    }
  }

  return processed;
  } finally {
    _draining = false;
  }
}
