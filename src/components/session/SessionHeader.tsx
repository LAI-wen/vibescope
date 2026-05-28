import { useState, useEffect, useRef } from "react";
import Icons from "../ui/Icons";
import { timeAgo } from "../../lib/timeAgo";
import type { Session, Feature } from "../../types/index";

export function SessionHeader({
  session,
  prev,
  next,
  allSessions,
  features,
  onSelectSession,
  onFeatureChange,
}: {
  session: Session;
  prev: Session | null;
  next: Session | null;
  allSessions: Session[];
  features: Feature[];
  onSelectSession: (id: string) => void;
  onFeatureChange: (featureId: string | null) => void;
}) {
  const idx = allSessions.findIndex((s) => s.id === session.id);

  return (
    <div className="sd-header">
      <div className="sd-h-nav">
        <button
          className="sd-h-navbtn"
          disabled={!prev}
          onClick={() => prev && onSelectSession(prev.id)}
          title={prev ? `Previous · ${prev.title}` : "No newer session"}
        >
          <Icons.Chevron size={12} style={{ transform: "rotate(90deg)" }} />
          <span>Newer</span>
        </button>
        <button
          className="sd-h-navbtn"
          disabled={!next}
          onClick={() => next && onSelectSession(next.id)}
          title={next ? `Next · ${next.title}` : "No older session"}
        >
          <span>Older</span>
          <Icons.Chevron size={12} style={{ transform: "rotate(-90deg)" }} />
        </button>
        {allSessions.length > 0 && (
          <span className="sd-h-counter">
            {idx + 1} of {allSessions.length}
          </span>
        )}
      </div>

      <h1 className="sd-h-title">{session.title}</h1>
      <div className="sd-h-meta">
        <span className="hash">{session.commitHash?.slice(0, 7) ?? "—"}</span>
        <span className="dot"></span>
        <span>{timeAgo(session.createdAt)}</span>
        <span style={{ flex: 1 }}></span>
        <FeaturePicker
          session={session}
          features={features}
          onChange={onFeatureChange}
        />
      </div>
    </div>
  );
}

function FeaturePicker({
  session,
  features,
  onChange,
}: {
  session: Session;
  features: Feature[];
  onChange: (featureId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const currentFeature = features.find((f) => f.id === session.featureId) ?? null;

  useEffect(() => {
    setOpen(false);
  }, [session.id]);

  useEffect(() => {
    if (!open) return;
    const onClickOut = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", onClickOut);
    return () => document.removeEventListener("mousedown", onClickOut);
  }, [open]);

  const unsorted = !currentFeature;

  return (
    <div className="fpicker" ref={ref}>
      <button
        className={"pill " + (unsorted ? "pill-unsorted" : "")}
        onClick={() => setOpen((v) => !v)}
        title="Click to change feature"
      >
        {unsorted ? (
          <>
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: "var(--text-mute)",
              }}
            ></span>
            <span>Unsorted</span>
          </>
        ) : (
          <span>{currentFeature.name}</span>
        )}
        <Icons.Chevron size={10} stroke="currentColor" />
      </button>

      {open && (
        <div className="fpicker-menu" role="menu">
          <div className="fpicker-section">Features</div>
          {features.length === 0 && (
            <div
              style={{
                padding: "6px 10px",
                fontSize: 12,
                color: "var(--text-mute)",
              }}
            >
              No features yet. Create one in Feature Board.
            </div>
          )}
          {features.map((f) => (
            <button
              key={f.id}
              className="fpicker-item"
              data-active={String(session.featureId === f.id)}
              onClick={() => {
                onChange(f.id);
                setOpen(false);
              }}
            >
              <span
                className="fpicker-dot"
                data-col={
                  f.status === "shipped"
                    ? "done"
                    : f.status === "in_progress"
                    ? "doing"
                    : "todo"
                }
              ></span>
              <span>{f.name}</span>
              {session.featureId === f.id && (
                <Icons.Check size={11} stroke="var(--accent)" sw={2.5} />
              )}
            </button>
          ))}
          <div className="fpicker-divider"></div>
          {!unsorted && (
            <button
              className="fpicker-item"
              style={{ color: "var(--text-mute)" }}
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              <span className="fpicker-dot" data-col="unsorted"></span>
              <span>Move to Unsorted</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
