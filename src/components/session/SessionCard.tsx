import { Clock, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { cn } from "../../lib/cn";
import type { Session } from "../../types/index";

type SessionCardProps = {
  session: Session;
  isSelected: boolean;
  onClick: () => void;
};

const statusIcon: Record<Session["status"], React.ReactNode> = {
  analyzing: <Loader2 size={12} className="animate-spin" style={{ color: "#71717a" }} />,
  done: <CheckCircle size={12} style={{ color: "#10b981" }} />,
  error: <AlertCircle size={12} style={{ color: "#ef4444" }} />,
};

export function SessionCard({ session, isSelected, onClick }: SessionCardProps) {
  const timeStr = new Date(session.createdAt).toLocaleTimeString("zh-TW", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <button
      onClick={onClick}
      className={cn("w-full text-left rounded-xl px-3 py-2.5 transition-all border border-transparent")}
      style={
        isSelected
          ? { background: "rgba(255,255,255,0.06)", borderColor: "rgba(255,255,255,0.1)" }
          : {}
      }
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <span className="text-sm font-medium truncate" style={{ color: "#e8e8e8" }}>
          {session.title}
        </span>
        {statusIcon[session.status]}
      </div>
      <div className="flex items-center gap-1.5 text-xs" style={{ color: "#3f3f46" }}>
        <Clock size={10} />
        {timeStr}
        {session.changedFiles.length > 0 && (
          <>
            <span>·</span>
            <span>{session.changedFiles.length} files</span>
          </>
        )}
      </div>
    </button>
  );
}
