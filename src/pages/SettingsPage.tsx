import { useRef, useState, useEffect } from "react";
import Icons from "../components/ui/Icons";
import { useAppStore } from "../store/useAppStore";
import { QUEUE_SERVER } from "../lib/config";
import {
  getAllProjects, getAllSessions, getAllFeatures, getAllErrors,
  putProject, putSession, putFeature, putError, getProject,
} from "../lib/db";
import type { Project, Session, Feature, ErrorItem } from "../types/index";

const POST_COMMIT_HOOK = `#!/bin/bash
set -e

# Require python3
if ! command -v python3 > /dev/null 2>&1; then
  echo "VibeScope: python3 not found — skipping session capture" >&2
  exit 0
fi

PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_MSG=$(git log -1 --pretty=%B)
BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")
DIFF=$(git diff HEAD~1 2>/dev/null || git show HEAD --stat)
FEATURE_LIST=$(cat ~/.vibescope/projects/current-features.json 2>/dev/null || echo "[]")

# Optional Claude Code metadata (set by the tool when it triggers the commit)
VS_TOOL="\${CLAUDE_TOOL:-}"
VS_DURATION="\${CLAUDE_DURATION:-}"
VS_TURNS="\${CLAUDE_TURNS:-}"

# Cap diff at 12 KB to stay well within env var limits
DIFF_CAPPED=$(printf '%s' "$DIFF" | head -c 12288)

_VS_STDERR=$(mktemp /tmp/vs-claude-err.XXXXXX) || exit 0
trap 'rm -f "$_VS_STDERR"' EXIT

# Read prompt-summary from project's CLAUDE.md if it exists
STANDARDS_SUMMARY=$(PROJECT_DIR="$PROJECT_DIR" python3 - <<'PY_STANDARDS' 2>/dev/null
import os
md_path = os.path.join(os.environ.get('PROJECT_DIR', ''), 'CLAUDE.md')
try:
    content = open(md_path).read()
    s = '<!-- VibeScope:prompt-summary:start -->'
    e = '<!-- VibeScope:prompt-summary:end -->'
    si, ei = content.find(s), content.find(e)
    if si != -1 and ei != -1:
        print(content[si + len(s):ei].strip())
except Exception:
    pass
PY_STANDARDS
)
# Escape % so STANDARDS_SUMMARY is safe to embed in printf format string
STANDARDS_SUMMARY_SAFE="\${STANDARDS_SUMMARY//%/%%}"

if [ -n "$STANDARDS_SUMMARY" ]; then
  _VS_STDS_PREFIX="Project standards — follow these rules when giving suggestions:\\n<standards>\\n\${STANDARDS_SUMMARY_SAFE}\\n</standards>\\n\\n"
else
  _VS_STDS_PREFIX=""
fi

# shellcheck disable=SC2059
RAW_ANALYSIS=$(printf "\${_VS_STDS_PREFIX}"'You are analysing a git commit for a dev-tracking app.\\n\\nFeature list (JSON array of {id, name}): %s\\nCommit message: %s\\nDiff:\\n%s\\n\\nTask:\\n1. Write a 2-3 sentence summary of what changed and why.\\n2. List every changed file with its changeType and riskLevel.\\n3. List any risks.\\n4. List concrete next steps.\\n5. Feature assignment: if the commit clearly belongs to one of the features above, set featureId to that feature'"'"'s id. If it probably belongs to one but you are not fully confident, set featureId to null and featureGuess to that feature'"'"'s name. If no match, both null.\\n\\nOutput ONLY valid JSON (no markdown fences):\\n{"featureId":null,"featureGuess":null,"summary":"string","changedFiles":[{"path":"string","changeType":"created|modified|deleted","riskLevel":"low|medium|high"}],"risks":[{"title":"string","severity":"low|medium|high","reason":"string"}],"nextSteps":[{"text":"string"}]}' \\
  "$FEATURE_LIST" "$COMMIT_MSG" "$DIFF_CAPPED" | claude --print 2>"$_VS_STDERR") || {
  _VS_STDERR_CONTENT=$(cat "$_VS_STDERR")
  echo "[$( date -u +%Y-%m-%dT%H:%M:%SZ)] claude failed for \${COMMIT_HASH}: \${_VS_STDERR_CONTENT}" >> ~/.vibescope/hook.log
  RAW_ANALYSIS=""
}

# Use Python for all JSON writing — avoids bash heredoc variable expansion bugs
# and the pipe+heredoc stdin conflict when parsing Claude's output.
_VS_HASH="$COMMIT_HASH" \\
_VS_MSG="$COMMIT_MSG" \\
_VS_DIR="$PROJECT_DIR" \\
_VS_BRANCH="$BRANCH" \\
_VS_RAW="$RAW_ANALYSIS" \\
_VS_TOOL="$VS_TOOL" \\
_VS_DURATION="$VS_DURATION" \\
_VS_TURNS="$VS_TURNS" \\
python3 <<'PY' || true
import os, json, datetime

hash_    = os.environ['_VS_HASH']
msg      = os.environ['_VS_MSG']
dir_     = os.environ['_VS_DIR']
branch   = os.environ.get('_VS_BRANCH', '') or None
raw      = os.environ.get('_VS_RAW', '').strip()
tool     = os.environ.get('_VS_TOOL', '').strip() or None
duration = os.environ.get('_VS_DURATION', '').strip()
turns    = os.environ.get('_VS_TURNS', '').strip()
created  = datetime.datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')
queue    = os.path.expanduser('~/.vibescope/queue')
log_path = os.path.expanduser('~/.vibescope/hook.log')
os.makedirs(queue, exist_ok=True)
out      = os.path.join(queue, hash_ + '.json')

def log_err(text):
    with open(log_path, 'a') as f:
        f.write(f'[{created}] {text}\\n')

def write(data):
    tmp = out + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(data, f)
    os.replace(tmp, out)

def extract_json(s):
    decoder = json.JSONDecoder()
    for i, c in enumerate(s):
        if c == '{':
            try:
                obj, _ = decoder.raw_decode(s, i)
                return obj
            except json.JSONDecodeError:
                continue
    return None

base = {'commitHash': hash_, 'commitMessage': msg, 'projectDir': dir_, 'createdAt': created}
if branch:
    base['branch'] = branch
if tool:
    base['tool'] = tool
try:
    if duration:
        base['durationSecs'] = float(duration)
    if turns:
        base['turns'] = int(turns)
except (ValueError, TypeError) as e:
    log_err(f'Failed to parse session metadata (duration={duration!r} turns={turns!r}): {e}')

if not raw:
    write({**base, 'status': 'pending',
           'analysisNote': 'Claude was out of quota when this commit landed. Click Fill now after quota resets.'})
else:
    analysis = extract_json(raw)
    if analysis is None:
        log_err(f'JSON parse failed for {hash_[:7]}. raw[:300]={raw[:300]!r}')

    if analysis:
        write({**base, 'status': 'done', 'analysis': analysis})
    else:
        write({**base, 'status': 'pending', 'analysisNote': raw[:500]})
PY

# Always notify — runs regardless of which branch Python took
curl -s -X POST http://localhost:3333/notify --max-time 2 > /dev/null 2>&1 || true`;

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

