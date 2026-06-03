import { useState, useEffect, useRef } from "react";
import Icons from "../ui/Icons";
import { useAppStore } from "../../store/useAppStore";
import { getAllProjects, putProject, deleteProject, getProject } from "../../lib/db";
import { nanoid } from "nanoid";
import type { Project } from "../../types/index";
import { SetupScreen } from "../ui/SetupScreen";

function projectColor(name: string): string {
  const colors = ["#5e6ad2", "#7c3aed", "#06b6d4", "#22c55e", "#f97316", "#ef4444"];
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) & 0xffffffff;
  return colors[Math.abs(hash) % colors.length];
}

export function ProjectSwitcher() {
  const { activeProjectId, setActiveProjectId } = useAppStore();

  const [projects, setProjects] = useState<Project[]>([]);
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
  const [setupProject, setSetupProject] = useState<{ id: string; name: string; repoPath: string } | null>(null);
  const projRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getAllProjects().then((ps) => {
      setProjects(ps);
      if (ps.length > 0 && !useAppStore.getState().activeProjectId) {
        const lastId = localStorage.getItem("vs-last-project");
        const target = lastId ? ps.find(p => p.id === lastId) ?? ps[0] : ps[0];
        setActiveProjectId(target.id);
      }
    });
  }, [setActiveProjectId]);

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

  const currentProject = projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null;

  function openAddProject() {
    setAddingProject(true);
    setEditingId(null);
    setNewProjName("");
    setNewProjPath("");
  }

  async function handleConfirmAddProject() {
    const name = newProjName.trim();
    if (!name) return;
    const repoPath = newProjPath.trim();
    const project: Project = {
      id: nanoid(),
      name,
      repoPath: repoPath || undefined,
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
    if (repoPath) {
      setSetupProject({ id: project.id, name, repoPath });
    }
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
    if (url && !/^https?:\/\/[^\s/]+\.[^\s/]/.test(url)) {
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
    <>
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
                    const picked = await window.electronAPI?.pickFolder();
                    if (picked) setEditPath(picked);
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
                  onClick={() => {
                    localStorage.setItem("vs-last-project", p.id);
                    setActiveProjectId(p.id);
                    setProjOpen(false);
                    setEditingId(null);
                  }}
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
                  const picked = await window.electronAPI?.pickFolder();
                  if (picked) setNewProjPath(picked);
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

    {setupProject && (
      <SetupScreen
        projectName={setupProject.name}
        repoPath={setupProject.repoPath}
        onDone={async (standards) => {
          if (standards && setupProject) {
            const project = await getProject(setupProject.id);
            if (project) {
              await putProject({
                ...project,
                stackDetected: true,
                standards: {
                  promptSummary: standards.promptSummary,
                  fullDoc: standards.fullDoc,
                  generatedAt: new Date().toISOString(),
                  detectedStack: standards.detectedStack,
                },
              });
            }
          } else if (setupProject) {
            const project = await getProject(setupProject.id);
            if (project) {
              await putProject({ ...project, stackDetected: false });
            }
          }
          setSetupProject(null);
        }}
      />
    )}
    </>
  );
}
