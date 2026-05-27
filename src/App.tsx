import { useEffect } from "react";
import { AppShell } from "./components/layout/AppShell";
import { useAppStore } from "./store/useAppStore";
import { drainQueue } from "./lib/queueReader";

export default function App() {
  const { activeProjectId } = useAppStore();

  useEffect(() => {
    drainQueue(activeProjectId);
    const interval = setInterval(() => drainQueue(activeProjectId), 30_000);
    return () => clearInterval(interval);
  }, [activeProjectId]);

  return <AppShell />;
}
