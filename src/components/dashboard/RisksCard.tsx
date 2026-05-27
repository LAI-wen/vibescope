import { ShieldAlert } from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import type { RiskItem } from "../../types/index";

const severityBorder: Record<string, string> = {
  high: "#ef4444",
  medium: "#f59e0b",
  low: "#10b981",
};

type RisksCardProps = {
  risks: RiskItem[];
};

export function RisksCard({ risks }: RisksCardProps) {
  if (risks.length === 0) {
    return (
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <ShieldAlert size={16} style={{ color: "#10b981" }} />
          <h2 className="text-xs font-semibold uppercase tracking-widest" style={{ color: "#71717a" }}>
            Risk Radar
          </h2>
        </div>
        <p className="text-sm" style={{ color: "#71717a" }}>No risks detected.</p>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <ShieldAlert size={16} style={{ color: "#ef4444" }} />
        <h2 className="text-xs font-semibold uppercase tracking-widest" style={{ color: "#71717a" }}>
          Risk Radar
        </h2>
        <span className="ml-auto text-xs" style={{ color: "#71717a" }}>
          {risks.length} risks
        </span>
      </div>
      <ul className="space-y-3">
        {risks.map((risk, i) => (
          <li
            key={i}
            className="rounded-lg p-3 space-y-1"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.06)",
              borderLeft: `3px solid ${severityBorder[risk.severity]}`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium" style={{ color: "#e8e8e8" }}>
                {risk.title}
              </span>
              <Badge level={risk.severity} />
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "#71717a" }}>
              {risk.reason}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
