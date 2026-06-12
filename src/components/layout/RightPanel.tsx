import { useCallback, useEffect, useMemo, useState } from "react";
import { useDbWatch } from "../../hooks/useDbWatch";
import { useAppStore } from "../../store/useAppStore";
import Icons from "../ui/Icons";
import { getSession, getErrorsByProject, getFeaturesByProject, getSessionsByProject, putSession } from "../../lib/db";
import type { Feature, Session } from "../../types/index";

export function RightPanel() {
  const { currentView, selectedSessionId } = useAppStore();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!selectedSessionId) { setSession(null); return; }
    let cancelled = false;

    const refresh = () => getSession(selectedSessionId).then((s) => {
      if (!cancelled) setSession(s ?? null);
    });

    const onDbChanged = (e: Event) => {
      if ((e as CustomEvent).detail?.store === "sessions") refresh();
    };
    window.addEventListener("vs-db-changed", onDbChanged);
    refresh();

    return () => {
      cancelled = true;
      window.removeEventListener("vs-db-changed", onDbChanged);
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
  const { setToast } = useAppStore();
  const steps = useMemo(() => session.nextSteps ?? [], [session.nextSteps]);
  const [doneMap, setDoneMap] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(steps.map(s => [s.id, s.done]))
  );

  // Reset when session changes OR when nextSteps content changes (e.g. after reanalysis)
  const stepsKey = useMemo(() => steps.map(s => `${s.id}:${s.done}`).join(","), [steps]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDoneMap(Object.fromEntries(steps.map(s => [s.id, s.done])));
  }, [stepsKey]); // eslint-disable-line react-hooks/exhaustive-deps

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
                   const stepId = s.id;
                   setDoneMap(prev => ({ ...prev, [stepId]: !prev[stepId] }));
                   // Re-read IDB so rapid clicks don't overwrite each other
                   getSession(session.id).then(latest => {
                     if (!latest) return;
                     setDoneMap(prev => {
                       putSession({
                         ...latest,
                         nextSteps: (latest.nextSteps ?? []).map(ns => ({ ...ns, done: prev[ns.id] ?? ns.done })),
                       }).catch(() => {
                         setToast({ title: "Save failed", body: "Could not save step — try again.", sessionId: null });
                       });
                       return prev;
                     });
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
          <div className="value">{session.tool ?? "—"}</div>
        </div>
        <div className="rp-context-card">
          <div className="label">Duration · Turns</div>
          <div className="value">
            {session.durationSecs != null
              ? `${Math.round(session.durationSecs)}s`
              : "—"}
            {session.turns != null ? ` · ${session.turns}` : ""}
          </div>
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
  const { activeProjectId } = useAppStore();
  const [atRisk, setAtRisk] = useState<Feature[]>([]);
  const [shippedThisWeek, setShippedThisWeek] = useState<Feature[]>([]);

  const load = useCallback(() => {
    if (!activeProjectId) return;
    Promise.all([
      getFeaturesByProject(activeProjectId),
      getSessionsByProject(activeProjectId),
    ]).then(([features, sessions]) => {
      const now = Date.now();
      const THREE_DAYS = 3 * 86_400_000;
      const SEVEN_DAYS = 7 * 86_400_000;

      const latestByFeature = new Map<string, number>();
      for (const s of sessions) {
        if (!s.featureId) continue;
        const t = new Date(s.createdAt).getTime();
        if (t > (latestByFeature.get(s.featureId) ?? 0)) latestByFeature.set(s.featureId, t);
      }

      setAtRisk(features.filter(f => {
        if (f.status !== "in_progress") return false;
        const latest = latestByFeature.get(f.id);
        return !latest || now - latest > THREE_DAYS;
      }));

      setShippedThisWeek(features.filter(f => {
        if (f.status !== "shipped") return false;
        const shippedTime = f.shippedAt
          ? new Date(f.shippedAt).getTime()
          : (latestByFeature.get(f.id) ?? 0);
        return shippedTime > 0 && now - shippedTime < SEVEN_DAYS;
      }));
    });
  }, [activeProjectId]);

  useEffect(() => { load(); }, [load]);
  useDbWatch(["features", "sessions"], load);

  return (
    <aside className="rightpanel">
      <div className="rp-h">
        <span>Roadmap pulse</span>
      </div>
      <div className="rp-body">
        <div className="rp-section" style={{ padding: "4px 10px 6px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icons.AlertTri size={11} stroke="var(--amber)"/>
            <span>At risk · stale</span>
          </span>
        </div>
        {atRisk.length === 0 ? (
          <div className="rp-context-card" style={{ color: "var(--text-mute)", fontSize: 12 }}>
            No at-risk features.
          </div>
        ) : atRisk.map(f => (
          <div key={f.id} className="rp-context-card">
            <div style={{ fontSize: 12, color: "var(--text)" }}>{f.name}</div>
            <div style={{ fontSize: 11, color: "var(--amber)", marginTop: 2 }}>No activity in 3+ days</div>
          </div>
        ))}

        <div className="rp-section" style={{ padding: "14px 10px 6px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Icons.Sparkle size={11} stroke="var(--green)"/>
            <span>Shipped this week</span>
          </span>
        </div>
        {shippedThisWeek.length === 0 ? (
          <div className="rp-context-card" style={{ color: "var(--text-mute)", fontSize: 12 }}>
            No features shipped this week.
          </div>
        ) : shippedThisWeek.map(f => (
          <div key={f.id} className="rp-context-card">
            <div style={{ fontSize: 12, color: "var(--text)" }}>{f.name}</div>
          </div>
        ))}
      </div>
    </aside>
  );
}

function ContextErrorsPanel() {
  const { activeProjectId } = useAppStore();
  const [stats, setStats] = useState({ open: 0, fixed: 0 });

  useEffect(() => {
    if (!activeProjectId) return;
    const load = () => getErrorsByProject(activeProjectId).then(errors => {
      setStats({
        open: errors.filter(e => e.status === "open").length,
        fixed: errors.filter(e => e.status === "fixed").length,
      });
    });
    load();
    const onDbChanged = (e: Event) => {
      if ((e as CustomEvent).detail?.store === "errors") load();
    };
    window.addEventListener("vs-db-changed", onDbChanged);
    return () => window.removeEventListener("vs-db-changed", onDbChanged);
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
