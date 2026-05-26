import { motion } from "framer-motion";
import { Loader2, CheckCircle2, AlertCircle, Clock4 } from "lucide-react";
import { cn } from "../../lib/cn";
import type { Session } from "../../types/session";

type SessionCardProps = {
  session: Session;
  isSelected: boolean;
  onClick: () => void;
};

const statusIcon: Record<Session["status"], React.ReactNode> = {
  analyzing: (
    <Loader2 size={11} className="animate-spin text-zinc-500 shrink-0" />
  ),
  done: <CheckCircle2 size={11} className="text-emerald-500 shrink-0" />,
  error: <AlertCircle size={11} className="text-red-500 shrink-0" />,
};

export function SessionCard({ session, isSelected, onClick }: SessionCardProps) {
  const date = new Date(session.createdAt);
  const timeStr = date.toLocaleTimeString("zh-TW", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <motion.button
      onClick={onClick}
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      whileHover={{ x: 2 }}
      transition={{ duration: 0.2 }}
      className={cn(
        "group w-full text-left rounded-xl px-3 py-2.5 transition-all duration-200",
        "border",
        isSelected
          ? "bg-white/[0.07] border-white/[0.12]"
          : "border-transparent hover:bg-white/[0.04] hover:border-white/[0.06]"
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <span
          className={cn(
            "text-[12px] font-medium truncate leading-snug transition-colors",
            isSelected ? "text-zinc-100" : "text-zinc-400 group-hover:text-zinc-300"
          )}
        >
          {session.title}
        </span>
        {statusIcon[session.status]}
      </div>
      <div className="flex items-center gap-1.5 text-[10px] text-zinc-700">
        <Clock4 size={9} />
        <span style={{ fontFamily: "JetBrains Mono, monospace" }}>{timeStr}</span>
        {session.result && (
          <>
            <span className="text-zinc-800">·</span>
            <span>{session.result.changedFiles.length} files</span>
            <span className="text-zinc-800">·</span>
            <span className={session.result.risks.some(r => r.severity === "high") ? "text-red-600" : "text-zinc-700"}>
              {session.result.risks.length} risks
            </span>
          </>
        )}
      </div>
    </motion.button>
  );
}
