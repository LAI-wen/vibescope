import { useState, useEffect } from "react";
import { Copy, Check } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { getAllProjects, putProject } from "../lib/db";
import type { Project } from "../types/index";

const POST_COMMIT_HOOK = `#!/bin/bash
set -e
PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_MSG=$(git log -1 --pretty=%B)
DIFF=$(git diff HEAD~1 2>/dev/null || git show HEAD --stat)
FEATURE_LIST=$(cat ~/.vibescope/projects/current-features.json 2>/dev/null || echo "[]")

ANALYSIS=$(printf 'feature list: %s\\ncommit message: %s\\ndiff:\\n%s\\n\\nOutput ONLY valid JSON:\\n{"featureId":null,"summary":"string","changedFiles":[{"path":"string","changeType":"created|modified|deleted","riskLevel":"low|medium|high"}],"risks":[{"title":"string","severity":"low|medium|high","reason":"string"}],"nextSteps":[{"text":"string"}]}' \\
  "$FEATURE_LIST" "$COMMIT_MSG" "$DIFF" | claude --print 2>/dev/null)

[ -z "$ANALYSIS" ] && exit 0
mkdir -p ~/.vibescope/queue
ESCAPED_MSG=$(echo "$COMMIT_MSG" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()))")
cat > ~/.vibescope/queue/\${COMMIT_HASH}.json << EOF
{"commitHash":"$COMMIT_HASH","commitMessage":$ESCAPED_MSG,"projectDir":"$PROJECT_DIR","analysis":$ANALYSIS,"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
EOF`;

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // silently fail
    }
  }
  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs"
      style={{ background: "rgba(255,255,255,0.05)", color: copied ? "#00e5cc" : "#71717a" }}
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

type Tab = "project" | "hooks";

export function SettingsPage() {
  const { activeProjectId } = useAppStore();
  const [tab, setTab] = useState<Tab>("project");
  const [project, setProject] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!activeProjectId) {
      setProject(null);
      setName("");
      setRepoUrl("");
      return;
    }
    let cancelled = false;
    getAllProjects().then((ps) => {
      if (cancelled) return;
      const p = ps.find((p) => p.id === activeProjectId) ?? null;
      setProject(p);
      setName(p?.name ?? "");
      setRepoUrl(p?.repoUrl ?? "");
    });
    return () => { cancelled = true; };
  }, [activeProjectId]);

  async function handleSave() {
    if (!project) return;
    const updated: Project = { ...project, name, repoUrl: repoUrl || undefined };
    try {
      await putProject(updated);
      setProject(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      // silently fail
    }
  }

  return (
    <div className="p-8 max-w-2xl">
      <h1
        className="text-xl font-bold mb-6"
        style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
      >
        Settings
      </h1>

      <div
        className="flex gap-1 mb-6 rounded-xl p-1"
        style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
      >
        {(["project", "hooks"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className="flex-1 rounded-lg py-2 text-sm font-medium capitalize"
            style={
              tab === t
                ? { background: "rgba(255,255,255,0.08)", color: "#e8e8e8" }
                : { color: "#71717a" }
            }
          >
            {t === "hooks" ? "Hook Setup" : "Project"}
          </button>
        ))}
      </div>

      {tab === "project" && (
        <div className="space-y-4">
          {!project ? (
            <p className="text-sm" style={{ color: "#71717a" }}>Select a project from the sidebar.</p>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "#71717a" }}>
                  Project Name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                  style={{
                    background: "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    color: "#e8e8e8",
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "#71717a" }}>
                  GitHub Repository URL (optional)
                </label>
                <input
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/user/repo"
                  className="w-full rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                  style={{
                    background: "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    color: "#e8e8e8",
                  }}
                />
              </div>
              <button
                onClick={handleSave}
                className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium"
                style={
                  saved
                    ? { background: "rgba(16,185,129,0.15)", color: "#10b981", border: "1px solid rgba(16,185,129,0.3)" }
                    : { background: "#00e5cc", color: "#000" }
                }
              >
                {saved && <Check size={14} />}
                {saved ? "Saved!" : "Save Changes"}
              </button>
            </>
          )}
        </div>
      )}

      {tab === "hooks" && (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-semibold mb-1" style={{ color: "#e8e8e8" }}>
              git post-commit Hook
            </h3>
            <p className="text-xs mb-3" style={{ color: "#71717a" }}>
              Auto-captures every commit and sends it to VibeScope for analysis.
            </p>
            <div
              className="rounded-xl overflow-hidden"
              style={{ border: "1px solid rgba(255,255,255,0.07)" }}
            >
              <div
                className="flex items-center justify-between px-4 py-2"
                style={{ background: "rgba(255,255,255,0.03)", borderBottom: "1px solid rgba(255,255,255,0.05)" }}
              >
                <span className="text-xs" style={{ color: "#71717a", fontFamily: "JetBrains Mono, monospace" }}>
                  .git/hooks/post-commit
                </span>
                <CopyButton text={POST_COMMIT_HOOK} />
              </div>
              <pre
                className="p-4 text-xs overflow-x-auto"
                style={{ color: "#71717a", fontFamily: "JetBrains Mono, monospace", maxHeight: "180px" }}
              >
                {POST_COMMIT_HOOK}
              </pre>
            </div>
          </div>

          <div
            className="rounded-xl p-4"
            style={{ background: "rgba(0,229,204,0.05)", border: "1px solid rgba(0,229,204,0.15)" }}
          >
            <p className="text-xs font-semibold mb-1" style={{ color: "#00e5cc" }}>Queue Location</p>
            <p className="text-xs" style={{ color: "#71717a", fontFamily: "JetBrains Mono, monospace" }}>
              ~/.vibescope/queue/
            </p>
            <p className="text-xs mt-2" style={{ color: "#3f3f46" }}>
              JSON files written here are read by VibeScope on startup. Data never leaves your machine.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
