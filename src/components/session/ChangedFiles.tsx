import { useState } from "react";
import Icons from "../ui/Icons";
import { QUEUE_SERVER } from "../../lib/config";
import type { ChangedFile } from "../../types/index";

export function ChangedFiles({
  files,
  commitHash,
  projectDir,
}: {
  files: ChangedFile[];
  commitHash?: string;
  projectDir?: string;
}) {
  const [expandedFile, setExpandedFile] = useState<string | null>(null);
  const [diffCache, setDiffCache] = useState<Record<string, string | "loading" | "error">>({});

  async function toggleFile(filePath: string) {
    if (expandedFile === filePath) {
      setExpandedFile(null);
      return;
    }
    setExpandedFile(filePath);
    if (diffCache[filePath] !== undefined || !commitHash || !projectDir) return;
    setDiffCache((prev) => ({ ...prev, [filePath]: "loading" }));
    try {
      const params = new URLSearchParams({ projectDir, commitHash, file: filePath });
      const res = await fetch(`${QUEUE_SERVER}/api/diff?${params}`);
      const json = await res.json() as { diff?: string; error?: string };
      if (!res.ok || json.error) throw new Error(json.error ?? "diff failed");
      setDiffCache((prev) => ({ ...prev, [filePath]: json.diff ?? "" }));
    } catch {
      setDiffCache((prev) => ({ ...prev, [filePath]: "error" }));
    }
  }

  const KindIcon = ({ kind }: { kind: string }) => {
    if (kind === "created") return <Icons.FilePlus size={13} />;
    if (kind === "deleted") return <Icons.FileMinus size={13} />;
    return <Icons.FileEdit size={13} />;
  };

  const kindAbbr = (t: string) =>
    t === "created" ? "A" : t === "deleted" ? "D" : "M";

  const canExpand = !!(commitHash && projectDir);

  return (
    <div className="cf-list">
      {files.map((f, i) => {
        const parts = f.path.split("/");
        const fileName = parts.pop() ?? f.path;
        const dir = parts.length > 0 ? parts.join("/") + "/" : "";
        const isExpanded = expandedFile === f.path;
        const diffState = diffCache[f.path];
        return (
          <div key={f.path}>
            <div
              className="cf-row"
              data-expandable={String(canExpand)}
              data-expanded={String(isExpanded)}
              title={canExpand ? "Click to view diff" : f.path}
              onClick={() => canExpand && toggleFile(f.path)}
            >
              <span className="cf-icon" data-kind={kindAbbr(f.changeType)}>
                <KindIcon kind={f.changeType} />
              </span>
              <span className="cf-path">
                <span className="dir">{dir}</span>
                {fileName}
              </span>
              <span className="cf-stats" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    fontSize: 10,
                    color: `var(--${
                      f.riskLevel === "high"
                        ? "red"
                        : f.riskLevel === "medium"
                        ? "amber"
                        : "text-mute"
                    })`,
                    textTransform: "uppercase",
                    fontWeight: 500,
                  }}
                >
                  {f.riskLevel}
                </span>
                {canExpand && (
                  <Icons.Chevron
                    size={10}
                    stroke="var(--text-faint)"
                    style={{ transition: "transform 150ms", transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)" }}
                  />
                )}
              </span>
            </div>
            {isExpanded && <DiffViewer diffState={diffState} />}
          </div>
        );
      })}
      {files.length === 0 && (
        <div style={{ padding: "12px 6px", color: "var(--text-mute)", fontSize: 12 }}>
          No files changed.
        </div>
      )}
    </div>
  );
}

function DiffViewer({ diffState }: { diffState: string | "loading" | "error" | undefined }) {
  if (!diffState || diffState === "loading") {
    return (
      <div className="diff-block diff-loading">
        <span className="sb-spin" style={{ width: 10, height: 10 }}></span>
        <span>Loading diff…</span>
      </div>
    );
  }
  if (diffState === "error") {
    return (
      <div className="diff-block diff-error">Could not load diff — is the queue server running?</div>
    );
  }

  const startIdx = diffState.indexOf("\ndiff --git");
  const raw = startIdx !== -1 ? diffState.slice(startIdx + 1) : diffState;
  const lines = raw.split("\n");

  return (
    <div className="diff-block">
      {lines.map((line, i) => {
        let kind = " ";
        if (line.startsWith("+") && !line.startsWith("+++")) kind = "+";
        else if (line.startsWith("-") && !line.startsWith("---")) kind = "-";
        else if (line.startsWith("@@")) kind = "@@";
        else if (line.startsWith("diff ") || line.startsWith("index ") || line.startsWith("--- ") || line.startsWith("+++ ")) kind = "meta";
        return (
          <span key={i} className="diff-line" data-k={kind}>
            {line || " "}
          </span>
        );
      })}
    </div>
  );
}
