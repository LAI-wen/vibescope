import { useEffect, useState } from "react";
import { QUEUE_SERVER } from "../../lib/config";
import Icons from "./Icons";

type Props = {
  projectName: string;
  repoPath: string;
  onDone: (standards?: { promptSummary: string; fullDoc: string; detectedStack: string[] }) => void;
};

type StepState = "pending" | "running" | "done" | "error";

type StandardsState = "idle" | "detecting" | "generating" | "review" | "done" | "skipped" | "error";

export function SetupScreen({ projectName, repoPath, onDone }: Props) {
  const [hookState, setHookState] = useState<StepState>("running");
  const [hookError, setHookError] = useState("");
  const [existingHook, setExistingHook] = useState(false);

  const [standardsState, setStandardsState] = useState<StandardsState>("idle");
  const [detectedStack, setDetectedStack] = useState<string[]>([]);
  const [promptSummary, setPromptSummary] = useState("");
  const [fullDoc, setFullDoc] = useState("");
  const [standardsError, setStandardsError] = useState("");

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
        detectAndGenerateStandards();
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

  async function detectAndGenerateStandards() {
    setStandardsState("detecting");
    try {
      const detectRes = await fetch(`${QUEUE_SERVER}/api/detect-stack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath }),
      });
      const detectJson = await detectRes.json() as { stack?: string[] };
      const stack = detectJson.stack ?? [];

      if (stack.length === 0) {
        setStandardsState("skipped");
        setTimeout(() => onDone(), 1200);
        return;
      }

      setDetectedStack(stack);
      setStandardsState("generating");

      const genRes = await fetch(`${QUEUE_SERVER}/api/generate-standards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath, stack }),
      });
      const genJson = await genRes.json() as {
        ok?: boolean;
        promptSummary?: string;
        fullDoc?: string;
        error?: string;
      };

      if (!genJson.ok || !genJson.promptSummary) {
        setStandardsError(genJson.error ?? "Generation failed");
        setStandardsState("error");
        return;
      }

      setPromptSummary(genJson.promptSummary);
      setFullDoc(genJson.fullDoc ?? "");
      setStandardsState("review");
    } catch {
      setStandardsError("Could not reach queue server");
      setStandardsState("error");
    }
  }

  async function confirmStandards() {
    try {
      await fetch(`${QUEUE_SERVER}/api/write-claude-md`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath, promptSummary, fullDoc }),
      });
    } catch { /* non-fatal */ }
    setStandardsState("done");
    onDone({ promptSummary, fullDoc, detectedStack });
  }

  function StepIcon({ state }: { state: StepState }) {
    if (state === "done") return <Icons.Check size={11} sw={3} />;
    if (state === "running") return <span className="setup-spinner" />;
    if (state === "error") return <span style={{ color: "var(--red)", fontWeight: 700 }}>✕</span>;
    return <span style={{ color: "var(--text-faint)" }}>○</span>;
  }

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

          {hookState === "done" && (
            <div className="onb-step" data-state={
              standardsState === "done" || standardsState === "skipped" ? "done" : "active"
            }>
              <div className="onb-step-num">
                {standardsState === "done" || standardsState === "skipped"
                  ? <Icons.Check size={11} sw={3} />
                  : standardsState === "error"
                  ? <span style={{ color: "var(--red)", fontWeight: 700 }}>✕</span>
                  : <span className="setup-spinner" />}
              </div>
              <div className="onb-step-body" style={{ width: "100%" }}>
                <div className="onb-step-t">
                  {standardsState === "detecting" && "Detecting tech stack…"}
                  {standardsState === "generating" && `Generating standards for ${detectedStack.join(", ")}…`}
                  {standardsState === "review" && "Standards ready — review & confirm"}
                  {standardsState === "done" && "Standards saved"}
                  {standardsState === "skipped" && "No tech stack detected — standards skipped"}
                  {standardsState === "error" && "Standards generation failed"}
                </div>

                {standardsState === "review" && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontSize: 11, color: "var(--text-mute)", marginBottom: 4 }}>
                      Detected: {detectedStack.join(", ")}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-mute)", marginBottom: 4 }}>
                      Prompt summary (injected into every commit analysis):
                    </div>
                    <textarea
                      value={promptSummary}
                      onChange={e => setPromptSummary(e.target.value)}
                      style={{
                        width: "100%", minHeight: 120, fontSize: 11,
                        fontFamily: "var(--font-mono)", resize: "vertical",
                        background: "var(--surface-2)", border: "1px solid var(--border)",
                        borderRadius: 6, padding: "8px", color: "var(--text)",
                        boxSizing: "border-box",
                      }}
                    />
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <button className="btn" data-variant="ghost"
                        onClick={() => { setStandardsState("skipped"); onDone(); }}>
                        Skip
                      </button>
                      <button className="btn" data-variant="primary" onClick={confirmStandards}>
                        Save &amp; continue
                      </button>
                    </div>
                  </div>
                )}

                {standardsState === "error" && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 11, color: "var(--red)", marginBottom: 8 }}>
                      {standardsError}
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="btn" data-variant="ghost"
                        onClick={() => onDone()}>Skip</button>
                      <button className="btn" data-variant="primary"
                        onClick={detectAndGenerateStandards}>Retry</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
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
