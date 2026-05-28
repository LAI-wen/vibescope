import { useState, useEffect, useRef, useMemo } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import Icons, { StatusIcon } from "../components/ui/Icons";
import { timeAgo } from "../lib/timeAgo";
import { buildHeatmap } from "../lib/heatmap";
import type { HeatmapData } from "../lib/heatmap";
import { useAppStore } from "../store/useAppStore";
import {
  getSession,
  getSessionsByProject,
  getFeaturesByProject,
  getAllProjects,
  putSession,
} from "../lib/db";
import { QUEUE_SERVER } from "../lib/config";
import type { Session, Feature, ChangedFile, MyTask } from "../types/index";

// ── Main page ─────────────────────────────────────────────────────────────────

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

  // Load session (poll while analyzing or pending)
  useEffect(() => {
    if (!selectedSessionId) {
      setSession(null);
      return;
    }
    setSession(null);
    let misses = 0;
    const poll = setInterval(async () => {
      const s = await getSession(selectedSessionId);
      if (s) {
        misses = 0;
        setSession(s);
        if (s.status !== "analyzing" && s.status !== "pending") clearInterval(poll);
      } else {
        misses++;
        if (misses > 10) clearInterval(poll);
      }
    }, 800);
    return () => clearInterval(poll);
  }, [selectedSessionId]);

  // Load all sessions for prev/next navigation
  useEffect(() => {
    if (!activeProjectId) return;
    getSessionsByProject(activeProjectId).then(setAllSessions);
  }, [activeProjectId]);

  // Load features for feature picker
  useEffect(() => {
    if (!activeProjectId) return;
    getFeaturesByProject(activeProjectId).then(setFeatures);
  }, [activeProjectId]);

  // Auto-mark session as viewed on first open (any non-analyzing status)
  useEffect(() => {
    if (!session || session.status === "analyzing" || session.viewedAt) return;
    const viewed = { ...session, viewedAt: new Date().toISOString() };
    setSession(viewed);
    putSession(viewed);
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

  if (session.status === "pending") {
    return (
      <PendingState
        session={session}
        filling={filling}
        onFill={async () => {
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
            const updated: Session = {
              ...session,
              featureId: json.analysis.featureId ?? undefined,
              featureGuess: json.analysis.featureGuess ?? undefined,
              summary: json.analysis.summary,
              changedFiles: json.analysis.changedFiles,
              risks: json.analysis.risks,
              nextSteps: json.analysis.nextSteps.map((s: { text: string }) => ({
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
            const restored: Session = {
              ...session,
              status: "pending",
              analysisNote: error instanceof Error ? error.message : "Could not reanalyze right now.",
            };
            setSession(restored);
            await putSession(restored);
          } finally {
            setFilling(false);
          }
        }}
      />
    );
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

// ── First-run state ────────────────────────────────────────────────────────────

function FirstRunMain({ projectName }: { projectName: string }) {
  return (
    <div className="page" style={{ display: "grid", placeItems: "center" }}>
      <div className="firstrun-main">
        <div className="firstrun-orb">
          <Icons.Sparkle size={26} stroke="var(--accent)"/>
        </div>
        <h1 className="firstrun-h">Waiting for your first commit.</h1>
        <p className="firstrun-d">
          Hook installed. Repo connected. As soon as you commit something in{" "}
          <strong style={{ color: "var(--text)", fontWeight: 500 }}>{projectName}</strong>,
          this view fills up with the summary, file diff, and risk heatmap.
        </p>
        <div className="firstrun-checklist">
          <div className="firstrun-step">
            <Icons.Check size={11} stroke="var(--green)" sw={2.6}/>
            <span>Repo connected</span>
            <span style={{ marginLeft: "auto", fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-faint)" }}>
              {projectName}
            </span>
          </div>
          <div className="firstrun-step firstrun-step-waiting">
            <span className="sb-firstrun-pulse" style={{ display: "inline-block" }}></span>
            <span>Waiting for first commit…</span>
          </div>
        </div>
        <div className="firstrun-tip">
          <Icons.Lightbulb size={12} stroke="var(--text-mute)"/>
          <span>Tip: VibeScope only triggers on accepted changes. Just chatting with Claude won't show up here.</span>
        </div>
      </div>
    </div>
  );
}

function PendingState({
  session,
  filling,
  onFill,
}: {
  session: Session;
  filling: boolean;
  onFill: () => void | Promise<void>;
}) {
  return (
    <div className="page" style={{ display: "grid", placeItems: "center" }}>
      <div className="firstrun-main">
        <div className="firstrun-orb">
          <Icons.Sparkle size={26} stroke="var(--amber)"/>
        </div>
        <h1 className="firstrun-h">Analysis pending.</h1>
        <p className="firstrun-d">
          Claude was out of quota when this commit landed. The session is saved,
          and you can fill it in once quota resets.
        </p>
        <div className="firstrun-checklist">
          <div className="firstrun-step">
            <Icons.Check size={11} stroke="var(--green)" sw={2.6}/>
            <span>Commit captured</span>
            <span style={{ marginLeft: "auto", fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-faint)" }}>
              {session.commitHash?.slice(0, 7) ?? "—"}
            </span>
          </div>
          <div className="firstrun-step firstrun-step-waiting">
            <span className="sb-firstrun-pulse" style={{ display: "inline-block" }}></span>
            <span>{session.analysisNote ?? "Waiting for Claude quota to return…"}</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 18 }}>
          <button className="btn" data-variant="primary" onClick={onFill} disabled={filling || !session.projectDir}>
            {filling ? "Filling…" : "Fill now"}
          </button>
        </div>
        {!session.projectDir && (
          <div style={{ marginTop: 8, color: "var(--text-mute)", fontSize: 11 }}>
            This session is missing repo path metadata, so it cannot be filled automatically.
          </div>
        )}
      </div>
    </div>
  );
}

// ── Session header ─────────────────────────────────────────────────────────────

function SessionHeader({
  session,
  prev,
  next,
  allSessions,
  features,
  onSelectSession,
  onFeatureChange,
}: {
  session: Session;
  prev: Session | null;
  next: Session | null;
  allSessions: Session[];
  features: Feature[];
  onSelectSession: (id: string) => void;
  onFeatureChange: (featureId: string | null) => void;
}) {
  const idx = allSessions.findIndex((s) => s.id === session.id);

  return (
    <div className="sd-header">
      <div className="sd-h-nav">
        <button
          className="sd-h-navbtn"
          disabled={!prev}
          onClick={() => prev && onSelectSession(prev.id)}
          title={prev ? `Previous · ${prev.title}` : "No newer session"}
        >
          <Icons.Chevron size={12} style={{ transform: "rotate(90deg)" }} />
          <span>Newer</span>
        </button>
        <button
          className="sd-h-navbtn"
          disabled={!next}
          onClick={() => next && onSelectSession(next.id)}
          title={next ? `Next · ${next.title}` : "No older session"}
        >
          <span>Older</span>
          <Icons.Chevron size={12} style={{ transform: "rotate(-90deg)" }} />
        </button>
        {allSessions.length > 0 && (
          <span className="sd-h-counter">
            {idx + 1} of {allSessions.length}
          </span>
        )}
      </div>

      <h1 className="sd-h-title">{session.title}</h1>
      <div className="sd-h-meta">
        <span className="hash">{session.commitHash?.slice(0, 7) ?? "—"}</span>
        <span className="dot"></span>
        <span>{timeAgo(session.createdAt)}</span>
        {/* TODO: session.duration not in data model yet */}
        {/* TODO: session.turns not in data model yet */}
        {/* TODO: session.tool not in data model yet */}
        <span style={{ flex: 1 }}></span>
        <FeaturePicker
          session={session}
          features={features}
          onChange={onFeatureChange}
        />
      </div>
    </div>
  );
}

// ── Feature picker ─────────────────────────────────────────────────────────────

function FeaturePicker({
  session,
  features,
  onChange,
}: {
  session: Session;
  features: Feature[];
  onChange: (featureId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const currentFeature = features.find((f) => f.id === session.featureId) ?? null;

  useEffect(() => {
    setOpen(false);
  }, [session.id]);

  useEffect(() => {
    if (!open) return;
    const onClickOut = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", onClickOut);
    return () => document.removeEventListener("mousedown", onClickOut);
  }, [open]);

  const unsorted = !currentFeature;

  return (
    <div className="fpicker" ref={ref}>
      <button
        className={"pill " + (unsorted ? "pill-unsorted" : "")}
        onClick={() => setOpen((v) => !v)}
        title="Click to change feature"
      >
        {unsorted ? (
          <>
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: "var(--text-mute)",
              }}
            ></span>
            <span>Unsorted</span>
          </>
        ) : (
          <span>{currentFeature.name}</span>
        )}
        <Icons.Chevron size={10} stroke="currentColor" />
      </button>

      {open && (
        <div className="fpicker-menu" role="menu">
          <div className="fpicker-section">Features</div>
          {features.length === 0 && (
            <div
              style={{
                padding: "6px 10px",
                fontSize: 12,
                color: "var(--text-mute)",
              }}
            >
              No features yet. Create one in Feature Board.
            </div>
          )}
          {features.map((f) => (
            <button
              key={f.id}
              className="fpicker-item"
              data-active={String(session.featureId === f.id)}
              onClick={() => {
                onChange(f.id);
                setOpen(false);
              }}
            >
              <span
                className="fpicker-dot"
                data-col={
                  f.status === "shipped"
                    ? "done"
                    : f.status === "in_progress"
                    ? "doing"
                    : "todo"
                }
              ></span>
              <span>{f.name}</span>
              {session.featureId === f.id && (
                <Icons.Check size={11} stroke="var(--accent)" sw={2.5} />
              )}
            </button>
          ))}
          <div className="fpicker-divider"></div>
          {!unsorted && (
            <button
              className="fpicker-item"
              style={{ color: "var(--text-mute)" }}
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              <span className="fpicker-dot" data-col="unsorted"></span>
              <span>Move to Unsorted</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── My Take ───────────────────────────────────────────────────────────────────

function MyTake({
  session,
  onUpdate,
}: {
  session: Session;
  onUpdate: (updated: Session) => void;
}) {
  const [note, setNote] = useState(session.myNote ?? "");
  const [newItem, setNewItem] = useState("");
  const [open, setOpen] = useState(!!(session.myNote || (session.myTasks?.length ?? 0) > 0));
  const [aiExpanded, setAiExpanded] = useState(false);
  const [noteEditing, setNoteEditing] = useState(false);

  useEffect(() => {
    setNote(session.myNote ?? "");
    setOpen(!!(session.myNote || (session.myTasks?.length ?? 0) > 0));
    setAiExpanded(false);
    setNewItem("");
    setNoteEditing(false);
  }, [session.id]);

  const noteHtml = useMemo(
    () => note.trim() ? DOMPurify.sanitize(marked.parse(note, { async: false }) as string) : "",
    [note]
  );

  function saveNote() {
    const trimmed = note.trim() || undefined;
    if (trimmed === session.myNote) return;
    onUpdate({ ...session, myNote: trimmed });
  }

  function addFromAI(step: { id: string; text: string }) {
    const already = (session.myTasks ?? []).some((t) => t.text === step.text);
    if (already) return;
    const task: MyTask = { id: crypto.randomUUID(), text: step.text, done: false, fromAI: true };
    onUpdate({ ...session, myTasks: [...(session.myTasks ?? []), task] });
  }

  function addOwn(raw: string) {
    const items = raw.split(";").map(s => s.trim()).filter(Boolean);
    const newTasks: MyTask[] = items.map(text => ({ id: crypto.randomUUID(), text, done: false, fromAI: false }));
    onUpdate({ ...session, myTasks: [...(session.myTasks ?? []), ...newTasks] });
  }

  function toggleTask(id: string) {
    onUpdate({
      ...session,
      myTasks: (session.myTasks ?? []).map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    });
  }

  function deleteTask(id: string) {
    onUpdate({ ...session, myTasks: (session.myTasks ?? []).filter((t) => t.id !== id) });
  }

  if (!open) {
    return (
      <div
        className="card span-2 my-take-invite"
        onClick={() => setOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && setOpen(true)}
      >
        <Icons.Edit size={13} stroke="var(--text-mute)" />
        <span className="my-take-invite-text">What do you actually think about this?</span>
        <span className="my-take-invite-sub">Your decisions, not the AI's suggestions</span>
      </div>
    );
  }

  const aiAddedTexts = new Set((session.myTasks ?? []).filter((t) => t.fromAI).map((t) => t.text));

  return (
    <div className="card span-2 my-take">
      <div className="card-h">
        <Icons.Edit size={13} />
        <span className="title">My Take</span>
        <span className="sub">your decisions</span>
      </div>
      <div className="card-body my-take-body">
        {noteEditing || !note.trim() ? (
          <textarea
            className="my-take-note"
            placeholder="What I'm thinking… (supports Markdown)"
            value={note}
            autoFocus={noteEditing}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => { saveNote(); setNoteEditing(false); }}
          />
        ) : (
          <div
            className="my-take-note-preview"
            onDoubleClick={() => setNoteEditing(true)}
            title="Double-click to edit"
            dangerouslySetInnerHTML={{ __html: noteHtml }}
          />
        )}

        {/* My action items — primary */}
        {(session.myTasks ?? []).length > 0 && (
          <div className="my-take-section">
            <div className="my-take-section-h">My action items</div>
            {(session.myTasks ?? []).map((t) => (
              <div key={t.id} className="my-take-task-row">
                <input type="checkbox" checked={t.done} onChange={() => toggleTask(t.id)} />
                <span className="my-take-task-text" data-done={String(t.done)}>{t.text}</span>
                <button className="my-take-task-del" onClick={() => deleteTask(t.id)} title="Remove">×</button>
              </div>
            ))}
          </div>
        )}

        <input
          className="my-take-add"
          placeholder="+ Add my own item…"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && newItem.trim()) {
              addOwn(newItem.trim());
              setNewItem("");
            }
            if (e.key === "Escape") setNewItem("");
          }}
        />

        {/* AI suggestions — collapsible, secondary */}
        {session.nextSteps.length > 0 && (
          <div className="my-take-section">
            <div className="my-take-ai-toggle-row">
              <button
                className="my-take-ai-toggle"
                onClick={() => setAiExpanded((v) => !v)}
              >
                <Icons.Chevron
                  size={10}
                  style={{ transform: aiExpanded ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 150ms" }}
                />
                <span>AI suggestions ({session.nextSteps.length})</span>
                {aiAddedTexts.size > 0 && (
                  <span className="my-take-ai-badge">{aiAddedTexts.size} added</span>
                )}
              </button>
              {aiAddedTexts.size < session.nextSteps.length && (
                <button className="btn" style={{ fontSize: 11 }}
                  onClick={() => session.nextSteps.forEach(s => addFromAI(s))}>
                  Add all
                </button>
              )}
            </div>
            {aiExpanded && session.nextSteps.map((step) => (
              <div key={step.id} className="my-take-ai-row">
                <span className="my-take-ai-text">{step.text}</span>
                {aiAddedTexts.has(step.text) ? (
                  <span className="my-take-ai-added">✓ Added</span>
                ) : (
                  <button className="btn" onClick={() => addFromAI(step)}>+ Add</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Full detail grid ───────────────────────────────────────────────────────────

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

      {/* Summary card — spans 2 columns */}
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

      {/* Changed files card */}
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

      {/* Risk radar card */}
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

// ── Changed files list ─────────────────────────────────────────────────────────

function ChangedFiles({
  files,
  commitHash,
  projectDir,
}: {
  files: ChangedFile[];
  commitHash?: string;
  projectDir?: string;
}) {
  const [expandedFile, setExpandedFile] = useState<string | null>(null);
  const [diffCache, setDiffCache] = useState<Record<string, string | "loading" | "error">>({});

  async function toggleFile(filePath: string) {
    if (expandedFile === filePath) {
      setExpandedFile(null);
      return;
    }
    setExpandedFile(filePath);
    if (diffCache[filePath] !== undefined || !commitHash || !projectDir) return;
    setDiffCache((prev) => ({ ...prev, [filePath]: "loading" }));
    try {
      const params = new URLSearchParams({ projectDir, commitHash, file: filePath });
      const res = await fetch(`${QUEUE_SERVER}/api/diff?${params}`);
      const json = await res.json() as { diff?: string; error?: string };
      if (!res.ok || json.error) throw new Error(json.error ?? "diff failed");
      setDiffCache((prev) => ({ ...prev, [filePath]: json.diff ?? "" }));
    } catch {
      setDiffCache((prev) => ({ ...prev, [filePath]: "error" }));
    }
  }

  const KindIcon = ({ kind }: { kind: string }) => {
    if (kind === "created") return <Icons.FilePlus size={13} />;
    if (kind === "deleted") return <Icons.FileMinus size={13} />;
    return <Icons.FileEdit size={13} />;
  };

  const kindAbbr = (t: string) =>
    t === "created" ? "A" : t === "deleted" ? "D" : "M";

  const canExpand = !!(commitHash && projectDir);

  return (
    <div className="cf-list">
      {files.map((f, i) => {
        const parts = f.path.split("/");
        const fileName = parts.pop() ?? f.path;
        const dir = parts.length > 0 ? parts.join("/") + "/" : "";
        const isExpanded = expandedFile === f.path;
        const diffState = diffCache[f.path];
        return (
          <div key={i}>
            <div
              className="cf-row"
              data-expandable={String(canExpand)}
              data-expanded={String(isExpanded)}
              title={canExpand ? "Click to view diff" : f.path}
              onClick={() => canExpand && toggleFile(f.path)}
            >
              <span className="cf-icon" data-kind={kindAbbr(f.changeType)}>
                <KindIcon kind={f.changeType} />
              </span>
              <span className="cf-path">
                <span className="dir">{dir}</span>
                {fileName}
              </span>
              <span className="cf-stats" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    fontSize: 10,
                    color: `var(--${
                      f.riskLevel === "high"
                        ? "red"
                        : f.riskLevel === "medium"
                        ? "amber"
                        : "text-mute"
                    })`,
                    textTransform: "uppercase",
                    fontWeight: 500,
                  }}
                >
                  {f.riskLevel}
                </span>
                {canExpand && (
                  <Icons.Chevron
                    size={10}
                    stroke="var(--text-faint)"
                    style={{ transition: "transform 150ms", transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)" }}
                  />
                )}
              </span>
            </div>
            {isExpanded && (
              <DiffViewer diffState={diffState} />
            )}
          </div>
        );
      })}
      {files.length === 0 && (
        <div style={{ padding: "12px 6px", color: "var(--text-mute)", fontSize: 12 }}>
          No files changed.
        </div>
      )}
    </div>
  );
}

function DiffViewer({ diffState }: { diffState: string | "loading" | "error" | undefined }) {
  if (!diffState || diffState === "loading") {
    return (
      <div className="diff-block diff-loading">
        <span className="sb-spin" style={{ width: 10, height: 10 }}></span>
        <span>Loading diff…</span>
      </div>
    );
  }
  if (diffState === "error") {
    return (
      <div className="diff-block diff-error">Could not load diff — is the queue server running?</div>
    );
  }

  // Strip commit header: find first "diff --git" line
  const startIdx = diffState.indexOf("\ndiff --git");
  const raw = startIdx !== -1 ? diffState.slice(startIdx + 1) : diffState;
  const lines = raw.split("\n");

  return (
    <div className="diff-block">
      {lines.map((line, i) => {
        let kind = " ";
        if (line.startsWith("+") && !line.startsWith("+++")) kind = "+";
        else if (line.startsWith("-") && !line.startsWith("---")) kind = "-";
        else if (line.startsWith("@@")) kind = "@@";
        else if (line.startsWith("diff ") || line.startsWith("index ") || line.startsWith("--- ") || line.startsWith("+++ ")) kind = "meta";
        return (
          <span key={i} className="diff-line" data-k={kind}>
            {line || " "}
          </span>
        );
      })}
    </div>
  );
}

// ── Risk heatmap ───────────────────────────────────────────────────────────────

function RiskHeatmap({
  heatmap,
  risks,
}: {
  heatmap: HeatmapData;
  risks: Session["risks"];
}) {
  return (
    <div className="heat">
      {/* Risk summary note from heatmap */}
      {heatmap.risk && (
        <div className="risk-note" data-level={heatmap.risk.level}>
          <div className="risk-note-h">
            <Icons.Sparkle size={11} />
            <span className="risk-note-headline">{heatmap.risk.headline}</span>
            <span className="risk-note-level" data-level={heatmap.risk.level}>
              {heatmap.risk.level} risk
            </span>
          </div>
          <ul className="risk-note-list">
            {heatmap.risk.notes.map((n, i) => (
              <li key={i} data-kind={n.kind}>
                <span className="risk-note-bullet">
                  {n.kind === "warn" ? (
                    <Icons.AlertTri size={10} sw={2} />
                  ) : n.kind === "ok" ? (
                    <Icons.Check size={10} sw={2.6} />
                  ) : (
                    <span
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: "50%",
                        background: "currentColor",
                      }}
                    ></span>
                  )}
                </span>
                <span>{n.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Additional risks from session data */}
      {risks.length > 0 && (
        <>
          <div
            style={{
              fontSize: 11,
              color: "var(--text-mute)",
              padding: "8px 0 4px",
              fontWeight: 500,
            }}
          >
            AI risk analysis
          </div>
          {risks.map((r, i) => (
            <div
              key={i}
              style={{
                padding: "6px 8px",
                marginBottom: 4,
                borderRadius: 5,
                background:
                  r.severity === "high"
                    ? "color-mix(in oklab, var(--red) 8%, transparent)"
                    : r.severity === "medium"
                    ? "color-mix(in oklab, var(--amber) 8%, transparent)"
                    : "var(--surface-2)",
                border: `1px solid ${
                  r.severity === "high"
                    ? "color-mix(in oklab, var(--red) 20%, transparent)"
                    : r.severity === "medium"
                    ? "color-mix(in oklab, var(--amber) 20%, transparent)"
                    : "var(--border)"
                }`,
                fontSize: 11.5,
              }}
            >
              <div
                style={{
                  fontWeight: 500,
                  color: "var(--text)",
                  marginBottom: 2,
                }}
              >
                {r.title}
              </div>
              <div style={{ color: "var(--text-mute)" }}>{r.reason}</div>
            </div>
          ))}
        </>
      )}

      {/* Heatmap legend */}
      <div className="heat-legend">
        <span>cool</span>
        <span className="heat-legend-bar"></span>
        <span>hot</span>
        <span style={{ marginLeft: "auto", color: "var(--text-faint)" }}>
          by risk level
        </span>
      </div>

      {/* File tree heatmap */}
      <div className="heat-tree">
        {heatmap.dirs.map((d) => (
          <div key={d.name} className="heat-dir">
            <div className="heat-dir-label">
              <Icons.Folder size={11} />
              <span>{d.name}</span>
              <span className="count">{d.files.length}</span>
            </div>
            {d.files.map((f) => (
              <div key={f.name} className="heat-row">
                <div
                  className="heat-cell"
                  style={{
                    color:
                      f.weight > 0.55 ? "var(--accent-fg)" : "var(--text)",
                  }}
                  title={`${f.churn} — ${f.label}`}
                >
                  <span className="bg"></span>
                  <span
                    className="fill"
                    style={{
                      width: `${Math.max(6, f.weight * 100)}%`,
                      opacity: 0.25 + f.weight * 0.75,
                    }}
                  ></span>
                  <span className="name">{f.name}</span>
                </div>
                <span className="heat-meta">{f.churn}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Stats footer */}
      <div className="heat-summary">
        <div className="heat-summary-stat">
          <span className="v">{heatmap.stats.files}</span>
          <span className="l">Files</span>
        </div>
        <div className="heat-summary-stat">
          <span className="v" style={{ color: "var(--green)" }}>
            +{heatmap.stats.added}
          </span>
          <span className="l">Added</span>
        </div>
        <div className="heat-summary-stat">
          <span className="v" style={{ color: "var(--red)" }}>
            −{heatmap.stats.removed}
          </span>
          <span className="l">Removed</span>
        </div>
      </div>
    </div>
  );
}

// ── State variants ─────────────────────────────────────────────────────────────

function AnalyzingState() {
  return (
    <div className="page">
      <div className="sd-grid">
        <div className="card span-2">
          <div className="card-h">
            <span
              className="title"
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <span className="sb-spin" style={{ width: 10, height: 10 }}></span>
              <span>Analyzing this session…</span>
            </span>
          </div>
          <div className="card-body">
            <div
              style={{ padding: 20, color: "var(--text-mute)", fontSize: 13 }}
            >
              Claude is summarizing this commit. This usually takes 10–30
              seconds.
            </div>
          </div>
        </div>

        {/* Skeleton cards */}
        <div className="card">
          <div className="card-h">
            <Icons.Code size={13} />
            <span className="title">Changed files</span>
          </div>
          <div className="card-body" style={{ padding: 10 }}>
            {[78, 60, 88, 50, 72].map((w, i) => (
              <div key={i} className="cf-row" style={{ padding: "8px 6px" }}>
                <span
                  className="sk-block"
                  style={{ width: 14, height: 14 }}
                ></span>
                <span
                  className="sk-block"
                  style={{ height: 12, width: `${w}%`, marginLeft: 4 }}
                ></span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-h">
            <Icons.AlertTri size={13} />
            <span className="title">Risk radar</span>
          </div>
          <div className="card-body">
            {[40, 80, 30, 65, 50].map((w, i) => (
              <div
                key={i}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 56px",
                  gap: 10,
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <span
                  className="sk-block"
                  style={{ height: 22, borderRadius: 4, width: "100%" }}
                ></span>
                <span
                  className="sk-block"
                  style={{ height: 10, width: 40 }}
                ></span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ErrorState() {
  return (
    <div className="card">
      <div className="card-body" style={{ padding: "36px 32px" }}>
        <div className="sd-error">
          <div className="sd-error-icon">
            <Icons.AlertTri size={20} />
          </div>
          <div className="sd-error-title">Analysis failed</div>
          <div className="sd-error-msg">
            Something went wrong while analysing this session.
          </div>
          <div className="sd-error-actions">
            <button className="btn" data-variant="ghost">
              View raw diff
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function NoAnalysisState() {
  return (
    <div className="card">
      <div
        className="card-body"
        style={{ padding: "60px 40px", textAlign: "center" }}
      >
        <div className="sd-empty-icon">
          <Icons.Brain size={20} />
        </div>
        <div
          style={{
            fontSize: 15,
            fontWeight: 500,
            color: "var(--text)",
            marginBottom: 6,
          }}
        >
          No analysis yet
        </div>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-mute)",
            maxWidth: 380,
            margin: "0 auto",
            lineHeight: 1.55,
          }}
        >
          This session predates the current hook version.
        </div>
      </div>
    </div>
  );
}

// Re-export StatusIcon so it's available if needed by parent
export { StatusIcon };
