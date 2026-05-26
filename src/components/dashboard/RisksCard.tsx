import { ShieldAlert, ShieldCheck } from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import type { RiskItem } from "../../types/session";

type RisksCardProps = {
  risks: RiskItem[];
};

const severityBorder = {
  low: "border-l-emerald-500/40",
  medium: "border-l-amber-500/40",
  high: "border-l-red-500/40",
};

export function RisksCard({ risks }: RisksCardProps) {
  if (risks.length === 0) {
    return (
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 border border-emerald-500/20">
            <ShieldCheck size={13} className="text-emerald-400" />
          </div>
          <h2
            className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500"
            style={{ fontFamily: "Syne, sans-serif" }}
          >
            Risk Radar
          </h2>
        </div>
        <p className="text-sm text-zinc-600 italic">No risks detected.</p>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-center gap-2 mb-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-500/10 border border-red-500/20">
          <ShieldAlert size={13} className="text-red-400" />
        </div>
        <h2
          className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500"
          style={{ fontFamily: "Syne, sans-serif" }}
        >
          Risk Radar
        </h2>
        <span className="ml-auto text-[10px] font-mono text-zinc-600">
          {risks.length} risks
        </span>
      </div>

      <ul className="space-y-2.5">
        {risks.map((risk, i) => (
          <li
            key={i}
            className={`rounded-xl border border-white/[0.06] border-l-2 ${severityBorder[risk.severity]} bg-white/[0.03] p-3 space-y-1.5`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[13px] font-semibold text-zinc-200 leading-snug">
                {risk.title}
              </span>
              <Badge level={risk.severity} dot />
            </div>
            <p className="text-[12px] text-zinc-500 leading-relaxed">
              {risk.reason}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
