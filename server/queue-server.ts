import express from "express";
import fs from "fs";
import path from "path";
import os from "os";
import { exec, spawn } from "child_process";

const app = express();
const PORT = parseInt(process.env.VS_PORT ?? "3333", 10);
let activePort = PORT;
const QUEUE_DIR = path.join(os.homedir(), ".vibescope", "queue");
const HOME_DIR = os.homedir();

// Only Vite dev server (5173) and the server's own port are allowed origins.
// Electron renderer uses file:// which sends no Origin header and bypasses CORS.
const ALLOWED_ORIGINS = new Set([
  `http://localhost:5173`,
  `http://localhost:${PORT}`,
  ...(process.env.VS_EXTRA_ORIGINS ?? "").split(",").filter(Boolean),
]);

// Returns path.resolve(dir) only if it is inside the user's home directory.
function safeProjectDir(dir: string): string | null {
  const resolved = path.resolve(dir);
  if (resolved !== HOME_DIR && !resolved.startsWith(HOME_DIR + path.sep)) return null;
  return resolved;
}

app.use((req, res, next) => {
  const origin = req.headers.origin ?? "";
  if (ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

// SSE clients waiting for queue notifications
const sseClients = new Set<express.Response>();

// Watch queue dir for new files and notify SSE clients
if (!fs.existsSync(QUEUE_DIR)) fs.mkdirSync(QUEUE_DIR, { recursive: true });
const watcher = fs.watch(QUEUE_DIR, (_event, filename) => {
  if (filename && filename.endsWith(".json") && sseClients.size > 0) {
    for (const client of sseClients) {
      client.write("event: drain\ndata: {}\n\n");
    }
  }
});
watcher.on("error", () => {/* queue dir unavailable — SSE drain events disabled, fallback poll still works */});

// SSE endpoint: client connects and receives "drain" events when new queue files arrive
app.get("/notify", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  res.write(": connected\n\n");
  sseClients.add(res);
  req.on("close", () => sseClients.delete(res));
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, port: activePort });
});

// POST /notify: hook calls this after writing a queue file (triggers SSE drain event)
app.post("/notify", express.json(), (_req, res) => {
  for (const client of sseClients) {
    client.write("event: drain\ndata: {}\n\n");
  }
  res.json({ ok: true, clients: sseClients.size });
});

app.get("/api/queue", (_req, res) => {
  if (!fs.existsSync(QUEUE_DIR)) {
    res.json([]);
    return;
  }
  const files = fs.readdirSync(QUEUE_DIR).filter((f) => f.endsWith(".json"));
  const items = files.flatMap((file) => {
    try {
      const content = fs.readFileSync(path.join(QUEUE_DIR, file), "utf-8");
      return [{ file, data: JSON.parse(content) }];
    } catch {
      return [];
    }
  });
  res.json(items);
});

const PROJECTS_DIR = path.join(os.homedir(), ".vibescope", "projects");
// Resolve hook source relative to this file's directory (works in tsx, Electron CJS, and ESM)
const _dir = typeof __dirname !== "undefined" ? __dirname : new URL(".", import.meta.url).pathname;
const HOOK_SRC = path.resolve(_dir, "../hooks/post-commit.sh");

type RawAnalysis = {
  featureId: string | null;
  featureGuess?: string | null;
  summary: string;
  changedFiles: Array<{ path: string; changeType: "created" | "modified" | "deleted"; riskLevel: "low" | "medium" | "high" }>;
  risks: Array<{ title: string; severity: "low" | "medium" | "high"; reason: string }>;
  nextSteps: Array<{ text: string }>;
};

function readFeatureList(): string {
  const featureFile = path.join(PROJECTS_DIR, "current-features.json");
  return fs.existsSync(featureFile) ? fs.readFileSync(featureFile, "utf-8") : "[]";
}

function buildAnalysisPrompt(featureList: string, commitMessage: string, diff: string): string {
  return `You are analysing a git commit for a dev-tracking app.

Feature list (JSON array of {id, name}): ${featureList}
Commit message: ${commitMessage}
Diff:
${diff}

Task:
1. Write a 2-3 sentence summary of what changed and why.
2. List every changed file with its changeType and riskLevel.
3. List any risks.
4. List concrete next steps.
5. Feature assignment: if the commit clearly belongs to one of the features above, set featureId to that feature's id. If it probably belongs to one but you are not fully confident, set featureId to null and featureGuess to that feature's name. If no match, both null.

Output ONLY valid JSON (no markdown fences):
{"featureId":null,"featureGuess":null,"summary":"string","changedFiles":[{"path":"string","changeType":"created|modified|deleted","riskLevel":"low|medium|high"}],"risks":[{"title":"string","severity":"low|medium|high","reason":"string"}],"nextSteps":[{"text":"string"}]}`;
}

