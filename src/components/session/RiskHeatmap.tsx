import Icons from "../ui/Icons";
import type { HeatmapData } from "../../lib/heatmap";
import type { RiskItem } from "../../types/index";

export function RiskHeatmap({
  heatmap,
  risks,
}: {
  heatmap: HeatmapData;
  risks: RiskItem[];
}) {
  return (
    <div className="heat">
      {heatmap.risk && (
        <div className="risk-note" data-level={heatmap.risk.level}>
          <div className="risk-note-h">
            <Icons.Sparkle size={11} />
            <span className="risk-note-headline">{heatmap.risk.headline}</span>
            <span className="risk-note-level" data-level={heatmap.risk.level}>
              {heatmap.risk.level} risk
            </span>
          </div>
          <ul className="risk-note-list">
            {heatmap.risk.notes.map((n, i) => (
              <li key={i} data-kind={n.kind}>
                <span className="risk-note-bullet">
                  {n.kind === "warn" ? (
                    <Icons.AlertTri size={10} sw={2} />
                  ) : n.kind === "ok" ? (
                    <Icons.Check size={10} sw={2.6} />
                  ) : (
                    <span
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: "50%",
                        background: "currentColor",
                      }}
                    ></span>
                  )}
                </span>
                <span>{n.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {risks.length > 0 && (
        <>
          <div
            style={{
              fontSize: 11,
              color: "var(--text-mute)",
              padding: "8px 0 4px",
              fontWeight: 500,
            }}
          >
            AI risk analysis
          </div>
          {risks.map((r, i) => (
            <div
              key={i}
              style={{
                padding: "6px 8px",
                marginBottom: 4,
                borderRadius: 5,
                background:
                  r.severity === "high"
                    ? "color-mix(in oklab, var(--red) 8%, transparent)"
                    : r.severity === "medium"
                    ? "color-mix(in oklab, var(--amber) 8%, transparent)"
                    : "var(--surface-2)",
                border: `1px solid ${
                  r.severity === "high"
                    ? "color-mix(in oklab, var(--red) 20%, transparent)"
                    : r.severity === "medium"
                    ? "color-mix(in oklab, var(--amber) 20%, transparent)"
                    : "var(--border)"
                }`,
                fontSize: 11.5,
              }}
            >
              <div style={{ fontWeight: 500, color: "var(--text)", marginBottom: 2 }}>
                {r.title}
              </div>
              <div style={{ color: "var(--text-mute)" }}>{r.reason}</div>
            </div>
          ))}
        </>
      )}

      <div className="heat-legend">
        <span>cool</span>
        <span className="heat-legend-bar"></span>
        <span>hot</span>
        <span style={{ marginLeft: "auto", color: "var(--text-faint)" }}>
          by risk level
        </span>
      </div>

      <div className="heat-tree">
        {heatmap.dirs.map((d) => (
          <div key={d.name} className="heat-dir">
            <div className="heat-dir-label">
              <Icons.Folder size={11} />
              <span>{d.name}</span>
              <span className="count">{d.files.length}</span>
            </div>
            {d.files.map((f) => (
              <div key={f.name} className="heat-row">
                <div
                  className="heat-cell"
                  style={{
                    color: f.weight > 0.55 ? "var(--accent-fg)" : "var(--text)",
                  }}
                  title={`${f.churn} — ${f.label}`}
                >
                  <span className="bg"></span>
                  <span
                    className="fill"
                    style={{
                      width: `${Math.max(6, f.weight * 100)}%`,
                      opacity: 0.25 + f.weight * 0.75,
                    }}
                  ></span>
                  <span className="name">{f.name}</span>
                </div>
                <span className="heat-meta">{f.churn}</span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="heat-summary">
        <div className="heat-summary-stat">
          <span className="v">{heatmap.stats.files}</span>
          <span className="l">Files</span>
        </div>
        <div className="heat-summary-stat">
          <span className="v" style={{ color: "var(--green)" }}>
            +{heatmap.stats.added}
          </span>
          <span className="l">Added</span>
        </div>
        <div className="heat-summary-stat">
          <span className="v" style={{ color: "var(--red)" }}>
            −{heatmap.stats.removed}
          </span>
          <span className="l">Removed</span>
        </div>
      </div>
    </div>
  );
}
