import { useEffect } from "react";
import { AppShell } from "./components/layout/AppShell";
import { useAppStore } from "./store/useAppStore";
import { drainQueue } from "./lib/queueReader";
import { QUEUE_SERVER } from "./lib/config";

export default function App() {
  const { activeProjectId, theme, density, accent } = useAppStore();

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

  // Drain queue: immediate on SSE "drain" event, fallback poll every 30s
  useEffect(() => {
    drainQueue(activeProjectId);

    let es: EventSource | null = null;
    let cancelled = false;

    function connect() {
      if (cancelled) return; // prevent stale reconnect after project switch
      es = new EventSource(`${QUEUE_SERVER}/notify`);
      es.addEventListener("drain", () => drainQueue(activeProjectId));
      es.onerror = () => {
        es?.close();
        setTimeout(connect, 5_000);
      };
    }
    connect();

    const interval = setInterval(() => drainQueue(activeProjectId), 30_000);
    return () => {
      cancelled = true;
      es?.close();
      clearInterval(interval);
    };
  }, [activeProjectId]);

  return <AppShell />;
}
