import { Plus, Activity } from "lucide-react";
import { motion } from "framer-motion";
import { SessionCard } from "../session/SessionCard";
import { useSessionStore } from "../../store/useSessionStore";
import { cn } from "../../lib/cn";

export function Sidebar() {
  const {
    sessions,
    currentView,
    selectedSessionId,
    setCurrentView,
    setSelectedSessionId,
  } = useSessionStore();

  function handleNewSession() {
    setCurrentView("new-session");
    setSelectedSessionId(null);
  }

  function handleSelectSession(id: string) {
    setSelectedSessionId(id);
    setCurrentView("session-detail");
  }

  return (
    <aside className="w-[220px] shrink-0 flex flex-col h-screen border-r border-white/[0.06] bg-[#060607]">
      {/* Logo */}
      <div className="px-4 pt-5 pb-4 border-b border-white/[0.05]">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#00e5cc]/10 border border-[#00e5cc]/20">
            <Activity size={13} className="text-[#00e5cc]" />
          </div>
          <span
            className="text-[15px] font-bold text-zinc-100 tracking-tight"
            style={{ fontFamily: "Syne, sans-serif" }}
          >
            VibeScope
          </span>
        </div>

        <button
          onClick={handleNewSession}
          className={cn(
            "group w-full flex items-center justify-center gap-1.5",
            "rounded-lg border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider",
            "transition-all duration-200",
            currentView === "new-session"
              ? "bg-[#00e5cc]/10 border-[#00e5cc]/30 text-[#00e5cc]"
              : "border-white/[0.08] text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-300 hover:border-white/[0.14]"
          )}
          style={{ fontFamily: "Syne, sans-serif" }}
        >
          <Plus size={11} />
          New Session
        </button>
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {sessions.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="px-3 py-8 text-center"
          >
            <p className="text-[11px] text-zinc-700 leading-relaxed">
              No sessions yet.
              <br />
              Start by analyzing a coding session.
            </p>
          </motion.div>
        ) : (
          sessions.map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              isSelected={
                currentView === "session-detail" &&
                selectedSessionId === session.id
              }
              onClick={() => handleSelectSession(session.id)}
            />
          ))
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-white/[0.05]">
        <p className="text-[10px] text-zinc-800 font-mono">
          {sessions.length} session{sessions.length !== 1 ? "s" : ""} stored
        </p>
      </div>
    </aside>
  );
}
