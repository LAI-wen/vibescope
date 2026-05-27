import { nanoid } from "nanoid";
import { SessionInputForm } from "../components/session/SessionInputForm";
import { mockAnalyzeSession } from "../lib/mockAnalyzer";
import { useAppStore } from "../store/useAppStore";
import { putSession } from "../lib/db";
import type { Session } from "../types/index";

export function NewSessionPage() {
  const { activeProjectId, navigateTo } = useAppStore();

  async function handleAnalyze(data: { prompt: string; aiResponse: string; diff: string }) {
    const projectId = activeProjectId;
    if (!projectId) {
      alert("Please select or create a project first.");
      return;
    }

    const id = nanoid();
    const titleLine = data.prompt.split("\n")[0].trim().slice(0, 60);

    const session: Session = {
      id,
      projectId,
      title: titleLine || "Untitled Session",
      prompt: data.prompt,
      aiResponse: data.aiResponse,
      summary: "",
      changedFiles: [],
      risks: [],
      nextSteps: [],
      status: "analyzing",
      createdAt: new Date().toISOString(),
    };

    await putSession(session);
    navigateTo("session-detail", { sessionId: id });

    const analyze = import.meta.env.VITE_OPENROUTER_API_KEY
      ? (await import("../lib/openRouterAnalyzer")).analyzeSession
      : mockAnalyzeSession;

    try {
      const result = await analyze(data);
      const done: Session = {
        ...session,
        summary: result.summary,
        changedFiles: result.changedFiles,
        risks: result.risks,
        nextSteps: result.nextSteps,
        status: "done",
      };
      await putSession(done);
    } catch {
      await putSession({ ...session, status: "error" });
    }
  }

  return (
    <div className="p-8">
      {!activeProjectId && (
        <div
          className="mb-4 text-xs rounded-lg px-3 py-2"
          style={{
            background: "rgba(0,229,204,0.08)",
            color: "#00e5cc",
            border: "1px solid rgba(0,229,204,0.2)",
          }}
        >
          Create or select a project in the sidebar first.
        </div>
      )}
      <SessionInputForm onAnalyze={handleAnalyze} />
    </div>
  );
}
