import { Sparkles } from "lucide-react";
import { Card } from "../ui/Card";

type SummaryCardProps = {
  summary: string;
};

export function SummaryCard({ summary }: SummaryCardProps) {
  return (
    <Card glow>
      <div className="flex items-center gap-2 mb-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#00e5cc]/10 border border-[#00e5cc]/20">
          <Sparkles size={13} className="text-[#00e5cc]" />
        </div>
        <h2
          className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500"
          style={{ fontFamily: "Syne, sans-serif" }}
        >
          Session Summary
        </h2>
      </div>
      <p className="text-[15px] text-zinc-200 leading-relaxed">{summary}</p>
    </Card>
  );
}
