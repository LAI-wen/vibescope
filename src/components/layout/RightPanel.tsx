import { useEffect, useState } from "react";
import { useAppStore } from "../../store/useAppStore";
import { NextStepsCard } from "../dashboard/NextStepsCard";
import { getSession, putSession } from "../../lib/db";
import type { Session } from "../../types/index";

export function RightPanel() {
  const { currentView, selectedSessionId } = useAppStore();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (currentView === "session-detail" && selectedSessionId) {
      getSession(selectedSessionId).then((s) => setSession(s ?? null));
    } else {
      setSession(null);
    }
  }, [currentView, selectedSessionId]);

  async function handleToggle(sessionId: string, stepId: string) {
    if (!session || session.id !== sessionId) return;
    const updated: Session = {
      ...session,
      nextSteps: session.nextSteps.map((s) =>
        s.id === stepId ? { ...s, done: !s.done } : s
      ),
    };
    setSession(updated);
    await putSession(updated);
  }

  const showNextSteps =
    currentView === "session-detail" &&
    session?.status === "done" &&
    session.nextSteps.length > 0;

  return (
    <aside
      className="w-[280px] shrink-0 overflow-y-auto p-4"
      style={{
        borderLeft: "1px solid rgba(255,255,255,0.07)",
        background: "rgba(255,255,255,0.015)",
      }}
    >
      {showNextSteps && session ? (
        <NextStepsCard
          steps={session.nextSteps}
          sessionId={session.id}
          onToggle={handleToggle}
        />
      ) : (
        <p className="text-xs" style={{ color: "#3f3f46" }}>
          {currentView === "feature-board" && "Feature velocity stats."}
          {currentView === "error-radar" && "Error statistics."}
          {currentView === "settings" && "Hook configuration tips."}
          {(currentView === "new-session" || currentView === "session-detail") &&
            "Select a session to see next steps."}
        </p>
      )}
    </aside>
  );
}
