import { useEffect, useState } from "react";
import { QUEUE_SERVER } from "../../lib/config";
import Icons from "./Icons";

type Props = {
  projectName: string;
  repoPath: string;
  onDone: () => void;
};

type StepState = "pending" | "running" | "done" | "error";

export function SetupScreen({ projectName, repoPath, onDone }: Props) {
  const [hookState, setHookState] = useState<StepState>("running");
  const [hookError, setHookError] = useState("");
  const [existingHook, setExistingHook] = useState(false);

  useEffect(() => {
    installHook();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function installHook(force = false) {
    setHookState("running");
    setHookError("");
    setExistingHook(false);
    try {
      const res = await fetch(`${QUEUE_SERVER}/api/install-hook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath, force }),
      });
      const json = await res.json();
      if (json.ok) {
        setHookState("done");
        setTimeout(onDone, 900);
      } else if (json.existingHook) {
        setHookState("pending");
        setExistingHook(true);
      } else {
        setHookState("error");
        setHookError(json.error ?? "Unknown error");
      }
    } catch {
      setHookState("error");
      setHookError("Could not reach queue server — is VibeScope running?");
    }
  }

  function StepIcon({ state }: { state: StepState }) {
    if (state === "done") return <Icons.Check size={11} sw={3} />;
    if (state === "running") return <span className="setup-spinner" />;
    if (state === "error") return <span style={{ color: "var(--red)", fontWeight: 700 }}>✕</span>;
    return <span style={{ color: "var(--text-faint)" }}>○</span>;
  }

  const readyState: StepState = hookState === "done" ? "running" : "pending";

  return (
    <div className="onb-scrim">
      <div className="onb-card" style={{ maxWidth: 380 }}>
        <div className="onb-brand">
          <div className="onb-brand-mark"><Icons.Logo size={16} /></div>
          <div className="onb-brand-name">VibeScope</div>
        </div>

        <h1 className="onb-h" style={{ fontSize: 17 }}>Setting up {projectName}</h1>

        <div className="onb-steps" style={{ marginTop: 20 }}>
          <div className="onb-step" data-state={hookState === "done" ? "done" : hookState === "running" ? "active" : "pending"}>
            <div className="onb-step-num"><StepIcon state={hookState} /></div>
            <div className="onb-step-body">
              <div className="onb-step-t">
                {hookState === "running" ? "Installing hook…" : hookState === "done" ? "Hook installed" : "Install hook"}
              </div>
              {hookState === "error" && (
                <div className="onb-step-d" style={{ color: "var(--red)" }}>{hookError}</div>
              )}
            </div>
          </div>

          <div className="onb-step" data-state={readyState === "running" ? "active" : "pending"}>
            <div className="onb-step-num"><StepIcon state={readyState} /></div>
            <div className="onb-step-body">
              <div className="onb-step-t">Ready</div>
            </div>
          </div>
        </div>

        {existingHook && (
          <div style={{ marginTop: 16, padding: "10px 12px", borderRadius: 7, background: "var(--surface-2)", fontSize: 12 }}>
            <div style={{ marginBottom: 8 }}>
              Another hook exists at <code style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}>.git/hooks/post-commit</code>. We'll append our script to it.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn" onClick={onDone}>Skip for now</button>
              <button className="btn" data-variant="primary" onClick={() => installHook(true)}>
                Append &amp; continue
              </button>
            </div>
          </div>
        )}

        {hookState === "error" && (
          <div className="onb-foot">
            <button className="btn" data-variant="ghost" onClick={onDone}>Skip for now</button>
            <button className="btn" data-variant="primary" onClick={() => installHook()}>Retry</button>
          </div>
        )}
      </div>
    </div>
  );
}
