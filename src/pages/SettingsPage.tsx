import { useState } from "react";
import Icons from "../components/ui/Icons";
import { useAppStore } from "../store/useAppStore";
import { QUEUE_SERVER } from "../lib/config";

const POST_COMMIT_HOOK = `#!/bin/bash
set -e

PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_MSG=$(git log -1 --pretty=%B)
DIFF=$(git diff HEAD~1 2>/dev/null || git show HEAD --stat)
FEATURE_LIST=$(cat ~/.vibescope/projects/current-features.json 2>/dev/null || echo "[]")

RAW_ANALYSIS=$(printf 'You are analysing a git commit for a dev-tracking app.\n\nFeature list (JSON array of {id, name}): %s\nCommit message: %s\nDiff:\n%s\n\nTask:\n1. Write a 2-3 sentence summary of what changed and why.\n2. List every changed file with its changeType and riskLevel.\n3. List any risks.\n4. List concrete next steps.\n5. Feature assignment: if the commit clearly belongs to one of the features above, set featureId to that feature'"'"'s id. If it probably belongs to one but you are not fully confident, set featureId to null and featureGuess to that feature'"'"'s name. If no match, both null.\n\nOutput ONLY valid JSON (no markdown fences):\n{"featureId":null,"featureGuess":null,"summary":"string","changedFiles":[{"path":"string","changeType":"created|modified|deleted","riskLevel":"low|medium|high"}],"risks":[{"title":"string","severity":"low|medium|high","reason":"string"}],"nextSteps":[{"text":"string"}]}' \
  "$FEATURE_LIST" "$COMMIT_MSG" "$DIFF" | claude --print 2>/dev/null)

 if [ -z "$RAW_ANALYSIS" ]; then
   mkdir -p ~/.vibescope/queue
   ESCAPED_MSG=$(echo "$COMMIT_MSG" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()))")
   ESCAPED_NOTE=$(python3 -c "import json; print(json.dumps('Claude was out of quota when this commit landed. Click Fill now after quota resets.'))")
  cat > ~/.vibescope/queue/\${COMMIT_HASH}.json << VIBESCOPE_END
 {"commitHash":"$COMMIT_HASH","commitMessage":$ESCAPED_MSG,"projectDir":"$PROJECT_DIR","status":"pending","analysisNote":$ESCAPED_NOTE,"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
 VIBESCOPE_END
   curl -s -X POST ${QUEUE_SERVER}/notify --max-time 2 > /dev/null 2>&1 || true
   exit 0
 fi

PARSED=$(echo "$RAW_ANALYSIS" | python3 - <<'PY'
import sys, re, json
text = sys.stdin.read().strip()
m = re.search(r'\{.*\}', text, re.DOTALL)
if m:
    try:
        obj = json.loads(m.group(0))
        print(json.dumps(obj), end='')
    except Exception:
        pass
PY
) || exit 0

if [ -z "$PARSED" ]; then
  # Write pending entry with short note when parsing fails
  mkdir -p ~/.vibescope/queue
  ESCAPED_MSG=$(echo "$COMMIT_MSG" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()))")
  ESCAPED_NOTE=$(printf '%s' "$RAW_ANALYSIS" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()[:1000]))")
  cat > ~/.vibescope/queue/\${COMMIT_HASH}.json << VIBESCOPE_END
{"commitHash":"$COMMIT_HASH","commitMessage":$ESCAPED_MSG,"projectDir":"$PROJECT_DIR","status":"pending","analysisNote":$ESCAPED_NOTE,"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
VIBESCOPE_END
else
  ANALYSIS=$PARSED
  mkdir -p ~/.vibescope/queue
  ESCAPED_MSG=$(echo "$COMMIT_MSG" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()))")
  cat > ~/.vibescope/queue/\${COMMIT_HASH}.json << VIBESCOPE_END
{"commitHash":"$COMMIT_HASH","commitMessage":$ESCAPED_MSG,"projectDir":"$PROJECT_DIR","status":"done","analysis":$ANALYSIS,"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
VIBESCOPE_END
fi

curl -s -X POST ${QUEUE_SERVER}/notify --max-time 2 > /dev/null 2>&1 || true`;

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* silently fail */ }
  }
  return (
    <button className="btn" data-variant="ghost" onClick={handleCopy}
            style={{ fontSize: 11, padding: "3px 8px" }}>
      {copied ? <><Icons.Check size={11}/> Copied!</> : <><Icons.Copy size={11}/> Copy</>}
    </button>
  );
}

