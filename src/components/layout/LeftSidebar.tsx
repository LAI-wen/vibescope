import { useState, useEffect, useMemo, useRef } from "react";
import Icons, { StatusIcon } from "../ui/Icons";
import { timeAgo } from "../../lib/timeAgo";
import { useAppStore } from "../../store/useAppStore";
import { getSessionsByProject, getErrorsByProject, getFeaturesByProject, getAllProjects } from "../../lib/db";
import { syncFeatures } from "../../lib/queueReader";
import type { Feature, Session, ErrorItem, Project } from "../../types/index";
import { ProjectSwitcher } from "./ProjectSwitcher";

const REVIEW_PRIORITY: Record<string, number> = { unread: 0, pending: 1, clean: 2, done: 3 };

function reviewStatus(s: Session): "unread" | "pending" | "done" | "clean" {
  if (!s.viewedAt) return "unread";
  const tasks = s.myTasks ?? [];
  const allMyDone = tasks.length > 0 && tasks.every((t) => t.done);
  const allNextDone = (s.nextSteps ?? []).length > 0 && (s.nextSteps ?? []).every((t) => t.done);
  if (allMyDone || allNextDone) return "done";
  const pendingMyTasks = tasks.filter((t) => !t.done).length;
  if (pendingMyTasks > 0) return "pending";
  return "clean";
}

