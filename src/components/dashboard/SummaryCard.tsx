import { Sparkles } from "lucide-react";
import { Card } from "../ui/Card";

type SummaryCardProps = {
  summary: string;
};

export function SummaryCard({ summary }: SummaryCardProps) {
  return (
    <Card style={{ boxShadow: "0 0 30px -10px rgba(0,229,204,0.15)" }}>
      <div className="flex items-center gap-2 mb-3">
        <Sparkles size={16} style={{ color: "#00e5cc" }} />
        <h2
          className="text-xs font-semibold uppercase tracking-widest"
          style={{ color: "#71717a" }}
        >
          Summary
        </h2>
      </div>
      <p className="leading-relaxed text-sm" style={{ color: "#e8e8e8" }}>
        {summary}
      </p>
    </Card>
  );
}
