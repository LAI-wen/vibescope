import { useEffect, useRef, useState } from "react";
import { useAppStore } from "../../store/useAppStore";
import Icons from "../ui/Icons";
import { getSession, getErrorsByProject, putSession } from "../../lib/db";
import type { Session } from "../../types/index";

export function RightPanel() {
  const { currentView, selectedSessionId } = useAppStore();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!selectedSessionId) { setSession(null); return; }
    let cancelled = false;
    const refresh = () => getSession(selectedSessionId).then((s) => {
      if (!cancelled) setSession(s ?? null);
    });
    refresh();
    const interval = setInterval(refresh, 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [selectedSessionId, currentView]);

  if (currentView === "session-detail" && session) {
    if (session.status === "pending") return <PendingPanel session={session} />;
    if (session.status === "analyzing") return <AnalyzingPanel />;
    if (session.status === "error")     return <ErrorPanel />;
    return <NextStepsPanel session={session} />;
  }
  if (currentView === "feature-board") return <ContextFeaturesPanel />;
  if (currentView === "error-radar")   return <ContextErrorsPanel />;
  if (currentView === "settings")      return <ContextSettingsPanel />;
  return <aside className="rightpanel" />;
}

function AnalyzingPanel() {
  return (
    <aside className="rightpanel">
      <div className="rp-h">
        <span className="sb-spin" style={{ width: 10, height: 10, marginRight: 8 }}></span>
        <span>Analyzing</span>
      </div>
      <div className="rp-body" style={{ padding: "16px 14px" }}>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)", lineHeight: 1.55 }}>
          Next steps will appear here once analysis is complete.
        </div>
      </div>
    </aside>
  );
}

function PendingPanel({ session }: { session: Session }) {
  return (
    <aside className="rightpanel">
      <div className="rp-h">
        <Icons.Sparkle size={13}/>
        <span style={{ marginLeft: 8 }}>Pending fill</span>
      </div>
      <div className="rp-body" style={{ padding: "16px 14px" }}>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)", lineHeight: 1.55 }}>
          {session.analysisNote ?? "Claude was out of quota when this commit landed. Use Fill now in the main panel when quota returns."}
        </div>
      </div>
    </aside>
  );
}

function ErrorPanel() {
  return (
    <aside className="rightpanel">
      <div className="rp-h">
        <Icons.AlertTri size={13}/>
        <span style={{ marginLeft: 8 }}>Failed</span>
      </div>
      <div className="rp-body" style={{ padding: "16px 14px" }}>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)", lineHeight: 1.55 }}>
          Analysis failed. Retry from the main panel.
        </div>
      </div>
    </aside>
  );
}

function NextStepsPanel({ session }: { session: Session }) {
  const steps = session.nextSteps ?? [];
  const [doneMap, setDoneMap] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(steps.map(s => [s.id, s.done]))
  );
  const doneMapRef = useRef(doneMap);

  useEffect(() => {
    const map = Object.fromEntries(steps.map(s => [s.id, s.done]));
    doneMapRef.current = map;
    setDoneMap(map);
  }, [session.id]);

  const remaining = steps.filter(s => !doneMap[s.id]).length;

  return (
    <aside className="rightpanel">
      <div className="rp-h">
        <Icons.Sparkle size={13}/>
        <span style={{ marginLeft: 8 }}>Next steps</span>
        <span className="right">{remaining}/{steps.length}</span>
      </div>
      <div className="rp-body">
        {steps.length === 0 && (
          <div style={{ padding: "14px 10px", color: "var(--text-mute)", fontSize: 12 }}>
            No follow-ups for this session.
          </div>
        )}
        {steps.map((s) => {
          const done = doneMap[s.id] ?? false;
          return (
            <div key={s.id} className="next-step"
                 onClick={() => {
                   const newDone = !doneMapRef.current[s.id];
                   doneMapRef.current = { ...doneMapRef.current, [s.id]: newDone };
                   setDoneMap({ ...doneMapRef.current });
                   putSession({
                     ...session,
                     nextSteps: session.nextSteps.map(ns =>
                       ({ ...ns, done: doneMapRef.current[ns.id] ?? ns.done })
                     ),
                   });
                 }}>
              <div className="next-step-check" data-done={String(done)}>
                {done && <Icons.Check size={11} sw={2.4}/>}
              </div>
              <div className="next-step-body">
                <div className="next-step-title" data-done={String(done)}>{s.text}</div>
              </div>
            </div>
          );
        })}

        <div className="rp-section">Session context</div>
        <div className="rp-context-card">
          <div className="label">Tool</div>
          {/* TODO: session.tool not in data model yet */}
          <div className="value">—</div>
        </div>
        <div className="rp-context-card">
          <div className="label">Duration · Turns</div>
          {/* TODO: session.duration and session.turns not in data model yet */}
          <div className="value">—</div>
        </div>
        <div className="rp-context-card">
          <div className="label">Branch</div>
          <div className="value">
            {session.commitHash
              ? `main → claude/${session.commitHash.slice(0, 5)}`
              : "—"}
          </div>
        </div>
      </div>
    </aside>
  );
}

