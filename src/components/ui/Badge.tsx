import { cn } from "../../lib/cn";
import type { RiskLevel } from "../../types/session";

type BadgeProps = {
  level: RiskLevel;
  label?: string;
  dot?: boolean;
};

const levelConfig: Record<
  RiskLevel,
  { bg: string; text: string; border: string; dot: string; defaultLabel: string }
> = {
  low: {
    bg: "bg-emerald-500/10",
    text: "text-emerald-400",
    border: "border-emerald-500/25",
    dot: "bg-emerald-400",
    defaultLabel: "Low",
  },
  medium: {
    bg: "bg-amber-500/10",
    text: "text-amber-400",
    border: "border-amber-500/25",
    dot: "bg-amber-400",
    defaultLabel: "Med",
  },
  high: {
    bg: "bg-red-500/10",
    text: "text-red-400",
    border: "border-red-500/25",
    dot: "bg-red-400",
    defaultLabel: "High",
  },
};

export function Badge({ level, label, dot: showDot = false }: BadgeProps) {
  const c = levelConfig[level];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
        c.bg,
        c.text,
        c.border
      )}
    >
      {showDot && (
        <span className={cn("h-1.5 w-1.5 rounded-full", c.dot)} />
      )}
      {label ?? c.defaultLabel}
    </span>
  );
}
