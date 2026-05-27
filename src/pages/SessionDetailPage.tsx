import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, GitCommit } from "lucide-react";
import { SummaryCard } from "../components/dashboard/SummaryCard";
import { ChangedFilesCard } from "../components/dashboard/ChangedFilesCard";
import { RisksCard } from "../components/dashboard/RisksCard";
import { useAppStore } from "../store/useAppStore";
import { getSession } from "../lib/db";
import type { Session } from "../types/index";

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

export function SessionDetailPage() {
  const { selectedSessionId } = useAppStore();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!selectedSessionId) return;
    setSession(null);
    let misses = 0;
    const poll = setInterval(async () => {
      const s = await getSession(selectedSessionId);
      if (s) {
        misses = 0;
        setSession(s);
        if (s.status !== "analyzing") clearInterval(poll);
      } else {
        misses++;
        if (misses > 10) clearInterval(poll);
      }
    }, 800);
    return () => clearInterval(poll);
  }, [selectedSessionId]);

  if (!selectedSessionId) {
    return <div className="p-8 text-sm" style={{ color: "#71717a" }}>Select a session.</div>;
  }

  if (!session || session.status === "analyzing") {
    return (
      <div className="p-8 flex items-center gap-3" style={{ color: "#71717a" }}>
        <Loader2 size={20} className="animate-spin" />
        <span>Analyzing your session...</span>
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1
          className="text-xl font-bold truncate"
          style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
        >
          {session.title}
        </h1>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-xs" style={{ color: "#71717a" }}>
            {new Date(session.createdAt).toLocaleString("zh-TW")}
          </span>
          {session.commitHash && (
            <span
              className="flex items-center gap-1 text-xs"
              style={{ color: "#71717a", fontFamily: "JetBrains Mono, monospace" }}
            >
              <GitCommit size={10} />
              {session.commitHash.slice(0, 7)}
            </span>
          )}
        </div>
      </div>

      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="grid gap-4 lg:grid-cols-2"
      >
        <motion.div variants={item} className="lg:col-span-2">
          <SummaryCard summary={session.summary} />
        </motion.div>
        <motion.div variants={item}>
          <ChangedFilesCard files={session.changedFiles} />
        </motion.div>
        <motion.div variants={item}>
          <RisksCard risks={session.risks} />
        </motion.div>
      </motion.div>
    </div>
  );
}
