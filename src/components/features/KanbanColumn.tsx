import type { Feature, Session, FeatureStatus } from "../../types/index";
import { FeatureCard } from "./FeatureCard";

const columnLabel: Record<FeatureStatus, string> = {
  todo: "Todo",
  in_progress: "In Progress",
  shipped: "Shipped",
};

type KanbanColumnProps = {
  status: FeatureStatus;
  features: Feature[];
  sessionsByFeature: Record<string, Session[]>;
  onFeatureClick: (feature: Feature) => void;
  onDrop: (featureId: string, status: FeatureStatus) => void;
};

export function KanbanColumn({
  status,
  features,
  sessionsByFeature,
  onFeatureClick,
  onDrop,
}: KanbanColumnProps) {
  return (
    <div
      className="flex-1 rounded-2xl p-4 min-h-[400px]"
      style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const id = e.dataTransfer.getData("featureId");
        if (id) onDrop(id, status);
      }}
    >
      <div className="flex items-center gap-2 mb-4">
        <h3
          className="text-xs font-semibold uppercase tracking-widest"
          style={{ color: "#71717a" }}
        >
          {columnLabel[status]}
        </h3>
        <span
          className="text-xs rounded-full px-2 py-0.5"
          style={{ background: "rgba(255,255,255,0.05)", color: "#71717a" }}
        >
          {features.length}
        </span>
      </div>
      <div className="space-y-2">
        {features.map((feature) => (
          <div
            key={feature.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("featureId", feature.id)}
          >
            <FeatureCard
              feature={feature}
              sessions={sessionsByFeature[feature.id] ?? []}
              onClick={() => onFeatureClick(feature)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
