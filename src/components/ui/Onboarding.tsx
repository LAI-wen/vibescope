import { useState } from "react";
import Icons from "./Icons";

type Props = { onDone: () => void };

export function Onboarding({ onDone }: Props) {
  const [step, setStep] = useState(0);
  // Step 0: intro, Step 1: done

  return (
    <div className="onb-scrim">
      <div className="onb-card">
        <div className="onb-brand">
          <div className="onb-brand-mark"><Icons.Logo size={16}/></div>
          <div className="onb-brand-name">VibeScope</div>
        </div>

        <h1 className="onb-h">Let's get you set up.</h1>
        <div className="onb-sub">
          VibeScope turns every Claude Code session into a tracked, summarised entry.
          Three quick steps — takes about two minutes.
        </div>

        <div className="onb-steps">
          {/* Step 1: Claude Code — always done */}
          <div className="onb-step" data-state="done">
            <div className="onb-step-num"><Icons.Check size={11} sw={3}/></div>
            <div className="onb-step-body">
              <div className="onb-step-t">Claude Code installed</div>
              <div className="onb-step-d">VibeScope uses claude --print to analyse each session.</div>
            </div>
            <div className="onb-step-action"></div>
          </div>

          {/* Step 2: Add project */}
          <div className="onb-step" data-state={step >= 1 ? "done" : "active"}>
            <div className="onb-step-num">{step >= 1 ? <Icons.Check size={11} sw={3}/> : "2"}</div>
            <div className="onb-step-body">
              <div className="onb-step-t">Add a project</div>
              <div className="onb-step-d">Click "Add project…" in the sidebar to connect your repo.</div>
            </div>
            <div className="onb-step-action">
              {step < 1 && (
                <button className="btn" data-variant="primary" onClick={() => setStep(1)}>
                  Got it
                </button>
              )}
            </div>
          </div>

          {/* Step 3: Install hook */}
          <div className="onb-step" data-state={step >= 2 ? "done" : step === 1 ? "active" : "pending"}>
            <div className="onb-step-num">{step >= 2 ? <Icons.Check size={11} sw={3}/> : "3"}</div>
            <div className="onb-step-body">
              <div className="onb-step-t">Install the post-commit hook</div>
              <div className="onb-step-d">Go to Settings → Hook Setup and copy the script into your repo's .git/hooks/post-commit.</div>
            </div>
            <div className="onb-step-action">
              {step === 1 && (
                <button className="btn" data-variant="primary" onClick={() => setStep(2)}>
                  Done
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="onb-foot">
          <span className="onb-foot-hint">
            {step >= 2 ? "All set — VibeScope is watching your repo." : `Step ${step + 2} of 3`}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn" data-variant="ghost" onClick={onDone}>
              {step >= 2 ? "Close" : "Skip"}
            </button>
            {step >= 2 && (
              <button className="btn" data-variant="primary" onClick={onDone}>
                Open VibeScope →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