function ContextFeaturesPanel() {
  return (
    <aside className="rightpanel">
      <div className="rp-h">
        <span>Roadmap pulse</span>
      </div>
      <div className="rp-body">
        <div className="rp-section" style={{ padding: "4px 10px 6px" }}>
          {/* TODO: compute at-risk features (in-progress, not recently touched) */}
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icons.AlertTri size={11} stroke="var(--amber)"/>
            <span>At risk · stale</span>
          </span>
        </div>
        <div className="rp-context-card" style={{ color: "var(--text-mute)", fontSize: 12 }}>
          No at-risk features yet.
        </div>

        <div className="rp-section" style={{ padding: "14px 10px 6px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icons.Sparkle size={11} stroke="var(--green)"/>
            <span>Shipped this week</span>
          </span>
        </div>
        <div className="rp-context-card" style={{ color: "var(--text-mute)", fontSize: 12 }}>
          {/* TODO: show shipped features from IDB */}
          No features shipped yet.
        </div>
      </div>
    </aside>
  );
}

function ContextErrorsPanel() {
  const { activeProjectId } = useAppStore();
  const [stats, setStats] = useState({ open: 0, fixed: 0 });

  useEffect(() => {
    if (!activeProjectId) return;
    getErrorsByProject(activeProjectId).then(errors => {
      setStats({
        open: errors.filter(e => e.status === "open").length,
        fixed: errors.filter(e => e.status === "fixed").length,
      });
    });
  }, [activeProjectId]);

  return (
    <aside className="rightpanel">
      <div className="rp-h"><span>Error stats</span></div>
      <div className="rp-body">
        <div className="rp-context-card">
          <div className="label">Open</div>
          <div className="value" style={{ fontFamily: "var(--font)", fontSize: 24, fontWeight: 500, color: "var(--red)" }}>{stats.open}</div>
        </div>
        <div className="rp-context-card">
          <div className="label">Fixed this week</div>
          <div className="value" style={{ fontFamily: "var(--font)", fontSize: 24, fontWeight: 500, color: "var(--green)" }}>{stats.fixed}</div>
        </div>
      </div>
    </aside>
  );
}

function ContextSettingsPanel() {
  return (
    <aside className="rightpanel">
      <div className="rp-h"><span>Tips</span></div>
      <div className="rp-body">
        <div className="rp-context-card" style={{ lineHeight: 1.55 }}>
          <div className="label" style={{ marginBottom: 6 }}>About the hook</div>
          <div style={{ fontFamily: "var(--font)", fontSize: 12, color: "var(--text-dim)" }}>
            The post-tool-use hook fires after every accepted change in Claude Code and writes a JSON entry to the queue. VibeScope picks it up and analyses asynchronously.
          </div>
        </div>
        <div className="rp-context-card" style={{ lineHeight: 1.55 }}>
          <div className="label" style={{ marginBottom: 6 }}>Privacy</div>
          <div style={{ fontFamily: "var(--font)", fontSize: 12, color: "var(--text-dim)" }}>
            Diffs and summaries stay on this machine. Nothing is sent to the cloud.
          </div>
        </div>
      </div>
    </aside>
  );
}
