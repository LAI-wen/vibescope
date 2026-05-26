import { nanoid } from "nanoid";
import { SessionInputForm } from "../components/session/SessionInputForm";
import { mockAnalyzeSession } from "../lib/mockAnalyzer";
import { useSessionStore } from "../store/useSessionStore";
import type { Session } from "../types/session";

export function NewSessionPage() {
  const { addSession, setSessionResult, setCurrentView, setSelectedSessionId } =
    useSessionStore();

  async function handleAnalyze(data: {
    prompt: string;
    aiResponse: string;
    diff: string;
  }) {
    const id = nanoid();
    const titleLine = data.prompt.split("\n")[0].trim().slice(0, 60);

    const session: Session = {
      id,
      title: titleLine || "Untitled Session",
      prompt: data.prompt,
      aiResponse: data.aiResponse,
      diff: data.diff,
      status: "analyzing",
      createdAt: new Date().toISOString(),
    };

    addSession(session);
    setSelectedSessionId(id);
    setCurrentView("session-detail");

    const analyze = import.meta.env.VITE_OPENROUTER_API_KEY
      ? (await import("../lib/openRouterAnalyzer")).analyzeSession
      : mockAnalyzeSession;

    const result = await analyze(data);
    setSessionResult(id, result);
  }

  return (
    <div className="min-h-full px-10 py-12">
      <SessionInputForm onAnalyze={handleAnalyze} />
    </div>
  );
}
