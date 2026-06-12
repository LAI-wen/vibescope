import { useState, useEffect, useRef } from "react";
import { useDbWatch } from "../hooks/useDbWatch";
import Icons, { StatusIcon } from "../components/ui/Icons";
import { buildHeatmap } from "../lib/heatmap";
import { useAppStore } from "../store/useAppStore";
import {
  getSession,
  getSessionsByProject,
  getFeaturesByProject,
  getAllProjects,
  putSession,
} from "../lib/db";
import { QUEUE_SERVER } from "../lib/config";
import type { Session, Feature } from "../types/index";
import { SessionHeader } from "../components/session/SessionHeader";
import { MyTake } from "../components/session/MyTake";
import { ChangedFiles } from "../components/session/ChangedFiles";
import { RiskHeatmap } from "../components/session/RiskHeatmap";
import {
  FirstRunMain,
  PendingState,
  AnalyzingState,
  ErrorState,
  NoAnalysisState,
} from "../components/session/SessionStates";

export function SessionDetailPage() {
  const { selectedSessionId, activeProjectId, navigateTo } = useAppStore();
  const [session, setSession] = useState<Session | null>(null);
  const [allSessions, setAllSessions] = useState<Session[]>([]);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [filling, setFilling] = useState(false);

  useEffect(() => {
    getAllProjects().then(setProjects);
  }, []);

  const projectName = projects.find(p => p.id === activeProjectId)?.name ?? "your project";

  useEffect(() => {
    if (!selectedSessionId) {
      setSession(null);
      return;
    }
    setSession(null);
    let poll: ReturnType<typeof setInterval> | null = null;
    let refreshing = false;
    let cancelled = false;

    const refresh = async () => {
      if (refreshing) return;
      refreshing = true;
      try {
        const s = await getSession(selectedSessionId);
        if (cancelled) return;
        if (!s) {
          if (poll) { clearInterval(poll); poll = null; }
          return;
        }
        setSession(s);
        if (s.status === "analyzing" || s.status === "pending") {
          if (!poll) poll = setInterval(refresh, 800);
        } else {
          if (poll) { clearInterval(poll); poll = null; }
        }
      } finally {
        refreshing = false;
      }
    };

    // Event-driven for already-done sessions
    const onDbChanged = (e: Event) => {
      if ((e as CustomEvent).detail?.store === "sessions") refresh();
    };
    window.addEventListener("vs-db-changed", onDbChanged);

    refresh();

    return () => {
      cancelled = true;
      window.removeEventListener("vs-db-changed", onDbChanged);
      if (poll) clearInterval(poll);
    };
  }, [selectedSessionId]);

  useEffect(() => {
    if (!activeProjectId) return;
    let cancelled = false;
    Promise.all([
      getSessionsByProject(activeProjectId),
      getFeaturesByProject(activeProjectId),
    ]).then(([sess, feats]) => {
      if (cancelled) return;
      setAllSessions(sess);
      setFeatures(feats);
    });
    return () => { cancelled = true; };
  }, [activeProjectId]);

  // Auto-navigate to first session when it arrives during first-run state
  useDbWatch(["sessions"], () => {
    if (selectedSessionId || !activeProjectId || allSessions.length !== 0) return;
    getSessionsByProject(activeProjectId).then((sessions) => {
      if (sessions.length > 0) {
        setAllSessions(sessions);
        navigateTo("session-detail", { sessionId: sessions[0].id });
      }
    });
  });

  const viewedAttemptedRef = useRef(false);
  useEffect(() => { viewedAttemptedRef.current = false; }, [session?.id]);
  useEffect(() => {
    if (!session || session.status === "analyzing" || session.viewedAt) return;
    if (viewedAttemptedRef.current) return;
    viewedAttemptedRef.current = true;
    const viewed = { ...session, viewedAt: new Date().toISOString() };
    setSession(viewed);
    putSession(viewed).catch(() => setSession(session));
  }, [session?.id, session?.status, session?.viewedAt]);

  if (!selectedSessionId) {
    if (allSessions.length === 0 && activeProjectId) {
      return <FirstRunMain projectName={projectName} />;
    }
    return (
      <div className="page" style={{ display: "grid", placeItems: "center" }}>
        <div style={{ textAlign: "center", color: "var(--text-mute)" }}>
          <Icons.Brain size={32} stroke="var(--text-faint)" />
          <div style={{ marginTop: 12 }}>Select a session from the sidebar.</div>
        </div>
      </div>
    );
  }

  if (!session || session.status === "analyzing") {
    return <AnalyzingState />;
  }

  async function handleFill() {
    if (filling || !session.projectDir) return;
    setFilling(true);
    const pending = { ...session, status: "analyzing" as const };
    setSession(pending);
    await putSession(pending);
    try {
      const res = await fetch(`${QUEUE_SERVER}/api/reanalyze-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectDir: session.projectDir,
          commitHash: session.commitHash,
          commitMessage: session.commitMessage,
          branch: session.branch,
        }),
      });
      let json: Record<string, unknown>;
      try {
        json = await res.json();
      } catch {
        throw new Error("Queue server unavailable — make sure VibeScope is running");
      }
      if (!res.ok || !json.ok) throw new Error((json.error as string) ?? "reanalysis failed");
      const a = json.analysis as Record<string, unknown> | undefined;
      if (!a || typeof a !== "object" || typeof a.summary !== "string" || !Array.isArray(a.changedFiles) || !Array.isArray(a.risks) || !Array.isArray(a.nextSteps)) {
        throw new Error("Server returned malformed analysis — please try again");
      }
      const updated: Session = {
        ...session,
        featureId: (a.featureId as string | null) ?? undefined,
        featureGuess: (a.featureGuess as string | null) ?? undefined,
        summary: a.summary as string,
        changedFiles: a.changedFiles as Session["changedFiles"],
        risks: a.risks as Session["risks"],
        nextSteps: (a.nextSteps as Array<{ text: string }>).map((s) => ({
          id: crypto.randomUUID(),
          text: s.text,
          done: false,
        })),
        status: "done",
        analysisNote: undefined,
      };
      setSession(updated);
      await putSession(updated);
    } catch (error) {
      const latest = await getSession(session.id).catch(() => null);
      const base = latest ?? session;
      const restored: Session = {
        ...base,
        status: "pending",
        analysisNote: error instanceof Error ? error.message : "Could not reanalyze right now.",
      };
      setSession(restored);
      await putSession(restored);
    } finally {
      setFilling(false);
    }
  }

  if (session.status === "pending") {
    return <PendingState session={session} filling={filling} onFill={handleFill} />;
  }

  const idx = allSessions.findIndex((s) => s.id === session.id);
  const prev = idx > 0 ? allSessions[idx - 1] : null;
  const next = idx < allSessions.length - 1 ? allSessions[idx + 1] : null;

  return (
    <div className="page">
      <SessionHeader
        session={session}
        prev={prev}
        next={next}
        allSessions={allSessions}
        features={features}
        onSelectSession={(id) => navigateTo("session-detail", { sessionId: id })}
        onFeatureChange={(featureId) => {
          const updated = { ...session, featureId: featureId ?? undefined };
          setSession(updated);
          putSession(updated);
        }}
      />
      {session.status === "error" ? (
        <ErrorState />
      ) : session.summary ? (
        <FullDetail
          session={session}
          onSessionUpdate={(updated) => {
            setSession(updated);
            putSession(updated);
          }}
        />
      ) : (
        <NoAnalysisState />
      )}
    </div>
  );
}

function FullDetail({
  session,
  onSessionUpdate,
}: {
  session: Session;
  onSessionUpdate: (updated: Session) => void;
}) {
  const heatmap = buildHeatmap(session.changedFiles);
  const hasMyTake = !!(session.myNote || (session.myTasks?.length ?? 0) > 0);

  return (
    <div className="sd-grid">
      {hasMyTake && <MyTake session={session} onUpdate={onSessionUpdate} />}

      <div className="card span-2">
        <div className="card-h">
          <Icons.Brain size={13} />
          <span className="title">Summary</span>
          <span className="sub">AI generated</span>
        </div>
        <div className="card-body">
          <div className="sd-summary">
            <div className="lede">{session.summary}</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-h">
          <Icons.Code size={13} />
          <span className="title">Changed files</span>
          <span className="sub">{session.changedFiles.length} files</span>
        </div>
        <div className="card-body" style={{ padding: 10 }}>
          <ChangedFiles
            files={session.changedFiles}
            commitHash={session.commitHash}
            projectDir={session.projectDir}
          />
        </div>
      </div>

      <div className="card">
        <div className="card-h">
          <Icons.AlertTri size={13} />
          <span className="title">Risk radar</span>
          <span className="sub">file churn heatmap</span>
        </div>
        <div className="card-body">
          <RiskHeatmap heatmap={heatmap} risks={session.risks} />
        </div>
      </div>

      {!hasMyTake && <MyTake session={session} onUpdate={onSessionUpdate} />}
    </div>
  );
}

export { StatusIcon };
