import type { Feature, Session } from "../../types/index";

type FeatureCardProps = {
  feature: Feature;
  sessions: Session[];
  onClick: () => void;
};

export function FeatureCard({ feature, sessions, onClick }: FeatureCardProps) {
  const lastSession = sessions[0];

  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded-xl p-4 transition-all hover:scale-[1.01]"
      style={{
        background: "rgba(255,255,255,0.03)",
        border: "1px solid rgba(255,255,255,0.07)",
      }}
    >
      <p
        className="text-sm font-semibold mb-2 truncate"
        style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
      >
        {feature.name}
      </p>
      <div className="flex items-center justify-between">
        <span className="text-xs" style={{ color: "#71717a" }}>
          {sessions.length} session{sessions.length !== 1 ? "s" : ""}
        </span>
        {lastSession && (
          <span className="text-xs" style={{ color: "#3f3f46" }}>
            {new Date(lastSession.createdAt).toLocaleDateString("zh-TW")}
          </span>
        )}
      </div>
    </button>
  );
}
