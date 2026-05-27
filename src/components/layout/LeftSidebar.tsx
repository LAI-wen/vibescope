import { useState, useEffect } from "react";
import { Plus, Activity, LayoutGrid, ShieldAlert, Settings, Circle } from "lucide-react";
import { SessionCard } from "../session/SessionCard";
import { useAppStore } from "../../store/useAppStore";
import { getAllProjects, getSessionsByProject, putProject } from "../../lib/db";
import { cn } from "../../lib/cn";
import { nanoid } from "nanoid";
import type { Project, Session, AppView } from "../../types/index";

const navItems: { icon: React.ElementType; label: string; view: AppView }[] = [
  { icon: LayoutGrid, label: "Features", view: "feature-board" },
  { icon: ShieldAlert, label: "Errors", view: "error-radar" },
  { icon: Settings, label: "Settings", view: "settings" },
];

export function LeftSidebar() {
  const { currentView, activeProjectId, selectedSessionId, navigateTo, setActiveProjectId } =
    useAppStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);

  useEffect(() => {
    getAllProjects().then((ps) => {
      setProjects(ps);
      if (ps.length > 0 && !useAppStore.getState().activeProjectId) {
        setActiveProjectId(ps[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (!activeProjectId) return;
    const refresh = () => getSessionsByProject(activeProjectId).then(setSessions);
    refresh();
    const interval = setInterval(refresh, 2000);
    return () => clearInterval(interval);
  }, [activeProjectId]);

  async function handleNewProject() {
    const name = prompt("Project name:");
    if (!name) return;
    const project: Project = {
      id: nanoid(),
      name,
      defaultBranch: "main",
      createdAt: new Date().toISOString(),
    };
    await putProject(project);
    setProjects((ps) => [...ps, project]);
    setActiveProjectId(project.id);
  }

  return (
    <aside
      className="w-[220px] shrink-0 flex flex-col h-screen"
      style={{
        borderRight: "1px solid rgba(255,255,255,0.07)",
        background: "rgba(255,255,255,0.015)",
      }}
    >
      {/* Logo */}
      <div className="p-4" style={{ borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
        <div className="flex items-center gap-2 mb-3">
          <Activity size={16} style={{ color: "#00e5cc" }} />
          <span
            className="font-bold text-sm tracking-tight"
            style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
          >
            VibeScope
          </span>
          <Circle
            size={6}
            className="ml-auto"
            style={{
              color: activeProjectId ? "#00e5cc" : "#3f3f46",
              fill: "currentColor",
            }}
          />
        </div>

        {/* Project switcher */}
        <select
          value={activeProjectId ?? ""}
          onChange={(e) => setActiveProjectId(e.target.value || null)}
          className="w-full text-xs rounded-lg px-2 py-1.5 appearance-none mb-2"
          style={{
            background: "rgba(255,255,255,0.05)",
            border: "1px solid rgba(255,255,255,0.1)",
            color: "#e8e8e8",
          }}
        >
          {projects.length === 0 && <option value="">No projects</option>}
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <button
          onClick={() => navigateTo("new-session")}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all"
          style={{
            background: currentView === "new-session" ? "#00e5cc" : "rgba(255,255,255,0.05)",
            border: "1px solid rgba(255,255,255,0.08)",
            color: currentView === "new-session" ? "#000" : "#71717a",
          }}
        >
          <Plus size={12} />
          New Session
        </button>
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {sessions.length === 0 && (
          <p className="text-xs px-2 py-4 text-center" style={{ color: "#3f3f46" }}>
            No sessions yet.
          </p>
        )}
        {sessions.map((session) => (
          <SessionCard
            key={session.id}
            session={session}
            isSelected={currentView === "session-detail" && selectedSessionId === session.id}
            onClick={() => navigateTo("session-detail", { sessionId: session.id })}
          />
        ))}
      </div>

      {/* Bottom nav */}
      <div className="p-2 space-y-0.5" style={{ borderTop: "1px solid rgba(255,255,255,0.07)" }}>
        {navItems.map(({ icon: Icon, label, view }) => (
          <button
            key={view}
            onClick={() => navigateTo(view)}
            className={cn("w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-all")}
            style={
              currentView === view
                ? { background: "#00e5cc", color: "#000" }
                : { color: "#71717a" }
            }
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
        <button
          onClick={handleNewProject}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-all"
          style={{ color: "#3f3f46" }}
        >
          <Plus size={14} />
          Add Project
        </button>
      </div>
    </aside>
  );
}