export function LeftSidebar() {
  const {
    currentView,
    activeProjectId,
    selectedSessionId,
    navigateTo,
    setPendingDeleteId,
  } = useAppStore();

  const [sessions, setSessions] = useState<Session[]>([]);
  const [errors, setErrors] = useState<ErrorItem[]>([]);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [query, setQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState<string | null>(null);
  const lastSyncKey = useRef("");

  useEffect(() => {
    if (!activeProjectId) return;
    const refresh = () =>
      Promise.all([
        getSessionsByProject(activeProjectId),
        getErrorsByProject(activeProjectId),
        getFeaturesByProject(activeProjectId),
        getAllProjects(),
      ]).then(([sess, errs, feats, projs]) => {
        setSessions(sess);
        setErrors(errs);
        setFeatures(feats);
        setCurrentProject(projs.find((p) => p.id === activeProjectId) ?? null);
        const syncKey = feats.map((f) => `${f.id}:${f.name}:${f.status}`).join(",");
        if (syncKey !== lastSyncKey.current) {
          lastSyncKey.current = syncKey;
          syncFeatures(feats);
        }
      });
    refresh();
    const onDbChanged = (e: Event) => {
      const store = (e as CustomEvent).detail?.store;
      if (store === "sessions" || store === "errors" || store === "features" || store === "projects") refresh();
    };
    window.addEventListener("vs-db-changed", onDbChanged);
    const interval = setInterval(refresh, 30_000);
    return () => {
      window.removeEventListener("vs-db-changed", onDbChanged);
      clearInterval(interval);
    };
  }, [activeProjectId]);

  const recent = useMemo(() => {
    const now = Date.now();
    return sessions.filter((s) => now - new Date(s.createdAt).getTime() < 86_400_000).length;
  }, [sessions]);
  const openErrors = errors.filter((e) => e.status === "open").length;
  const unsorted = sessions.filter((s) => !s.featureId).length;

  const featureNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of features) map.set(f.id, f.name);
    return map;
  }, [features]);

  const branches = useMemo(() => {
    const seen = new Set<string>();
    for (const s of sessions) if (s.branch) seen.add(s.branch);
    return [...seen].sort();
  }, [sessions]);
  const hasLegacyNoBranch = useMemo(
    () => branches.length > 0 && sessions.some(s => !s.branch),
    [sessions, branches]
  );

  const filtered = useMemo(() => {
    let result = sessions;
    if (branchFilter === "__none__") result = result.filter(s => !s.branch);
    else if (branchFilter) result = result.filter(s => s.branch === branchFilter);
    if (!query.trim()) return result;
    const q = query.toLowerCase();
    return result.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.commitHash ?? "").toLowerCase().includes(q)
    );
  }, [query, sessions, branchFilter]);

  const sorted = useMemo(
    () => [...filtered].sort((a, b) => REVIEW_PRIORITY[reviewStatus(a)] - REVIEW_PRIORITY[reviewStatus(b)]),
    [filtered]
  );

  return (
    <aside className="sidebar">
      <div className="sb-top">
        {/* Brand */}
        <div className="sb-brand">
          <div className="sb-brand-mark">
            <Icons.Logo size={12} />
          </div>
          <span className="sb-brand-name">VibeScope</span>
          <span
            className="sb-brand-dot"
            title={activeProjectId ? "Hook running" : "Waiting for first commit"}
            style={{ background: activeProjectId ? "var(--green)" : "var(--amber)" }}
          ></span>
        </div>

        <ProjectSwitcher />

        {/* Stats */}
        <div className="sb-today">
          <div className="sb-today-row">
            <span className="sb-today-l">Past 24h</span>
            <span className="sb-today-r">{recent}</span>
          </div>
          <div className="sb-today-row">
            <span className="sb-today-l">Open errors</span>
            <span
              className="sb-today-r"
              style={{ color: openErrors > 0 ? "var(--red)" : "var(--text-mute)" }}
            >
              {openErrors}
            </span>
          </div>
          {unsorted > 0 && (
            <div className="sb-today-row">
              <span className="sb-today-l">Unsorted</span>
              <span className="sb-today-r" style={{ color: "var(--amber)" }}>
                {unsorted}
              </span>
            </div>
          )}
        </div>

        {/* Set up hook button */}
        <button
          className="sb-newsession"
          onClick={() => navigateTo("settings")}
          title="Set up the hook to capture sessions automatically"
        >
          <Icons.Plus size={12} />
          <span>Set up hook</span>
        </button>
      </div>

      {/* Search */}
      <div className="sb-search">
        <Icons.Search size={12} />
        <input
          type="text"
          placeholder="Search sessions…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button className="sb-search-x" onClick={() => setQuery("")} title="Clear">
            ×
          </button>
        )}
      </div>

      {/* Branch filter chips — only when multiple branches exist */}
      {branches.length > 1 && (
        <div className="sb-branch-filter">
          <button
            className="sb-branch-chip"
            data-active={String(!branchFilter)}
            onClick={() => setBranchFilter(null)}
          >All</button>
          {branches.map(b => (
            <button
              key={b}
              className="sb-branch-chip"
              data-active={String(branchFilter === b)}
              onClick={() => setBranchFilter(branchFilter === b ? null : b)}
            >{b}</button>
          ))}
          {hasLegacyNoBranch && (
            <button
              className="sb-branch-chip"
              data-active={String(branchFilter === "__none__")}
              onClick={() => setBranchFilter(branchFilter === "__none__" ? null : "__none__")}
            >older</button>
          )}
        </div>
      )}

      {/* Section header */}
      <div className="sb-section-h">
        <span>Sessions</span>
        <span className="count">
          {filtered.length}
          {filtered.length !== sessions.length ? `/${sessions.length}` : ""}
        </span>
      </div>

      {/* Session list */}
      <div className="sb-list">
        {sessions.length === 0 && activeProjectId ? (
          <div className="sb-firstrun">
            <span className="sb-firstrun-pulse"></span>
            <div className="sb-firstrun-t">Waiting for your first commit…</div>
            <div className="sb-firstrun-d">
              Ask Claude Code to do something in{" "}
              <strong style={{ color: "var(--text)" }}>
                {currentProject?.name ?? "your project"}
              </strong>
              . VibeScope picks it up automatically.
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="sb-empty">
            <span>{query ? "No matches" : "No sessions on this branch"}</span>
          </div>
        ) : (
          sorted.map((s) => {
            const rs = reviewStatus(s);
            const pendingCount = (s.myTasks ?? []).filter((t) => !t.done).length;
            return (
            <div
              key={s.id}
              className="sb-card"
              data-active={String(
                currentView === "session-detail" && selectedSessionId === s.id
              )}
              data-status={s.status}
              data-review={rs}
              onClick={() => navigateTo("session-detail", { sessionId: s.id })}
            >
              <button
                className="sb-card-kebab"
                title="Delete session"
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingDeleteId(s.id);
                }}
              >
                <Icons.Trash size={11} />
              </button>
              <div className="sb-card-title-row">
                {(rs === "unread" || rs === "pending") && (
                  <span className="sb-review-dot" data-kind={rs} />
                )}
                <div className="sb-card-title">{s.title}</div>
                {rs === "pending" && pendingCount > 0 && (
                  <span className="sb-pending-count">{pendingCount}</span>
                )}
              </div>
              <div className="sb-card-meta">
                <StatusIcon status={s.status} size={7} />
                <span className="sb-card-hash">
                  {(s.commitHash ?? "").slice(0, 7)}
                </span>
                <span className="dot"></span>
                <span>{timeAgo(s.createdAt)}</span>
              </div>
              <div className="sb-card-foot">
                <span className={"sb-tag " + (s.featureId ? "" : "sb-tag-unsorted")}>
                  {s.featureId ? (
                    featureNameById.get(s.featureId) ?? s.featureId.slice(0, 12)
                  ) : (
                    <>
                      <span
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: "50%",
                          background: "currentColor",
                          opacity: 0.7,
                          marginRight: 1,
                        }}
                      ></span>
                      Unsorted
                    </>
                  )}
                </span>
                {s.status === "analyzing" && (
                  <span className="sb-card-status-text">Analyzing…</span>
                )}
                {s.status === "pending" && (
                  <span className="sb-card-status-text" style={{ color: "var(--amber)" }}>
                    Pending fill
                  </span>
                )}
                {s.status === "error" && (
                  <span
                    className="sb-card-status-text"
                    style={{ color: "var(--red)" }}
                  >
                    Analysis failed
                  </span>
                )}
                {!s.featureId && s.featureGuess && (
                  <span
                    className="sb-card-status-text"
                    style={{ color: "var(--accent)" }}
                  >
                    Suggested: {s.featureGuess}
                  </span>
                )}
              </div>
            </div>
            );
          })
        )}
      </div>

      {/* Bottom navigation */}
      <div className="sb-bottom">
        <div
          className="sb-navitem"
          data-active={String(currentView === "feature-board")}
          onClick={() => navigateTo("feature-board")}
        >
          <Icons.Trello size={14} />
          <span>Features</span>
        </div>
        <div
          className="sb-navitem"
          data-active={String(currentView === "error-radar")}
          onClick={() => navigateTo("error-radar")}
        >
          <Icons.AlertTri size={14} />
          <span>Error Radar</span>
          {openErrors > 0 && (
            <span className="badge" style={{ color: "var(--red)" }}>
              {openErrors}
            </span>
          )}
        </div>
        <div
          className="sb-navitem"
          data-active={String(currentView === "settings")}
          onClick={() => navigateTo("settings")}
        >
          <Icons.Settings size={14} />
          <span>Settings</span>
        </div>
      </div>
    </aside>
  );
}
