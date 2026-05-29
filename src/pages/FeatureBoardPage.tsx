import { useEffect, useState } from "react";
import { nanoid } from "nanoid";
import Icons from "../components/ui/Icons";
import { useAppStore } from "../store/useAppStore";
import {
  getFeaturesByProject,
  getSessionsByProject,
  putFeature,
  putSession,
  deleteFeature,
} from "../lib/db";
import { timeAgo } from "../lib/timeAgo";
import type { Feature, Session, FeatureStatus } from "../types/index";

const COLUMNS: { id: FeatureStatus; name: string }[] = [
  { id: "todo", name: "Todo" },
  { id: "in_progress", name: "In progress" },
  { id: "shipped", name: "Shipped" },
];

export function FeatureBoardPage() {
  const { activeProjectId, navigateTo, setToast } = useAppStore();
  const [features, setFeatures] = useState<Feature[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);

  // ── Selected feature (drives detail strip) ────────────
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [confirmDeleteFeatureId, setConfirmDeleteFeatureId] = useState<string | null>(null);

  // Drag state — { from: colId, id: featureId }
  const [drag, setDrag] = useState<{ from: FeatureStatus; id: string } | null>(null);
  // Drop target — { col: colId, beforeIndex: number }
  const [dropTarget, setDropTarget] = useState<{ col: FeatureStatus; beforeIndex: number } | null>(null);

  useEffect(() => {
    setSelectedFeatureId(null);
    if (!activeProjectId) return;
    let cancelled = false;
    Promise.all([
      getFeaturesByProject(activeProjectId),
      getSessionsByProject(activeProjectId),
    ]).then(([feats, sess]) => {
      if (!cancelled) {
        setFeatures(feats);
        setSessions(sess);
      }
    });
    return () => { cancelled = true; };
  }, [activeProjectId]);

  // ── Drag handlers ─────────────────────────────────────
  function onDragStart(colId: FeatureStatus, featureId: string, e: React.DragEvent) {
    setDrag({ from: colId, id: featureId });
    e.dataTransfer.effectAllowed = "move";
    try { e.dataTransfer.setData("text/plain", featureId); } catch { /* setData throws in Firefox on drag start */ }
  }

  function onDragEnd() {
    setDrag(null);
    setDropTarget(null);
  }

  function onDragOverCard(e: React.DragEvent, col: FeatureStatus, idx: number) {
    if (!drag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const before = (e.clientY - rect.top) < rect.height / 2;
    setDropTarget({ col, beforeIndex: before ? idx : idx + 1 });
  }

  function onDragOverEmpty(e: React.DragEvent, col: FeatureStatus, colLength: number) {
    if (!drag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropTarget({ col, beforeIndex: colLength });
  }

  function onDrop(e: React.DragEvent) {
    if (!drag || !dropTarget) return;
    e.preventDefault();

    setFeatures((prev) => {
      // Build per-column lists
      const colMap: Record<FeatureStatus, Feature[]> = {
        todo: prev.filter((f) => f.status === "todo"),
        in_progress: prev.filter((f) => f.status === "in_progress"),
        shipped: prev.filter((f) => f.status === "shipped"),
      };

      const srcList = colMap[drag.from];
      const srcIdx = srcList.findIndex((f) => f.id === drag.id);
      if (srcIdx === -1) return prev;
      const [moved] = srcList.splice(srcIdx, 1);

      const dstList = drag.from === dropTarget.col ? srcList : colMap[dropTarget.col];
      let insertAt = dropTarget.beforeIndex;
      if (drag.from === dropTarget.col && srcIdx < dropTarget.beforeIndex) {
        insertAt = dropTarget.beforeIndex - 1;
      }
      const updatedFeature: Feature = {
        ...moved,
        status: dropTarget.col,
        ...(dropTarget.col === "shipped" && !moved.shippedAt ? { shippedAt: new Date().toISOString() } : {}),
      };
      dstList.splice(insertAt, 0, updatedFeature);

      putFeature(updatedFeature).catch(() => {
        setToast({ title: "Save failed", body: "Column change wasn't saved — reload to resync.", sessionId: null });
      });

      return [
        ...colMap.todo,
        ...colMap.in_progress,
        ...colMap.shipped,
      ];
    });

    setDrag(null);
    setDropTarget(null);
  }

  async function handleDeleteFeature(featureId: string) {
    const toUnassign = sessions.filter((s) => s.featureId === featureId);
    try {
      await Promise.all([
        deleteFeature(featureId),
        ...toUnassign.map((s) => putSession({ ...s, featureId: undefined })),
      ]);
      setSessions((ss) => ss.map((s) => s.featureId === featureId ? { ...s, featureId: undefined } : s));
      setFeatures((fs) => fs.filter((f) => f.id !== featureId));
      setSelectedFeatureId(null);
      setConfirmDeleteFeatureId(null);
    } catch {
      setConfirmDeleteFeatureId(null);
      setToast({ title: "Delete failed", body: "Could not delete feature — try again.", sessionId: null });
    }
  }

  // ── Add feature ───────────────────────────────────────
  const [addingFeature, setAddingFeature] = useState(false);
  const [newFeatureName, setNewFeatureName] = useState("");

  async function handleConfirmAddFeature() {
    if (!activeProjectId) return;
    const names = newFeatureName
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean);
    if (names.length === 0) return;
    const newFeatures: Feature[] = names.map((name) => ({
      id: nanoid(),
      projectId: activeProjectId,
      name,
      status: "todo",
      createdAt: new Date().toISOString(),
    }));
    try {
      await Promise.all(newFeatures.map(putFeature));
      setFeatures((fs) => [...fs, ...newFeatures]);
      setAddingFeature(false);
      setNewFeatureName("");
    } catch {
      setToast({ title: "Save failed", body: "Could not create feature — try again.", sessionId: null });
    }
  }

  // ── Assign / unassign session ─────────────────────────
  async function handleAssignFeature(sessionId: string, featureId: string) {
    if (!featureId) return;
    const session = sessions.find((s) => s.id === sessionId);
    if (!session) return;
    const updated = { ...session, featureId };
    setSessions((ss) => ss.map((s) => (s.id === sessionId ? updated : s)));
    try {
      await putSession(updated);
    } catch {
      setSessions((ss) => ss.map((s) => (s.id === sessionId ? session : s)));
      setToast({ title: "Save failed", body: "Could not assign session — try again.", sessionId: null });
    }
  }

  async function handleUnassignSession(sessionId: string) {
    const session = sessions.find((s) => s.id === sessionId);
    if (!session) return;
    const updated: Session = { ...session, featureId: undefined };
    setSessions((ss) => ss.map((s) => (s.id === sessionId ? updated : s)));
    try {
      await putSession(updated);
    } catch {
      setSessions((ss) => ss.map((s) => (s.id === sessionId ? session : s)));
      setToast({ title: "Save failed", body: "Could not unassign session — try again.", sessionId: null });
    }
  }

  if (!activeProjectId) {
    return (
      <div className="page" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontSize: 13, color: "var(--text-mute)" }}>Select a project first.</span>
      </div>
    );
  }

  const unsortedSessions = sessions.filter((s) => !s.featureId);

  return (
    <div className="page" style={{ display: "flex", flexDirection: "column" }}>
      {/* Page header */}
      <div className="page-h">
        <div>
          <div className="sub">Feature Board</div>
          <div className="title">Roadmap</div>
        </div>
        <div className="page-h-actions">
          {addingFeature ? (
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                autoFocus
                className="sb-proj-input"
                style={{ width: 200 }}
                placeholder="Feature name, or A, B, C for bulk"
                value={newFeatureName}
                onChange={(e) => setNewFeatureName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleConfirmAddFeature();
                  if (e.key === "Escape") { setAddingFeature(false); setNewFeatureName(""); }
                }}
              />
              <button className="btn" onClick={() => { setAddingFeature(false); setNewFeatureName(""); }}>
                Cancel
              </button>
              <button className="btn" data-variant="primary" onClick={handleConfirmAddFeature}>
                Create
              </button>
            </div>
          ) : (
            <button className="btn" data-variant="primary" onClick={() => { setAddingFeature(true); setNewFeatureName(""); }}>
              <Icons.Plus size={12} /> Add feature
            </button>
          )}
        </div>
      </div>

      {/* Inbox: unsorted sessions */}
      {unsortedSessions.length > 0 && (
        <div className="fb-inbox">
          <div className="fb-inbox-h">
            <Icons.Sparkle size={12} stroke="var(--accent)" />
            <span>Inbox</span>
            <span className="badge">{unsortedSessions.length} unsorted</span>
            <span style={{ flex: 1 }}></span>
            <span style={{ fontSize: 11, color: "var(--text-mute)" }}>Assign sessions to features</span>
          </div>
          {unsortedSessions.map((s) => (
            <div key={s.id} className="fb-inbox-item">
              <span className="fb-inbox-item-title">{s.title}</span>
              <select
                className="fb-inbox-select"
                value=""
                onChange={(e) => handleAssignFeature(s.id, e.target.value)}
              >
                <option value="">Assign to feature…</option>
                {features.map((f) => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      {/* Kanban board */}
      <div className="fb-board" style={{ flex: 1, minHeight: 180 }}>
        {COLUMNS.map((col) => {
          const colFeatures = features.filter((f) => f.status === col.id);
          const isDragTarget = !!(drag && dropTarget?.col === col.id);

          return (
            <div
              key={col.id}
              className="fb-col"
              data-drag-target={String(isDragTarget)}
              onDragOver={(e) => {
                if (colFeatures.length === 0) onDragOverEmpty(e, col.id, 0);
              }}
              onDrop={onDrop}
            >
              {/* Column header */}
              <div className="fb-col-h">
                <span className="status-dot" data-col={col.id}></span>
                <span className="fb-col-name">{col.name}</span>
                <span className="badge">{colFeatures.length}</span>
              </div>

              {/* Cards */}
              <div className="fb-col-cards">
                {colFeatures.map((f, idx) => {
                  const sessionCount = sessions.filter((s) => s.featureId === f.id).length;
                  return (
                    <div key={f.id}>
                      {/* Drop indicator before card */}
                      {dropTarget?.col === col.id && dropTarget.beforeIndex === idx && (
                        <div className="fb-drop-zone"></div>
                      )}
                      <div
                        className="fb-card"
                        draggable
                        data-dragging={String(drag?.id === f.id)}
                        data-selected={String(selectedFeatureId === f.id)}
                        onClick={() => setSelectedFeatureId(selectedFeatureId === f.id ? null : f.id)}
                        onDragStart={(e) => onDragStart(col.id, f.id, e)}
                        onDragEnd={onDragEnd}
                        onDragOver={(e) => onDragOverCard(e, col.id, idx)}
                        onDrop={onDrop}
                      >
                        <div className="fb-card-name">{f.name}</div>
                        <div className="fb-card-meta">
                          <span>{sessionCount} session{sessionCount !== 1 ? "s" : ""}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Drop indicator at end of column */}
                {dropTarget?.col === col.id && dropTarget.beforeIndex === colFeatures.length && (
                  <div className="fb-drop-zone"></div>
                )}

                {/* Empty state */}
                {colFeatures.length === 0 && (
                  <div
                    className="fb-col-empty"
                    onDragOver={(e) => onDragOverEmpty(e, col.id, 0)}
                    onDrop={onDrop}
                  >
                    Drop here
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Detail strip */}
      {selectedFeatureId && (() => {
        const feature = features.find((f) => f.id === selectedFeatureId);
        if (!feature) return null;
        const featureSessions = sessions.filter((s) => s.featureId === selectedFeatureId);
        return (
          <div className="fb-strip">
            <div className="fb-strip-header">
              <span className="fb-strip-header-name">{feature.name}</span>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {confirmDeleteFeatureId === feature.id ? (
                  <>
                    <span style={{ fontSize: 11, color: "var(--text-mute)" }}>Delete feature?</span>
                    <button className="btn" onClick={() => setConfirmDeleteFeatureId(null)}>Cancel</button>
                    <button className="btn" data-variant="danger" onClick={() => handleDeleteFeature(feature.id)}>
                      Delete
                    </button>
                  </>
                ) : (
                  <button className="btn" data-variant="ghost"
                    onClick={() => setConfirmDeleteFeatureId(feature.id)}
                    style={{ color: "var(--text-mute)" }}
                  >
                    <Icons.Trash size={11} /> Delete
                  </button>
                )}
                <button className="btn" onClick={() => { setSelectedFeatureId(null); setConfirmDeleteFeatureId(null); }}>× Close</button>
              </div>
            </div>
            <div className="fb-strip-sessions-only">
              <div className="fb-strip-section-h">Sessions</div>
              <div className="fb-strip-session-list">
                {featureSessions.length === 0 ? (
                  <div className="fb-strip-empty">No sessions assigned to this feature yet.</div>
                ) : (
                  featureSessions.map((s) => (
                    <div key={s.id} className="fb-strip-session-item">
                      <div
                        className="fb-strip-session-item-body"
                        onClick={() => navigateTo("session-detail", { sessionId: s.id })}
                      >
                        <span className="fb-strip-session-title">{s.title}</span>
                        <div className="fb-strip-session-meta">
                          {s.commitHash && (
                            <span className="fb-strip-session-hash">{s.commitHash.slice(0, 7)}</span>
                          )}
                          <span>{timeAgo(s.createdAt)}</span>
                        </div>
                      </div>
                      {features.filter(f => f.id !== selectedFeatureId).length > 0 && (
                        <select
                          className="fb-strip-session-move"
                          value=""
                          title="Move to another feature"
                          onChange={(e) => { if (e.target.value) handleAssignFeature(s.id, e.target.value); }}
                        >
                          <option value="">Move…</option>
                          {features.filter(f => f.id !== selectedFeatureId).map(f => (
                            <option key={f.id} value={f.id}>{f.name}</option>
                          ))}
                        </select>
                      )}
                      <button
                        className="fb-strip-session-unassign"
                        onClick={() => handleUnassignSession(s.id)}
                        title="Remove from feature"
                      >×</button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
