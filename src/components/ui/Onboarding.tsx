import Icons from "./Icons";

type Props = { onDone: () => void };

export function Onboarding({ onDone }: Props) {
  return (
    <div className="onb-scrim">
      <div className="onb-card">
        <div className="onb-brand">
          <div className="onb-brand-mark"><Icons.Logo size={16}/></div>
          <div className="onb-brand-name">VibeScope</div>
        </div>

        <h1 className="onb-h">Welcome to VibeScope</h1>
        <div className="onb-sub">
          VibeScope turns every Claude Code session into a tracked, summarised entry — automatically.
        </div>

        <div className="onb-steps">
          <div className="onb-step" data-state="done">
            <div className="onb-step-num"><Icons.Check size={11} sw={3}/></div>
            <div className="onb-step-body">
              <div className="onb-step-t">Claude Code installed</div>
              <div className="onb-step-d">VibeScope uses <code style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}>claude --print</code> to analyse each commit.</div>
            </div>
          </div>

          <div className="onb-step" data-state="active">
            <div className="onb-step-num">2</div>
            <div className="onb-step-body">
              <div className="onb-step-t">Add a project</div>
              <div className="onb-step-d">Click "Add project…" in the sidebar. Set a repo path and VibeScope installs the hook automatically.</div>
            </div>
          </div>
        </div>

        <div className="onb-foot">
          <span className="onb-foot-hint">Takes about 30 seconds.</span>
          <button className="btn" data-variant="primary" onClick={onDone}>
            Get started →
          </button>
        </div>
      </div>
    </div>
  );
}