function parseAnalysis(raw: string): RawAnalysis | null {
  // Strip markdown fences then scan for each '{' position, trying brace-matched JSON at each.
  // Mirrors Python's JSONDecoder.raw_decode approach: don't give up on the first failed parse.
  const text = raw.replace(/```(?:json)?\n?([\s\S]*?)```/g, "$1").trim();
  for (let start = text.indexOf("{"); start !== -1; start = text.indexOf("{", start + 1)) {
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (escape) { escape = false; continue; }
      if (ch === "\\" && inString) { escape = true; continue; }
      if (ch === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (depth === 0) {
          try { return JSON.parse(text.slice(start, i + 1)) as RawAnalysis; }
          catch { break; } // this balanced pair isn't valid JSON; try next '{'
        }
      }
    }
  }
  return null;
}

function runCommand(command: string, args: string[], input?: string): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk.toString(); });
    child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
    child.on("error", reject);
    child.on("close", (code) => resolve({ stdout, stderr, code: code ?? 0 }));
    if (input !== undefined) child.stdin.end(input);
    else child.stdin.end();
  });
}

async function runClaudeAnalysis(prompt: string): Promise<RawAnalysis> {
  const result = await runCommand("claude", ["--print"], prompt);
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || `claude exited with code ${result.code}`);
  }
  const parsed = parseAnalysis(result.stdout);
  if (!parsed) throw new Error("failed to parse claude analysis");
  return parsed;
}

async function runGitShow(projectDir: string, commitHash: string): Promise<string> {
  const result = await runCommand("git", ["-C", projectDir, "show", "--stat", "--patch", "--format=medium", commitHash, "--"]);
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || `git show failed for ${commitHash}`);
  }
  const MAX = 50 * 1024; // 50 KB — caps memory and Claude context use on large commits
  return result.stdout.length > MAX
    ? result.stdout.slice(0, MAX) + "\n\n… (diff truncated)"
    : result.stdout;
}

// POST /api/install-hook: copies post-commit.sh into the given repo's .git/hooks/
app.post("/api/install-hook", express.json(), (req, res) => {
  const repoPath = req.body?.repoPath as string | undefined;
  const force = Boolean(req.body?.force);
  if (!repoPath) { res.status(400).json({ error: "repoPath required" }); return; }
  const safeDir = safeProjectDir(repoPath);
  if (!safeDir) { res.status(400).json({ error: "repoPath must be within home directory" }); return; }
  const hooksDir = path.join(safeDir, ".git", "hooks");
  if (!fs.existsSync(hooksDir)) { res.status(400).json({ error: "not a git repo (no .git/hooks)" }); return; }
  const dest = path.join(hooksDir, "post-commit");
  if (fs.existsSync(dest)) {
    const existing = fs.readFileSync(dest, "utf8");
    if (!existing.includes("vibescope")) {
      if (!force) {
        res.json({ ok: false, existingHook: true });
        return;
      }
      // Append our hook to the existing one
      fs.appendFileSync(dest, `\n# --- VibeScope ---\n${fs.readFileSync(HOOK_SRC, "utf8")}`);
      fs.chmodSync(dest, 0o755);
      res.json({ ok: true, dest });
      return;
    }
  }
  fs.copyFileSync(HOOK_SRC, dest);
  fs.chmodSync(dest, 0o755);
  res.json({ ok: true, dest });
});

// POST /api/hook-status: check if a repo has the VibeScope hook installed
app.post("/api/hook-status", express.json(), (req, res) => {
  const repoPath = req.body?.repoPath as string | undefined;
  if (!repoPath) { res.status(400).json({ error: "repoPath required" }); return; }
  const safeDir = safeProjectDir(repoPath);
  if (!safeDir) { res.status(400).json({ error: "repoPath must be within home directory" }); return; }
  const hookPath = path.join(safeDir, ".git", "hooks", "post-commit");
  if (!fs.existsSync(hookPath)) { res.json({ installed: false }); return; }
  const content = fs.readFileSync(hookPath, "utf8");
  res.json({ installed: content.includes("vibescope") });
});

// POST /api/features: app syncs current project features so the hook can read them
app.post("/api/features", express.json(), (req, res) => {
  const features = req.body;
  if (!Array.isArray(features)) { res.status(400).json({ error: "expected array" }); return; }
  if (!fs.existsSync(PROJECTS_DIR)) fs.mkdirSync(PROJECTS_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(PROJECTS_DIR, "current-features.json"),
    JSON.stringify(features.map((f: { id: string; name: string }) => ({ id: f.id, name: f.name }))),
  );
  res.json({ ok: true });
});