type Tab = "hooks" | "appearance" | "notifications" | "data" | "standards";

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

// ── Notifications Tab ─────────────────────────────────────
function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      style={{
        display: "inline-flex", alignItems: "center",
        width: 36, height: 20, borderRadius: 10,
        background: on ? "var(--accent)" : "var(--surface-3)",
        border: "none", cursor: "default", flexShrink: 0,
        transition: "background 120ms",
        padding: 0,
      }}
    >
      <span style={{
        display: "block", width: 14, height: 14, borderRadius: "50%",
        background: "#fff",
        transform: on ? "translateX(18px)" : "translateX(3px)",
        transition: "transform 120ms",
      }}/>
    </button>
  );
}

function NotificationRow({ label, hint, storageKey }: { label: string; hint: string; storageKey: string }) {
  const [on, setOn] = useState(() => (localStorage.getItem(storageKey) ?? "true") === "true");
  function toggle(v: boolean) {
    setOn(v);
    localStorage.setItem(storageKey, String(v));
  }
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start", paddingBottom: 14, borderBottom: "1px solid var(--border)" }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text)", marginBottom: 2 }}>{label}</div>
        <div className="st-field-hint">{hint}</div>
      </div>
      <Toggle on={on} onChange={toggle} />
    </div>
  );
}