const ACCENT_OPTIONS = ["#5e6ad2", "#7c3aed", "#06b6d4", "#22c55e", "#f97316", "#ef4444"];

type Tab = "hooks" | "appearance";

// ── Hooks Tab ─────────────────────────────────────────────
function HooksTab() {
  const [repoPath, setRepoPath] = useState("");
  const [installState, setInstallState] = useState<"idle" | "ok" | "error">("idle");
  const [installMsg, setInstallMsg] = useState("");
  const [port, setPort] = useState(() => localStorage.getItem("vs-queue-port") ?? "3333");
  const [portSaved, setPortSaved] = useState(false);

  function handleSavePort() {
    const p = port.trim() || "3333";
    setPort(p);
    localStorage.setItem("vs-queue-port", p);
    setPortSaved(true);
  }

  async function handleInstall() {
    if (!repoPath.trim()) return;
    setInstallState("idle");
    try {
      const res = await fetch(`${QUEUE_SERVER}/api/install-hook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath: repoPath.trim() }),
      });
      const json = await res.json();
      if (json.ok) {
        setInstallState("ok");
        setInstallMsg(json.dest);
      } else {
        setInstallState("error");
        setInstallMsg(json.error ?? "unknown error");
      }
    } catch {
      setInstallState("error");
      setInstallMsg("Could not reach queue server — is VibeScope running?");
    }
  }

  return (
    <div className="st-section">
      <div className="st-field">
        <label className="st-field-label">Install in a repo</label>
        <div className="st-field-hint">Enter the absolute path to the repo you want to track.</div>
        <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
          <input
            className="st-input mono"
            placeholder="/Users/you/code/my-project"
            value={repoPath}
            onChange={e => { setRepoPath(e.target.value); setInstallState("idle"); }}
            style={{ flex: 1 }}
          />
          <button className="btn" onClick={async () => {
            const p = await window.electronAPI?.pickFolder();
            if (p) { setRepoPath(p); setInstallState("idle"); }
          }}>Browse…</button>
          <button className="btn" data-variant="primary" onClick={handleInstall}>Install</button>
        </div>
        {installState === "ok" && (
          <div style={{ marginTop: 6, fontSize: 11, color: "var(--green)" }}>
            ✓ Installed at {installMsg}
          </div>
        )}
        {installState === "error" && (
          <div style={{ marginTop: 6, fontSize: 11, color: "var(--red)" }}>
            {installMsg}
          </div>
        )}
      </div>

      <div className="st-field" style={{ marginTop: 8 }}>
        <label className="st-field-label">Or copy manually</label>
        <div className="st-field-hint">Paste this into <code style={{ fontFamily: "var(--font-mono)", fontSize: 10.5 }}>.git/hooks/post-commit</code> and make it executable.</div>
      </div>

      <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
                      padding: "6px 12px", background: "var(--surface-2)",
                      borderBottom: "1px solid var(--border)" }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-mute)" }}>
            .git/hooks/post-commit
          </span>
          <CopyButton text={POST_COMMIT_HOOK}/>
        </div>
        <pre style={{ margin: 0, padding: "12px 14px", fontSize: 11,
                      fontFamily: "var(--font-mono)", color: "var(--text-dim)",
                      maxHeight: 200, overflow: "auto", lineHeight: 1.5 }}>
          {POST_COMMIT_HOOK}
        </pre>
      </div>

      <div style={{ marginTop: 16, padding: "10px 12px", borderRadius: 7,
                    background: "color-mix(in oklab, var(--accent) 8%, transparent)",
                    border: "1px solid color-mix(in oklab, var(--accent) 20%, transparent)" }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)", marginBottom: 4 }}>Queue location</div>
        <div style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-mute)" }}>
          ~/.vibescope/queue/
        </div>
        <div style={{ fontSize: 11, color: "var(--text-faint)", marginTop: 4 }}>
          Data never leaves your machine.
        </div>
      </div>

      <div className="st-field" style={{ marginTop: 16 }}>
        <label className="st-field-label">Queue server port</label>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            className="st-input mono"
            value={port}
            onChange={e => { setPort(e.target.value); if (portSaved) setPortSaved(false); }}
            onKeyDown={e => e.key === "Enter" && handleSavePort()}
            style={{ maxWidth: 100 }}
          />
          <button className="btn" data-variant={portSaved ? "ghost" : "primary"} onClick={handleSavePort}>
            {portSaved ? <><Icons.Check size={11}/> Saved!</> : "Save"}
          </button>
        </div>
        {portSaved && (
          <div style={{ marginTop: 4, fontSize: 11, color: "var(--amber)" }}>
            Saved — restart the app for the new port to take effect.
          </div>
        )}
        <div className="st-field-hint">Default: 3333.</div>
      </div>
    </div>
  );
}

// ── Appearance Tab ────────────────────────────────────────
function AppearanceTab() {
  const { theme, setTheme, density, setDensity, accent, setAccent } = useAppStore();

  return (
    <div className="st-section">
      {/* Dark/Light mode */}
      <div className="st-field">
        <label className="st-field-label">Color scheme</label>
        <div style={{ display: "flex", gap: 8 }}>
          {(["dark", "light"] as const).map(t => (
            <button key={t} className="btn"
                    data-variant={theme === t ? "primary" : "ghost"}
                    onClick={() => setTheme(t)}
                    style={{ textTransform: "capitalize", minWidth: 80 }}>
              {t === "dark" ? <><Icons.Moon size={12}/> Dark</> : <><Icons.Sun size={12}/> Light</>}
            </button>
          ))}
        </div>
      </div>

      {/* Density */}
      <div className="st-field">
        <label className="st-field-label">Density</label>
        <div style={{ display: "flex", gap: 8 }}>
          {(["compact", "regular", "comfy"] as const).map(d => (
            <button key={d} className="btn"
                    data-variant={density === d ? "primary" : "ghost"}
                    onClick={() => setDensity(d)}
                    style={{ textTransform: "capitalize", minWidth: 80 }}>
              {d}
            </button>
          ))}
        </div>
        <div className="st-field-hint">Controls spacing and font sizes throughout the app.</div>
      </div>

      {/* Accent color */}
      <div className="st-field">
        <label className="st-field-label">Accent color</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {ACCENT_OPTIONS.map(color => (
            <button key={color}
                    onClick={() => setAccent(color)}
                    style={{
                      width: 28, height: 28, borderRadius: 7,
                      background: color, border: "none", cursor: "default",
                      outline: accent === color ? "2px solid var(--text)" : "2px solid transparent",
                      outlineOffset: 2, transition: "outline 80ms",
                    }}/>
          ))}
        </div>
        <div className="st-field-hint">Used for interactive elements and highlights.</div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────
export function SettingsPage() {
  const [tab, setTab] = useState<Tab>("hooks");

  return (
    <div className="page">
      <div className="page-h" style={{ borderBottom: 0, paddingBottom: 0, marginBottom: 14 }}>
        <div>
          <div className="sub">Settings</div>
          <div className="title">App settings</div>
        </div>
      </div>

      <div style={{ fontSize: 12, color: "var(--text-mute)", marginBottom: 14, padding: "8px 11px",
                    background: "var(--bg-elev)", border: "1px solid var(--border)", borderRadius: 7 }}>
        Project name, repo path, and GitHub URL are edited in the sidebar — click the project name at the top left.
      </div>

      <div className="st-tabs">
        <button className="st-tab" data-active={String(tab === "hooks")} onClick={() => setTab("hooks")}>Hook Setup</button>
        <button className="st-tab" data-active={String(tab === "appearance")} onClick={() => setTab("appearance")}>Appearance</button>
      </div>

      {tab === "hooks" && <HooksTab/>}
      {tab === "appearance" && <AppearanceTab/>}
    </div>
  );
}