app.post("/api/reanalyze-session", express.json(), async (req, res) => {
  const { projectDir, commitHash, commitMessage } = req.body as {
    projectDir?: string;
    commitHash?: string;
    commitMessage?: string;
  };
  if (!projectDir || !commitHash || !commitMessage) {
    res.status(400).json({ error: "projectDir, commitHash and commitMessage required" });
    return;
  }
  if (!/^[0-9a-f]{4,64}$/.test(commitHash)) {
    res.status(400).json({ error: "commitHash must be a hex SHA" });
    return;
  }
  const safeDir = safeProjectDir(projectDir);
  if (!safeDir) {
    res.status(400).json({ error: "projectDir must be within home directory" });
    return;
  }
  if (!fs.existsSync(safeDir)) {
    res.status(400).json({ error: "projectDir does not exist" });
    return;
  }
  if (!fs.existsSync(path.join(safeDir, ".git"))) {
    res.status(400).json({ error: "projectDir is not a git repository" });
    return;
  }

  try {
    const diff = await runGitShow(safeDir, commitHash);
    const analysis = await runClaudeAnalysis(buildAnalysisPrompt(readFeatureList(), commitMessage, diff));
    res.json({ ok: true, analysis });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "reanalyze failed" });
  }
});

type NotifyOsBody = {
  title: string;
  body: string;
  subtitle?: string;
};

app.post("/api/notify-os", express.json(), (req, res) => {
  const { title, body, subtitle } = req.body as NotifyOsBody;
  if (!title || !body) { res.status(400).json({ error: "title and body required" }); return; }
  // Sanitise: strip double-quotes so osascript doesn't break
  const t = title.replace(/"/g, "'");
  const b = body.replace(/"/g, "'");
  const s = (subtitle ?? "VibeScope").replace(/"/g, "'");
  const script = `display notification "${b}" with title "${t}" subtitle "${s}"`;
  exec(`osascript -e '${script.replace(/'/g, "'\\''")}'`, () => {/* fire-and-forget */});
  res.json({ ok: true });
});

app.get("/api/diff", async (req, res) => {
  const { projectDir, commitHash, file } = req.query as {
    projectDir?: string;
    commitHash?: string;
    file?: string;
  };
  if (!projectDir || !commitHash || !file) {
    res.status(400).json({ error: "projectDir, commitHash and file required" });
    return;
  }
  if (!/^[0-9a-f]{4,64}$/.test(commitHash)) {
    res.status(400).json({ error: "commitHash must be a hex SHA" });
    return;
  }
  const safeDir = safeProjectDir(projectDir);
  if (!safeDir) {
    res.status(400).json({ error: "projectDir must be within home directory" });
    return;
  }
  if (!fs.existsSync(safeDir)) {
    res.status(400).json({ error: "projectDir does not exist" });
    return;
  }
  if (!fs.existsSync(path.join(safeDir, ".git"))) {
    res.status(400).json({ error: "projectDir is not a git repository" });
    return;
  }
  try {
    const result = await runCommand("git", [
      "-C", safeDir,
      "show", "--format=", "--patch", commitHash, "--", file,
    ]);
    if (result.code !== 0) {
      res.status(500).json({ error: result.stderr.trim() || "git show failed" });
      return;
    }
    const MAX = 80 * 1024; // 80 KB — enough for any realistic file diff
    const raw = result.stdout;
    const diff = raw.length > MAX ? raw.slice(0, MAX) + "\n\n… (diff truncated — too large to display)" : raw;
    res.json({ diff });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "diff failed" });
  }
});

app.delete("/api/queue/:file", (req, res) => {
  const resolved = path.resolve(QUEUE_DIR, req.params.file);
  if (!resolved.startsWith(QUEUE_DIR + path.sep)) {
    res.status(400).json({ error: "invalid file" });
    return;
  }
  if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  res.json({ ok: true });
});

// Catch-all: always return JSON so clients never receive an HTML error page
app.use((_req: express.Request, res: express.Response) => {
  res.status(404).json({ error: "not found" });
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[queue-server error]", err);
  res.status(500).json({ error: err?.message ?? "internal server error" });
});

export function startServer(port?: number): void {
  activePort = port ?? PORT;
  app.listen(activePort, () => {
    console.log(`VibeScope queue server at http://localhost:${activePort}`);
  });
}

// When run directly via tsx (not imported by Electron), start immediately
if (require.main === module || (typeof process !== "undefined" && process.argv[1]?.endsWith("queue-server.ts"))) {
  startServer();
}
