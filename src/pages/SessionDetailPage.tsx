import { motion } from "framer-motion";
import { Loader2, Calendar } from "lucide-react";
import { SummaryCard } from "../components/dashboard/SummaryCard";
import { ChangedFilesCard } from "../components/dashboard/ChangedFilesCard";
import { RisksCard } from "../components/dashboard/RisksCard";
import { NextStepsCard } from "../components/dashboard/NextStepsCard";
import { useSessionStore } from "../store/useSessionStore";

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.09, delayChildren: 0.05 },
  },
};

const item = {
  hidden: { opacity: 0, y: 14 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
  },
};

export function SessionDetailPage() {
  const { sessions, selectedSessionId, toggleNextStep } = useSessionStore();
  const session = sessions.find((s) => s.id === selectedSessionId);

  if (!session) {
    return (
      <div className="p-10 text-sm text-zinc-700">Session not found.</div>
    );
  }

  if (session.status === "analyzing" || !session.result) {
    return (
      <div className="min-h-full px-10 py-12">
        <div className="mb-8">
          <h1
            className="text-2xl font-bold text-zinc-100 mb-1 truncate"
            style={{ fontFamily: "Syne, sans-serif" }}
          >
            {session.title}
          </h1>
          <p className="text-xs text-zinc-700">Analyzing session...</p>
        </div>
        <div className="flex items-center gap-3 text-zinc-500 text-sm mt-16">
          <Loader2 size={18} className="animate-spin text-[#00e5cc]" />
          <span>Running analysis</span>
          <span className="animate-pulse text-zinc-700">—</span>
          <span className="text-zinc-600 text-xs">this takes about 1-2 seconds</span>
        </div>
      </div>
    );
  }

  const { result } = session;
  const dateStr = new Date(session.createdAt).toLocaleString("zh-TW", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="min-h-full px-10 py-12">
      {/* Header */}
      <div className="mb-8">
        <h1
          className="text-2xl font-bold text-zinc-100 mb-1.5 truncate"
          style={{ fontFamily: "Syne, sans-serif" }}
        >
          {session.title}
        </h1>
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-700">
          <Calendar size={10} />
          <span style={{ fontFamily: "JetBrains Mono, monospace" }}>{dateStr}</span>
          <span className="mx-1">·</span>
          <span>{result.changedFiles.length} files changed</span>
          <span className="mx-1">·</span>
          <span>{result.risks.length} risks</span>
        </div>
      </div>

      {/* Dashboard grid */}
      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="grid gap-4 lg:grid-cols-2"
      >
        <motion.div variants={item} className="lg:col-span-2">
          <SummaryCard summary={result.summary} />
        </motion.div>

        <motion.div variants={item}>
          <ChangedFilesCard files={result.changedFiles} />
        </motion.div>

        <motion.div variants={item}>
          <RisksCard risks={result.risks} />
        </motion.div>

        <motion.div variants={item} className="lg:col-span-2">
          <NextStepsCard
            steps={result.nextSteps}
            sessionId={session.id}
            onToggle={toggleNextStep}
          />
        </motion.div>
      </motion.div>
    </div>
  );
}
