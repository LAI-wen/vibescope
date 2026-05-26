import { Sidebar } from "./Sidebar";
import { useSessionStore } from "../../store/useSessionStore";
import { NewSessionPage } from "../../pages/NewSessionPage";
import { SessionDetailPage } from "../../pages/SessionDetailPage";

export function AppShell() {
  const { currentView } = useSessionStore();

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto bg-[#090909]">
        {/* Subtle radial glow in top-right */}
        <div
          className="pointer-events-none fixed top-0 right-0 h-[400px] w-[400px] opacity-[0.04]"
          style={{
            background:
              "radial-gradient(circle at 100% 0%, #00e5cc 0%, transparent 70%)",
          }}
        />
        {currentView === "new-session" && <NewSessionPage />}
        {currentView === "session-detail" && <SessionDetailPage />}
      </main>
    </div>
  );
}
