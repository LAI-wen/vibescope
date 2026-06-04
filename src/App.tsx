import { useEffect, useRef } from "react";
import { AppShell } from "./components/layout/AppShell";
import { useAppStore } from "./store/useAppStore";
import { drainQueue, setupProjectsCache } from "./lib/queueReader";
import { QUEUE_SERVER } from "./lib/config";
import { getAllProjects } from "./lib/db";

export default function App() {
  const { activeProjectId, theme, density, accent, sidebarCollapsed, setSidebarCollapsed, rightCollapsed, setRightCollapsed } = useAppStore();

  // Apply design tokens to document root
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-density", density);
    root.style.setProperty("--accent", accent);
    // Compute accent-fg: white for dark accents, black for light accents
    const r = parseInt(accent.slice(1, 3), 16);
    const g = parseInt(accent.slice(3, 5), 16);
    const b = parseInt(accent.slice(5, 7), 16);
    const luminance = r * 0.299 + g * 0.587 + b * 0.114;
    root.style.setProperty("--accent-fg", luminance > 160 ? "#08090a" : "#ffffff");
  }, [theme, density, accent]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.metaKey && !e.ctrlKey) return;
      if (e.key === "\\") { e.preventDefault(); setSidebarCollapsed(!sidebarCollapsed); }
      if (e.key === ".") { e.preventDefault(); setRightCollapsed(!rightCollapsed); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sidebarCollapsed, setSidebarCollapsed, rightCollapsed, setRightCollapsed]);

  useEffect(() => setupProjectsCache(), []);

  // Sync server port from Electron IPC to localStorage (no-op in web/browser mode)
  useEffect(() => {
    window.electronAPI?.getPort().then((port) => {
      const current = localStorage.getItem("vs-queue-port");
      if (String(port) !== current) {
        localStorage.setItem("vs-queue-port", String(port));
      }
    });
  }, []);

  // Navigate to session when user clicks a macOS notification
  useEffect(() => {
    const cleanup = window.electronAPI?.onNavigate((sessionId) => {
      useAppStore.getState().navigateTo("session-detail", { sessionId });
    });
    return () => cleanup?.();
  }, []);

  // Hook health check: once per session, warn if active project's hook is missing
  const checkedRef = useRef(false);
  useEffect(() => {
    if (!activeProjectId || checkedRef.current) return;
    checkedRef.current = true;
    getAllProjects().then((projects) => {
      const project = projects.find((p) => p.id === activeProjectId);
      if (!project?.repoPath) return;
      fetch(`${QUEUE_SERVER}/api/hook-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath: project.repoPath }),
      })
        .then((r) => r.json())
        .then((json) => {
          if (!json.installed) {
            useAppStore.getState().setToast({
              title: "Hook not installed",
              body: `No post-commit hook in ${project.name} — go to Settings → Hook Setup to install it.`,
              sessionId: null,
            });
          }
        })
        .catch(() => {/* server not running — skip */});
    });
  }, [activeProjectId]);

  // Drain queue: immediate on SSE "drain" event, fallback poll every 30s
  useEffect(() => {
    drainQueue(activeProjectId).catch(() => {});

    let es: EventSource | null = null;
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (cancelled) return; // prevent stale reconnect after project switch
      es = new EventSource(`${QUEUE_SERVER}/notify`);
      es.onopen = () => {
        window.dispatchEvent(new CustomEvent("vs-drain"));
        drainQueue(activeProjectId).catch(() => {});
      };
      es.addEventListener("drain", () => {
        window.dispatchEvent(new CustomEvent("vs-drain"));
        drainQueue(activeProjectId).catch(() => {});
      });
      es.addEventListener("standards-ready", (e: MessageEvent) => {
        const data = JSON.parse(e.data) as { detectedStack: string[] };
        const stack = data.detectedStack.join(", ");
        useAppStore.getState().setToast({
          title: "Project standards generated",
          body: `Detected ${stack} — open Settings > Standards to review.`,
          sessionId: null,
        });
      });
      es.onerror = () => {
        es?.close();
        reconnectTimer = setTimeout(connect, 5_000);
      };
    }
    connect();

    const interval = setInterval(() => drainQueue(activeProjectId).catch(() => {}), 30_000);
    return () => {
      cancelled = true;
      es?.close();
      clearInterval(interval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [activeProjectId]);

  return <AppShell />;
}
