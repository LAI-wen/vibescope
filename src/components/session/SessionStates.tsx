import Icons from "../ui/Icons";
import type { Session } from "../../types/index";

export function FirstRunMain({ projectName }: { projectName: string }) {
  return (
    <div className="page" style={{ display: "grid", placeItems: "center" }}>
      <div className="firstrun-main">
        <div className="firstrun-orb">
          <Icons.Sparkle size={26} stroke="var(--accent)"/>
        </div>
        <h1 className="firstrun-h">Waiting for your first commit.</h1>
        <p className="firstrun-d">
          Hook installed. Repo connected. As soon as you commit something in{" "}
          <strong style={{ color: "var(--text)", fontWeight: 500 }}>{projectName}</strong>,
          this view fills up with the summary, file diff, and risk heatmap.
        </p>
        <div className="firstrun-checklist">
          <div className="firstrun-step">
            <Icons.Check size={11} stroke="var(--green)" sw={2.6}/>
            <span>Repo connected</span>
            <span style={{ marginLeft: "auto", fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-faint)" }}>
              {projectName}
            </span>
          </div>
          <div className="firstrun-step firstrun-step-waiting">
            <span className="sb-firstrun-pulse" style={{ display: "inline-block" }}></span>
            <span>Waiting for first commit…</span>
          </div>
        </div>
        <div className="firstrun-tip">
          <Icons.Lightbulb size={12} stroke="var(--text-mute)"/>
          <span>Tip: VibeScope only triggers on accepted changes. Just chatting with Claude won't show up here.</span>
        </div>
      </div>
    </div>
  );
}

export function PendingState({
  session,
  filling,
  onFill,
}: {
  session: Session;
  filling: boolean;
  onFill: () => void | Promise<void>;
}) {
  return (
    <div className="page" style={{ display: "grid", placeItems: "center" }}>
      <div className="firstrun-main">
        <div className="firstrun-orb">
          <Icons.Sparkle size={26} stroke="var(--amber)"/>
        </div>
        <h1 className="firstrun-h">Analysis pending.</h1>
        <p className="firstrun-d">
          Claude was out of quota when this commit landed. The session is saved,
          and you can fill it in once quota resets.
        </p>
        <div className="firstrun-checklist">
          <div className="firstrun-step">
            <Icons.Check size={11} stroke="var(--green)" sw={2.6}/>
            <span>Commit captured</span>
            <span style={{ marginLeft: "auto", fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-faint)" }}>
              {session.commitHash?.slice(0, 7) ?? "—"}
            </span>
          </div>
          <div className="firstrun-step firstrun-step-waiting">
            <span className="sb-firstrun-pulse" style={{ display: "inline-block" }}></span>
            <span>{session.analysisNote ?? "Waiting for Claude quota to return…"}</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 18 }}>
          <button className="btn" data-variant="primary" onClick={onFill} disabled={filling || !session.projectDir}>
            {filling ? "Filling…" : "Fill now"}
          </button>
        </div>
        {!session.projectDir && (
          <div style={{ marginTop: 8, color: "var(--text-mute)", fontSize: 11 }}>
            This session is missing repo path metadata, so it cannot be filled automatically.
          </div>
        )}
      </div>
    </div>
  );
}

export function AnalyzingState() {
  return (
    <div className="page">
      <div className="sd-grid">
        <div className="card span-2">
          <div className="card-h">
            <span
              className="title"
              style={{ display: "flex", alignItems: "center", gap: 8 }}
            >
              <span className="sb-spin" style={{ width: 10, height: 10 }}></span>
              <span>Analyzing this session…</span>
            </span>
          </div>
          <div className="card-body">
            <div style={{ padding: 20, color: "var(--text-mute)", fontSize: 13 }}>
              Claude is summarizing this commit. This usually takes 10–30 seconds.
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-h">
            <Icons.Code size={13} />
            <span className="title">Changed files</span>
          </div>
          <div className="card-body" style={{ padding: 10 }}>
            {[78, 60, 88, 50, 72].map((w, i) => (
              <div key={i} className="cf-row" style={{ padding: "8px 6px" }}>
                <span className="sk-block" style={{ width: 14, height: 14 }}></span>
                <span className="sk-block" style={{ height: 12, width: `${w}%`, marginLeft: 4 }}></span>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-h">
            <Icons.AlertTri size={13} />
            <span className="title">Risk radar</span>
          </div>
          <div className="card-body">
            {[40, 80, 30, 65, 50].map((w, i) => (
              <div
                key={i}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 56px",
                  gap: 10,
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <span className="sk-block" style={{ height: 22, borderRadius: 4, width: "100%" }}></span>
                <span className="sk-block" style={{ height: 10, width: 40 }}></span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ErrorState() {
  return (
    <div className="card">
      <div className="card-body" style={{ padding: "36px 32px" }}>
        <div className="sd-error">
          <div className="sd-error-icon">
            <Icons.AlertTri size={20} />
          </div>
          <div className="sd-error-title">Analysis failed</div>
          <div className="sd-error-msg">
            Something went wrong while analysing this session.
          </div>
        </div>
      </div>
    </div>
  );
}

export function NoAnalysisState() {
  return (
    <div className="card">
      <div className="card-body" style={{ padding: "60px 40px", textAlign: "center" }}>
        <div className="sd-empty-icon">
          <Icons.Brain size={20} />
        </div>
        <div style={{ fontSize: 15, fontWeight: 500, color: "var(--text)", marginBottom: 6 }}>
          No analysis yet
        </div>
        <div
          style={{
            fontSize: 13,
            color: "var(--text-mute)",
            maxWidth: 380,
            margin: "0 auto",
            lineHeight: 1.55,
          }}
        >
          This session predates the current hook version.
        </div>
      </div>
    </div>
  );
}
