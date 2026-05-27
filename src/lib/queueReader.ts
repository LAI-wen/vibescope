import { nanoid } from "nanoid";
import { putSession } from "./db";
import type { Session } from "../types/index";

type QueueItem = {
  file: string;
  data: {
    commitHash: string;
    commitMessage: string;
    projectDir: string;
    analysis: {
      featureId: string | null;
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
  for (const { file, data } of items) {
    try {
      const session: Session = {
        id: data.commitHash,
        projectId: activeProjectId,
        featureId: data.analysis.featureId ?? undefined,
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
  return processed;
}
