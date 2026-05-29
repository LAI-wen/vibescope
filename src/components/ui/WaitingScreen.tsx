import { useEffect, useState } from "react";

type State = "waiting" | "analyzing";

type Props = {
  projectName: string;
  onSkip: () => void;
};

export function WaitingScreen({ projectName, onSkip }: Props) {
  const [state, setState] = useState<State>("waiting");

  useEffect(() => {
    const onDrain = () => setState("analyzing");
    window.addEventListener("vs-drain", onDrain);
    return () => window.removeEventListener("vs-drain", onDrain);
  }, []);

  return (
    <div className="waiting-screen">
      <div className="waiting-content">
        <div className="waiting-title">VibeScope is ready</div>
        <div className="waiting-sub">
          Make a commit in <strong>{projectName || "your project"}</strong>
          <br />and we'll analyze it for you.
        </div>

        {state === "waiting" && <div className="waiting-pulse" />}
        {state === "analyzing" && (
          <div className="waiting-analyzing">
            <div className="waiting-spinner" />
            <span>Analyzing your commit…</span>
          </div>
        )}

        {state === "waiting" && (
          <>
            <div className="waiting-hint">
              Not sure what to commit?<br />
              Even a one-line change works.
            </div>
            <button className="btn" data-variant="ghost" onClick={onSkip} style={{ marginTop: 8 }}>
              Skip
            </button>
          </>
        )}
      </div>
    </div>
  );
}
