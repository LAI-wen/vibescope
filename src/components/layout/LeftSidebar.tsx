import { useState, useEffect, useMemo, useRef } from "react";
import Icons, { StatusIcon } from "../ui/Icons";
import { timeAgo } from "../../lib/timeAgo";
import { useAppStore } from "../../store/useAppStore";
import { getAllProjects, getSessionsByProject, getErrorsByProject, getFeaturesByProject, putProject, deleteProject } from "../../lib/db";
import { syncFeatures } from "../../lib/queueReader";
import { nanoid } from "nanoid";
import type { Project, Feature, Session, ErrorItem } from "../../types/index";

const REVIEW_PRIORITY: Record<string, number> = { unread: 0, pending: 1, clean: 2, done: 3 };

function reviewStatus(s: Session): "unread" | "pending" | "done" | "clean" {
  if (!s.viewedAt) return "unread";
  const tasks = s.myTasks ?? [];
  const allMyDone = tasks.length > 0 && tasks.every((t) => t.done);
  const allNextDone = s.nextSteps.length > 0 && s.nextSteps.every((t) => t.done);
  if (allMyDone || allNextDone) return "done";
  const pendingMyTasks = tasks.filter((t) => !t.done).length;
  if (pendingMyTasks > 0) return "pending";
  return "clean";
}

function projectColor(name: string): string {
  const colors = ["#5e6ad2", "#7c3aed", "#06b6d4", "#22c55e", "#f97316", "#ef4444"];
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) & 0xffffffff;
  return colors[Math.abs(hash) % colors.length];
}