function NotificationsTab() {
  const isElectron = typeof window !== "undefined" && !!window.electronAPI;
  return (
    <div className="st-section">
      {!isElectron && (
        <div style={{ marginBottom: 12, padding: "8px 11px", background: "color-mix(in oklab, var(--amber) 10%, transparent)",
                      border: "1px solid color-mix(in oklab, var(--amber) 25%, transparent)", borderRadius: 7,
                      fontSize: 12, color: "var(--text-mute)" }}>
          Native notifications require the desktop app.
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <NotificationRow
          label="High-risk changes"
          hint="Notify when a commit contains high-severity risks."
          storageKey="vs-notify-high-risk"
        />
        <NotificationRow
          label="All commits"
          hint="Notify for every successfully analyzed commit."
          storageKey="vs-notify-all"
        />
        <NotificationRow
          label="Analysis failures"
          hint="Notify when Claude quota was exceeded and analysis is pending."
          storageKey="vs-notify-failures"
        />
      </div>
    </div>
  );
}

// ── Data Tab ─────────────────────────────────────────────
type ExportBundle = {
  version: 1;
  exportedAt: string;
  projects: Project[];
  sessions: Session[];
  features: Feature[];
  errors: ErrorItem[];
};

function DataTab() {
  const [exporting, setExporting] = useState(false);
  const [importState, setImportState] = useState<"idle" | "ok" | "error">("idle");
  const [importMsg, setImportMsg] = useState("");
  const [importCount, setImportCount] = useState<{ projects: number; sessions: number; features: number; errors: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleExport() {
    setExporting(true);
    try {
      const [projects, sessions, features, errors] = await Promise.all([
        getAllProjects(), getAllSessions(), getAllFeatures(), getAllErrors(),
      ]);
      const bundle: ExportBundle = {
        version: 1,
        exportedAt: new Date().toISOString(),
        projects, sessions, features, errors,
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vibescope-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  async function handleImport(file: File) {
    setImportState("idle");
    setImportCount(null);
    try {
      const text = await file.text();
      const bundle = JSON.parse(text) as ExportBundle;
      if (
        bundle.version !== 1 ||
        !Array.isArray(bundle.projects) ||
        !Array.isArray(bundle.sessions) ||
        !Array.isArray(bundle.features) ||
        !Array.isArray(bundle.errors)
      ) {
        setImportState("error");
        setImportMsg("Not a valid VibeScope export file — missing required fields.");
        return;
      }
      await Promise.all([
        ...bundle.projects.map(putProject),
        ...bundle.sessions.map(putSession),
        ...bundle.features.map(putFeature),
        ...bundle.errors.map(putError),
      ]);
      setImportCount({
        projects: bundle.projects.length,
        sessions: bundle.sessions.length,
        features: bundle.features.length,
        errors: bundle.errors.length,
      });
      setImportState("ok");
      setImportMsg("");
    } catch {
      setImportState("error");
      setImportMsg("Failed to read or import the file — is it a valid VibeScope export?");
    }
  }

  return (
    <div className="st-section">
      <div className="st-field">
        <label className="st-field-label">Export data</label>
        <div className="st-field-hint">Download all your projects, sessions, features, and errors as a JSON file.</div>
        <button
          className="btn"
          data-variant="primary"
          onClick={handleExport}
          disabled={exporting}
          style={{ marginTop: 8 }}
        >
          {exporting ? "Exporting…" : <><Icons.Copy size={12}/> Export all data</>}
        </button>
      </div>

      <div className="st-field" style={{ marginTop: 16 }}>
        <label className="st-field-label">Import data</label>
        <div className="st-field-hint">
          Merges data from a VibeScope export file. Existing records with the same ID are overwritten.
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          style={{ display: "none" }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleImport(file);
            e.target.value = "";
          }}
        />
        <button
          className="btn"
          onClick={() => fileRef.current?.click()}
          style={{ marginTop: 8 }}
        >
          Choose file…
        </button>
        {importState === "ok" && importCount && (
          <div style={{ marginTop: 8, fontSize: 11, color: "var(--green)" }}>
            ✓ Imported: {importCount.projects} projects, {importCount.sessions} sessions,{" "}
            {importCount.features} features, {importCount.errors} errors.
          </div>
        )}
        {importState === "error" && (
          <div style={{ marginTop: 8, fontSize: 11, color: "var(--red)" }}>{importMsg}</div>
        )}
      </div>
    </div>
  );
}

// ── Standards Tab ─────────────────────────────────────────
function StandardsTab() {
  const { activeProjectId, setToast } = useAppStore();
  const [project, setProject] = useState<Project | null>(null);
  const [promptSummary, setPromptSummary] = useState("");
  const [fullDoc, setFullDoc] = useState("");
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!activeProjectId) return;
    getProject(activeProjectId).then(p => {
      if (!p) return;
      setProject(p);
      setPromptSummary(p.standards?.promptSummary ?? "");
      setFullDoc(p.standards?.fullDoc ?? "");
    });
  }, [activeProjectId]);

  async function handleSave() {
    if (!project) return;
    setSaving(true);
    try {
      const updated: Project = {
        ...project,
        stackDetected: true,
        standards: {
          promptSummary,
          fullDoc,
          generatedAt: project.standards?.generatedAt ?? new Date().toISOString(),
          detectedStack: project.standards?.detectedStack ?? [],
        },
      };
      await putProject(updated);
      setProject(updated);
      setToast({ title: "Saved", body: "Standards saved.", sessionId: null });
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerate() {
    if (!project?.repoPath) return;
    setRegenerating(true);
    try {
      const res = await fetch(`${QUEUE_SERVER}/api/generate-standards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath: project.repoPath }),
      });
      const json = await res.json() as { ok?: boolean; promptSummary?: string; fullDoc?: string; detectedStack?: string[]; error?: string };
      if (!json.ok) {
        setToast({ title: "Failed", body: json.error ?? "Generation failed", sessionId: null });
        return;
      }
      setPromptSummary(json.promptSummary ?? "");
      setFullDoc(json.fullDoc ?? "");
      const updated: Project = {
        ...project,
        stackDetected: true,
        standards: {
          promptSummary: json.promptSummary ?? "",
          fullDoc: json.fullDoc ?? "",
          generatedAt: new Date().toISOString(),
          detectedStack: json.detectedStack ?? project.standards?.detectedStack ?? [],
        },
      };
      await putProject(updated);
      setProject(updated);
      setToast({ title: "Regenerated", body: "Standards updated from Claude.", sessionId: null });
    } catch {
      setToast({ title: "Error", body: "Could not reach queue server.", sessionId: null });
    } finally {
      setRegenerating(false);
    }
  }

  async function handleSyncToClaudeMd() {
    if (!project?.repoPath) return;
    setSyncing(true);
    try {
      const res = await fetch(`${QUEUE_SERVER}/api/write-claude-md`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoPath: project.repoPath, promptSummary, fullDoc }),
      });
      const json = await res.json() as { ok?: boolean; error?: string };
      if (json.ok) {
        setToast({ title: "Synced", body: "Written to CLAUDE.md in your repo.", sessionId: null });
      } else {
        setToast({ title: "Sync failed", body: json.error ?? "Write failed", sessionId: null });
      }
    } catch {
      setToast({ title: "Error", body: "Could not reach queue server.", sessionId: null });
    } finally {
      setSyncing(false);
    }
  }

  if (!activeProjectId) {
    return <div className="st-section" style={{ color: "var(--text-mute)", fontSize: 13 }}>Select a project first.</div>;
  }

  if (!project?.standards) {
    return (
      <div className="st-section">
        <div style={{ fontSize: 13, color: "var(--text-mute)", marginBottom: 12 }}>
          No standards generated yet for this project.
        </div>
        {project?.repoPath && (
          <button className="btn" data-variant="primary" onClick={handleRegenerate} disabled={regenerating}>
            {regenerating ? "Generating…" : "Generate standards"}
          </button>
        )}
        {!project?.repoPath && (
          <div style={{ fontSize: 12, color: "var(--text-faint)" }}>
            Set a repo path for this project first (click the project name in the sidebar).
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="st-section">
      {project.standards.detectedStack.length > 0 && (
        <div style={{ marginBottom: 12, fontSize: 12, color: "var(--text-mute)" }}>
          Detected stack: {project.standards.detectedStack.join(", ")}
          {" · "}
          <span style={{ color: "var(--text-faint)" }}>
            Generated {new Date(project.standards.generatedAt).toLocaleDateString()}
          </span>
        </div>
      )}

      <div className="st-field">
        <label className="st-field-label">Prompt summary</label>
        <div className="st-field-hint">Injected into every commit analysis (~500 tokens).</div>
        <textarea
          value={promptSummary}
          onChange={e => setPromptSummary(e.target.value)}
          style={{
            marginTop: 6, width: "100%", minHeight: 140, fontSize: 11,
            fontFamily: "var(--font-mono)", resize: "vertical",
            background: "var(--surface-2)", border: "1px solid var(--border)",
            borderRadius: 6, padding: "8px", color: "var(--text)", boxSizing: "border-box",
          }}
        />
      </div>

      <div className="st-field" style={{ marginTop: 12 }}>
        <label className="st-field-label">Full standards document</label>
        <div className="st-field-hint">Full markdown for reference and Claude Code.</div>
        <textarea
          value={fullDoc}
          onChange={e => setFullDoc(e.target.value)}
          style={{
            marginTop: 6, width: "100%", minHeight: 200, fontSize: 11,
            fontFamily: "var(--font-mono)", resize: "vertical",
            background: "var(--surface-2)", border: "1px solid var(--border)",
            borderRadius: 6, padding: "8px", color: "var(--text)", boxSizing: "border-box",
          }}
        />
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button className="btn" data-variant="primary" onClick={handleSave} disabled={saving}>
          {saving ? "Saving…" : "Save changes"}
        </button>
        <button className="btn" onClick={handleSyncToClaudeMd} disabled={syncing}>
          {syncing ? "Syncing…" : "Sync to CLAUDE.md"}
        </button>
        <button className="btn" data-variant="ghost" onClick={handleRegenerate} disabled={regenerating}>
          {regenerating ? "Regenerating…" : "Regenerate"}
        </button>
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
        <button className="st-tab" data-active={String(tab === "notifications")} onClick={() => setTab("notifications")}>Notifications</button>
        <button className="st-tab" data-active={String(tab === "data")} onClick={() => setTab("data")}>Data</button>
      </div>

      {tab === "hooks" && <HooksTab/>}
      {tab === "appearance" && <AppearanceTab/>}
      {tab === "notifications" && <NotificationsTab/>}
      {tab === "data" && <DataTab/>}
    </div>
  );
}
