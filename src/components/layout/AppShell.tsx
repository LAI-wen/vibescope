import { useEffect, useRef, useState } from "react";
import { LeftSidebar } from "./LeftSidebar";
import { RightPanel } from "./RightPanel";
import { useAppStore } from "../../store/useAppStore";
import { deleteSession, getAllProjects, getSessionsByProject } from "../../lib/db";
import { ChevronRight, PanelLeft, PanelRight, Sun, Moon, Sparkle, Plus, Trash } from "../ui/Icons";
import { Onboarding } from "../ui/Onboarding";
import { WaitingScreen } from "../ui/WaitingScreen";
import { SessionDetailPage } from "../../pages/SessionDetailPage";
import { FeatureBoardPage } from "../../pages/FeatureBoardPage";
import { ErrorRadarPage } from "../../pages/ErrorRadarPage";
import { SettingsPage } from "../../pages/SettingsPage";

function Topbar() {
  const {
    currentView,
    selectedSessionId,
    sidebarCollapsed,
    setSidebarCollapsed,
    rightCollapsed,
    setRightCollapsed,
    theme,
    setTheme,
  } = useAppStore();

  const userOverrodeRight = useRef(false);

  useEffect(() => {
    if (userOverrodeRight.current) return;
    setRightCollapsed(currentView !== "session-detail");
  }, [currentView, setRightCollapsed]);

  const crumbs = (() => {
    if (currentView === "session-detail") return ["Sessions", selectedSessionId ? "Session detail" : "—"];
    if (currentView === "feature-board")  return ["Roadmap", "Feature Board"];
    if (currentView === "error-radar")    return ["Diagnostics", "Error Radar"];
    if (currentView === "settings")       return ["Configuration", "Settings"];
    return ["VibeScope", "—"];
  })();

  function handleToggleRight() {
    userOverrodeRight.current = true;
    setRightCollapsed(!rightCollapsed);
  }

  return (
    <div className="topbar">
      <button
        className="icon-btn"
        title={sidebarCollapsed ? "Show sidebar (⌘\\)" : "Hide sidebar (⌘\\)"}
        onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        data-active={String(sidebarCollapsed)}
      >
        <PanelLeft size={14} />
      </button>

      <div className="crumbs">
        <span>{crumbs[0]}</span>
        <ChevronRight size={11} stroke="var(--text-faint)" />
        <span className="current">{crumbs[1]}</span>
      </div>

      <div className="topbar-right">
        <button
          className="icon-btn"
          title="Toggle dark/light"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        >
          {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <button
          className="icon-btn"
          title={rightCollapsed ? "Show right panel (⌘.)" : "Hide right panel (⌘.)"}
          onClick={handleToggleRight}
          data-active={String(rightCollapsed)}
        >
          <PanelRight size={14} />
        </button>
      </div>
    </div>
  );
}

export function AppShell() {
  const {
    currentView,
    sidebarCollapsed,
    rightCollapsed,
    toast,
    setToast,
    pendingDeleteId,
    setPendingDeleteId,
    selectedSessionId,
    navigateTo,
    activeProjectId,
  } = useAppStore();

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showWaiting, setShowWaiting] = useState(false);
  const [activeProjectName, setActiveProjectName] = useState("");

  useEffect(() => {
    getAllProjects().then(projects => {
      if (projects.length === 0) setShowOnboarding(true);
    });
  }, []);

  useEffect(() => {
    if (!activeProjectId) return;
    getAllProjects().then(projects => {
      const p = projects.find(p => p.id === activeProjectId);
      setActiveProjectName(p?.name ?? "");
    });
    getSessionsByProject(activeProjectId).then(sessions => {
      setShowWaiting(sessions.length === 0);
    });
  }, [activeProjectId]);

  useEffect(() => {
    if (!activeProjectId || !showWaiting) return;
    const onDbChanged = () => {
      getSessionsByProject(activeProjectId).then(sessions => {
        if (sessions.length > 0) setShowWaiting(false);
      });
    };
    window.addEventListener("vs-db-changed", onDbChanged);
    return () => window.removeEventListener("vs-db-changed", onDbChanged);
  }, [activeProjectId, showWaiting]);

  // Centralized auto-dismiss: any toast clears after 5s, resets timer when toast changes
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    if (toast) toastTimer.current = setTimeout(() => setToast(null), 5000);
    return () => { if (toastTimer.current) clearTimeout(toastTimer.current); };
  }, [toast, setToast]);

  async function handleConfirmDelete() {
    if (!pendingDeleteId) return;
    try {
      await deleteSession(pendingDeleteId);
      if (selectedSessionId === pendingDeleteId) {
        navigateTo("session-detail", { sessionId: undefined });
      }
      setToast({ title: "Session deleted", body: "1 session removed", sessionId: null });
    } catch {
      setToast({ title: "Delete failed", body: "Could not delete session — try again.", sessionId: null });
    } finally {
      setPendingDeleteId(null);
    }
  }

  return (
    <div
      className="app"
      data-sidebar={sidebarCollapsed ? "collapsed" : "expanded"}
      data-rightpanel={rightCollapsed ? "collapsed" : "expanded"}
    >
      <LeftSidebar />

      <main className="main">
        <Topbar />
        {currentView === "session-detail" && (
          showWaiting
            ? <WaitingScreen projectName={activeProjectName} onSkip={() => setShowWaiting(false)} />
            : <SessionDetailPage />
        )}
        {currentView === "feature-board"  && <FeatureBoardPage />}
        {currentView === "error-radar"    && <ErrorRadarPage />}
        {currentView === "settings"       && <SettingsPage />}
      </main>

      <RightPanel />

      {toast && (
        <div
          className="toast"
          onClick={() => {
            if (toast.sessionId) navigateTo("session-detail", { sessionId: toast.sessionId });
            setToast(null);
          }}
        >
          <div className="toast-icon">
            <Sparkle size={13} stroke="var(--accent)" />
          </div>
          <div className="toast-body">
            <div className="toast-t">{toast.title}</div>
            <div className="toast-d">{toast.body}</div>
          </div>
          <button
            className="toast-x"
            onClick={(e) => {
              e.stopPropagation();
              setToast(null);
            }}
          >
            <Plus size={12} style={{ transform: "rotate(45deg)" }} />
          </button>
        </div>
      )}

      {pendingDeleteId && (
        <div
          className="drawer-scrim"
          onClick={() => setPendingDeleteId(null)}
          style={{ zIndex: 90 }}
        >
          <div className="confirm" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-icon">
              <Trash size={18} />
            </div>
            <h3 className="confirm-t">Delete this session?</h3>
            <div className="confirm-d">
              This removes the analysis from VibeScope. The git commit stays untouched.
            </div>
            <div className="confirm-actions">
              <button className="btn" onClick={() => setPendingDeleteId(null)}>
                Cancel
              </button>
              <button
                className="btn"
                data-variant="danger"
                onClick={handleConfirmDelete}
                autoFocus
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {showOnboarding && <Onboarding onDone={() => setShowOnboarding(false)} />}
    </div>
  );
}