export function LeftSidebar() {
  const {
    currentView,
    activeProjectId,
    selectedSessionId,
    setActiveProjectId,
    navigateTo,
    pendingDeleteId,
    setPendingDeleteId,
  } = useAppStore();

  const [projects, setProjects] = useState<Project[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [errors, setErrors] = useState<ErrorItem[]>([]);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [query, setQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState<string | null>(null);
  const [projOpen, setProjOpen] = useState(false);
  const [addingProject, setAddingProject] = useState(false);
  const [newProjName, setNewProjName] = useState("");
  const [newProjPath, setNewProjPath] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPath, setEditPath] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [editUrlError, setEditUrlError] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const lastSyncKey = useRef("");

  // Load projects on mount — restore last-used project from localStorage
  useEffect(() => {
    getAllProjects().then((ps) => {
      setProjects(ps);
      if (ps.length > 0 && !useAppStore.getState().activeProjectId) {
        const lastId = localStorage.getItem("vs-last-project");
        const target = lastId ? ps.find(p => p.id === lastId) ?? ps[0] : ps[0];
        setActiveProjectId(target.id);
      }
    });
  }, []);

  // Refresh sessions + errors when activeProjectId changes
  useEffect(() => {
    if (!activeProjectId) return;
    const refresh = () =>
      Promise.all([
        getSessionsByProject(activeProjectId),
        getErrorsByProject(activeProjectId),
        getFeaturesByProject(activeProjectId),
      ]).then(([sess, errs, feats]) => {
        setSessions(sess);
        setErrors(errs);
        setFeatures(feats);
        const syncKey = feats.map((f) => `${f.id}:${f.name}:${f.status}`).join(",");
        if (syncKey !== lastSyncKey.current) {
          lastSyncKey.current = syncKey;
          syncFeatures(feats);
        }
      });
    refresh();
    // Event-driven: refresh immediately when IDB changes
    const onDbChanged = () => refresh();
    window.addEventListener("vs-db-changed", onDbChanged);
    // Fallback poll every 5s (covers external writes the event can't catch, e.g. queue drain)
    const interval = setInterval(refresh, 5000);
    return () => {
      window.removeEventListener("vs-db-changed", onDbChanged);
      clearInterval(interval);
    };
  }, [activeProjectId]);

  // Click-outside for project switcher
  const projRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!projOpen) return;
    const onClickOut = (e: MouseEvent) => {
      if (projRef.current && !projRef.current.contains(e.target as Node)) {
        setProjOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOut);
    return () => document.removeEventListener("mousedown", onClickOut);
  }, [projOpen]);

  // Computed stats
  const now = Date.now();
  const recent = sessions.filter(
    (s) => now - new Date(s.createdAt).getTime() < 86_400_000
  ).length;
  const openErrors = errors.filter((e) => e.status === "open").length;
  const unsorted = sessions.filter((s) => !s.featureId).length;
  const currentProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;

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

  // Filtered sessions (search + branch)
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

  function openAddProject() {
    setAddingProject(true);
    setEditingId(null);
    setNewProjName("");
    setNewProjPath("");
  }

  async function handleConfirmAddProject() {
    const name = newProjName.trim();
    if (!name) return;
    const project: Project = {
      id: nanoid(),
      name,
      repoPath: newProjPath.trim() || undefined,
      defaultBranch: "main",
      createdAt: new Date().toISOString(),
    };
    await putProject(project);
    setProjects((ps) => [...ps, project]);
    localStorage.setItem("vs-last-project", project.id);
    setActiveProjectId(project.id);
    setAddingProject(false);
    setNewProjName("");
    setNewProjPath("");
    setProjOpen(false);
  }

  function openEditProject(p: Project) {
    setEditingId(p.id);
    setAddingProject(false);
    setEditName(p.name);
    setEditPath(p.repoPath ?? "");
    setEditUrl(p.repoUrl ?? "");
    setEditUrlError(false);
  }

  async function handleConfirmEdit() {
    if (!editingId) return;
    const name = editName.trim();
    if (!name) return;
    const url = editUrl.trim();
    if (url && !/^https?:\/\/./.test(url)) {
      setEditUrlError(true);
      return;
    }
    const existing = projects.find((p) => p.id === editingId);
    if (!existing) return;
    const updated: Project = { ...existing, name, repoPath: editPath.trim() || undefined, repoUrl: url || undefined };
    await putProject(updated);
    setProjects((ps) => ps.map((p) => (p.id === editingId ? updated : p)));
    setEditingId(null);
  }

  async function handleDeleteProject(id: string) {
    await deleteProject(id);
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (activeProjectId === id) setActiveProjectId(remaining[0]?.id ?? null);
    setConfirmDeleteId(null);
    if (remaining.length === 0) setProjOpen(false);
  }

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

        {/* Project switcher */}
        <div className="sb-proj-wrap" ref={projRef}>
          <button className="sb-proj" onClick={() => setProjOpen((v) => !v)}>
            {currentProject ? (
              <>
                <div
                  className="sb-proj-icon"
                  style={{ background: projectColor(currentProject.name), color: "#fff" }}
                >
                  {currentProject.name[0].toUpperCase()}
                </div>
                <span className="sb-proj-name">{currentProject.name}</span>
              </>
            ) : (
              <>
                <div
                  className="sb-proj-icon"
                  style={{ background: "var(--surface-2)", color: "var(--text-mute)" }}
                >
                  ?
                </div>
                <span className="sb-proj-name">No project</span>
              </>
            )}
            <Icons.Chevron size={12} />
          </button>

          {projOpen && (
            <div className="sb-proj-menu">
              <div className="sb-proj-section">Projects</div>
              {projects.map((p) => (
                editingId === p.id ? (
                  <div key={p.id} className="sb-proj-edit-form">
                    <input
                      autoFocus
                      className="sb-proj-input"
                      placeholder="Project name"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleConfirmEdit();
                        if (e.key === "Escape") setEditingId(null);
                      }}
                    />
                    <div style={{ display: "flex", gap: 4 }}>
                      <input
                        className="sb-proj-input"
                        style={{ flex: 1 }}
                        placeholder="Repo path (e.g. /Users/you/myproject)"
                        value={editPath}
                        onChange={(e) => setEditPath(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleConfirmEdit();
                          if (e.key === "Escape") setEditingId(null);
                        }}
                      />
                      <button className="sb-proj-edit-btn" onClick={async () => {
                        const p = await window.electronAPI?.pickFolder();
                        if (p) setEditPath(p);
                      }}>…</button>
                    </div>
                    <input
                      className="sb-proj-input"
                      placeholder="GitHub URL (optional)"
                      value={editUrl}
                      style={editUrlError ? { borderColor: "var(--red)" } : undefined}
                      onChange={(e) => { setEditUrl(e.target.value); setEditUrlError(false); }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleConfirmEdit();
                        if (e.key === "Escape") setEditingId(null);
                      }}
                    />
                    <div className="sb-proj-edit-actions">
                      <button className="sb-proj-edit-btn" onClick={() => setEditingId(null)}>
                        Cancel
                      </button>
                      <button className="sb-proj-edit-btn" data-primary="true" onClick={handleConfirmEdit}>
                        Save
                      </button>
                    </div>
                  </div>
                ) : confirmDeleteId === p.id ? (
                  <div key={p.id} className="sb-proj-edit-form">
                    <div style={{ fontSize: 12, color: "var(--text-mute)", padding: "2px 0 6px" }}>
                      Delete <strong style={{ color: "var(--text)" }}>{p.name}</strong>?
                    </div>
                    <div className="sb-proj-edit-actions">
                      <button className="sb-proj-edit-btn" onClick={() => setConfirmDeleteId(null)}>
                        Cancel
                      </button>
                      <button className="sb-proj-edit-btn" data-danger="true" onClick={() => handleDeleteProject(p.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <div key={p.id} className="sb-proj-item-wrap">
                    <button
                      className="sb-proj-item"
                      data-active={String(p.id === activeProjectId)}
                      onClick={() => { localStorage.setItem("vs-last-project", p.id); setActiveProjectId(p.id); setProjOpen(false); setEditingId(null); }}
                    >
                      <div className="sb-proj-icon" style={{ background: projectColor(p.name), color: "#fff" }}>
                        {p.name[0].toUpperCase()}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="sb-proj-item-name">{p.name}</div>
                        <div className="sb-proj-item-sub">
                          {p.repoPath ? p.repoPath.replace(/.*\//, "…/") : p.defaultBranch}
                        </div>
                      </div>
                      {p.id === activeProjectId && <Icons.Check size={11} stroke="var(--accent)" sw={2.5} />}
                    </button>
                    <div className="sb-proj-item-actions">
                      <button
                        className="sb-proj-icon-btn"
                        title="Edit"
                        onClick={(e) => { e.stopPropagation(); openEditProject(p); }}
                      >
                        <Icons.Edit size={11} />
                      </button>
                      <button
                        className="sb-proj-icon-btn"
                        title="Delete"
                        onClick={(e) => { e.stopPropagation(); setConfirmDeleteId(p.id); setEditingId(null); }}
                      >
                        <Icons.Trash size={11} />
                      </button>
                    </div>
                  </div>
                )
              ))}
              <div className="fpicker-divider"></div>
              {addingProject ? (
                <div className="sb-proj-edit-form">
                  <input
                    autoFocus
                    className="sb-proj-input"
                    placeholder="Project name"
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleConfirmAddProject();
                      if (e.key === "Escape") setAddingProject(false);
                    }}
                  />
                  <div style={{ display: "flex", gap: 4 }}>
                    <input
                      className="sb-proj-input"
                      style={{ flex: 1 }}
                      placeholder="Repo path (e.g. /Users/you/myproject)"
                      value={newProjPath}
                      onChange={(e) => setNewProjPath(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleConfirmAddProject();
                        if (e.key === "Escape") setAddingProject(false);
                      }}
                    />
                    <button className="sb-proj-edit-btn" onClick={async () => {
                      const p = await window.electronAPI?.pickFolder();
                      if (p) setNewProjPath(p);
                    }}>…</button>
                  </div>
                  <div className="sb-proj-edit-actions">
                    <button className="sb-proj-edit-btn" onClick={() => setAddingProject(false)}>
                      Cancel
                    </button>
                    <button className="sb-proj-edit-btn" data-primary="true" onClick={handleConfirmAddProject}>
                      Create
                    </button>
                  </div>
                </div>
              ) : (
                <button className="sb-proj-item" style={{ color: "var(--text-mute)" }} onClick={openAddProject}>
                  <div className="sb-proj-icon" style={{ background: "var(--surface-2)", color: "var(--text-mute)" }}>
                    <Icons.Plus size={11} />
                  </div>
                  <span>Add project…</span>
                </button>
              )}
            </div>
          )}
        </div>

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
        ) : filtered.length === 0 && query ? (
          <div className="sb-empty">
            <span>No matches</span>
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
