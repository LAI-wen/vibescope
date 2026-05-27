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
  const items: QueueItem[] = await res.json();
  if (items.length === 0) return 0;

  for (const { file, data } of items) {
    const session: Session = {
      id: nanoid(),
      projectId: activeProjectId,
      featureId: data.analysis.featureId ?? undefined,
      title: data.commitMessage.split("\n")[0].slice(0, 60),
      commitHash: data.commitHash,
      commitMessage: data.commitMessage,
      summary: data.analysis.summary,
      changedFiles: data.analysis.changedFiles,
      risks: data.analysis.risks,
      nextSteps: data.analysis.nextSteps.map((s, i) => ({
        id: String(i + 1),
        text: s.text,
        done: false,
      })),
      status: "done",
      createdAt: data.createdAt,
    };
    await putSession(session);
    await fetch(`http://localhost:3333/api/queue/${encodeURIComponent(file)}`, {
      method: "DELETE",
    });
  }
  return items.length;
}
