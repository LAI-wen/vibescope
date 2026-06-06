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
// Resolve hook source: tsx runs from server/ so ../hooks works; electron-vite compiles to
// out/main/ so we need ../../hooks. Try both and pick the one that exists.
const _dir = typeof __dirname !== "undefined" ? __dirname : new URL(".", import.meta.url).pathname;
const _hookCandidates = [
  path.resolve(_dir, "../hooks/post-commit.sh"),   // tsx: server/ → ../hooks/
  path.resolve(_dir, "../../hooks/post-commit.sh"), // electron-vite: out/main/ → ../../hooks/
];
const HOOK_SRC = _hookCandidates.find((p) => fs.existsSync(p)) ?? _hookCandidates[0];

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

function parsePackageJsonStackServer(content: string): string[] {
  const NPM_MAP: Record<string, string> = {
    react: "React", next: "Next.js", vue: "Vue", svelte: "Svelte",
    "@sveltejs/kit": "SvelteKit", electron: "Electron", idb: "IndexedDB",
    express: "Express", fastify: "Fastify", prisma: "Prisma",
    "drizzle-orm": "Drizzle ORM", "@supabase/supabase-js": "Supabase",
    "@tanstack/react-query": "TanStack Query",
  };
  try {
    const pkg = JSON.parse(content) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const stack: string[] = ["Node.js"];
    if (deps["typescript"]) stack.push("TypeScript");
    for (const [dep, label] of Object.entries(NPM_MAP)) {
      if (deps[dep] && !stack.includes(label)) stack.push(label);
    }
    return stack;
  } catch {
    return ["Node.js"];
  }
}

function parseStandardsResponse(raw: string): { promptSummary: string; fullDoc: string } | null {
  const S_START = "PROMPT_SUMMARY_START";
  const S_END = "PROMPT_SUMMARY_END";
  const D_START = "FULL_DOC_START";
  const D_END = "FULL_DOC_END";
  const si = raw.indexOf(S_START);
  const se = raw.indexOf(S_END);
  const di = raw.indexOf(D_START);
  const de = raw.indexOf(D_END);
  if (si === -1 || se === -1 || di === -1 || de === -1) return null;
  return {
    promptSummary: raw.slice(si + S_START.length, se).trim(),
    fullDoc: raw.slice(di + D_START.length, de).trim(),
  };
}

function buildStandardsPrompt(stack: string[]): string {
  return `You are writing a development standards document for a software project.

The project uses: ${stack.join(", ")}

Generate a concise development standards document with TWO sections:

Section 1 — PROMPT_SUMMARY: bullet-point rules only, one per key pattern, max 500 tokens total. Each rule must be specific and actionable (what to do, not what to avoid). Focus on patterns unique to this stack.

Section 2 — FULL_DOC: for each technology, write: common patterns with short code examples, what to avoid, and one official reference link.

Output ONLY in this exact format (no other text, no markdown fences around the whole thing):

PROMPT_SUMMARY_START
## Project Rules Summary
- [Technology]: [specific actionable rule]
- [Technology]: [specific actionable rule]
PROMPT_SUMMARY_END

FULL_DOC_START
## [Technology 1] Patterns
[2-3 paragraphs with inline code, what to avoid, reference link]

## [Technology 2] Patterns
...

## References
- [Title](https://official-url)
FULL_DOC_END`;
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

// POST /api/detect-stack: reads indicator files from repoPath, returns detected stack labels
app.post("/api/detect-stack", express.json(), (req, res) => {
  const repoPath = req.body?.repoPath as string | undefined;
  if (!repoPath) { res.status(400).json({ error: "repoPath required" }); return; }
  const safeDir = safeProjectDir(repoPath);
  if (!safeDir) { res.status(400).json({ error: "repoPath must be within home directory" }); return; }

  const stack: string[] = [];

  const pkgPath = path.join(safeDir, "package.json");
  if (fs.existsSync(pkgPath)) {
    try {
      stack.push(...parsePackageJsonStackServer(fs.readFileSync(pkgPath, "utf-8")));
    } catch { /* ignore */ }
  }

  const OTHER: Array<[string, string]> = [
    ["pyproject.toml", "Python"], ["requirements.txt", "Python"],
    ["Cargo.toml", "Rust"], ["go.mod", "Go"],
    ["Gemfile", "Ruby"], ["composer.json", "PHP"],
  ];
  for (const [filename, label] of OTHER) {
    if (fs.existsSync(path.join(safeDir, filename)) && !stack.includes(label)) {
      stack.push(label);
    }
  }

  res.json({ stack });
});

// POST /api/generate-standards: calls Claude to generate standards doc for the given stack
app.post("/api/generate-standards", express.json(), async (req, res) => {
  const { repoPath, stack: providedStack, fromDiff } = req.body as {
    repoPath?: string;
    stack?: string[];
    fromDiff?: boolean;
  };
  if (!repoPath) { res.status(400).json({ error: "repoPath required" }); return; }
  const safeDir = safeProjectDir(repoPath);
  if (!safeDir) { res.status(400).json({ error: "repoPath must be within home directory" }); return; }

  let stack: string[] = providedStack ?? [];
  if (stack.length === 0) {
    const pkgPath = path.join(safeDir, "package.json");
    if (fs.existsSync(pkgPath)) {
      stack = parsePackageJsonStackServer(fs.readFileSync(pkgPath, "utf-8"));
    }
  }
  if (stack.length === 0) {
    res.status(400).json({ error: "could not detect stack — provide stack array" });
    return;
  }

  try {
    const result = await runCommand("claude", ["--print"], buildStandardsPrompt(stack));
    if (result.code !== 0) {
      res.status(500).json({ error: result.stderr.trim() || `claude exited ${result.code}` });
      return;
    }
    const parsed = parseStandardsResponse(result.stdout);
    if (!parsed) {
      res.status(500).json({ error: "failed to parse standards response from Claude" });
      return;
    }

    // If called from the hook (fromDiff), write CLAUDE.md and notify renderer via SSE
    if (fromDiff) {
      const SECTION_START = "<!-- VibeScope:standards:start -->";
      const SECTION_END = "<!-- VibeScope:standards:end -->";
      const SUMMARY_START = "<!-- VibeScope:prompt-summary:start -->";
      const SUMMARY_END = "<!-- VibeScope:prompt-summary:end -->";
      const claudeMdPath = path.join(safeDir, "CLAUDE.md");
      const existing = fs.existsSync(claudeMdPath) ? fs.readFileSync(claudeMdPath, "utf-8") : "";
      const section = [SECTION_START, "", SUMMARY_START, parsed.promptSummary, SUMMARY_END, "", parsed.fullDoc, "", SECTION_END].join("\n");
      const updated = existing.includes(SECTION_START)
        ? (existing.slice(0, existing.indexOf(SECTION_START)) + section + existing.slice(existing.indexOf(SECTION_END) + SECTION_END.length)).trimEnd() + "\n"
        : existing.trimEnd() + (existing.length > 0 ? "\n\n" : "") + section + "\n";
      const tmp = claudeMdPath + ".tmp";
      try { fs.writeFileSync(tmp, updated); fs.renameSync(tmp, claudeMdPath); } catch { /* non-fatal */ }

      for (const client of sseClients) {
        client.write(`event: standards-ready\ndata: ${JSON.stringify({ detectedStack: stack })}\n\n`);
      }
    }

    res.json({ ok: true, ...parsed, detectedStack: stack });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "generation failed" });
  }
});

// POST /api/write-claude-md: injects/replaces VibeScope section in project's CLAUDE.md
app.post("/api/write-claude-md", express.json(), (req, res) => {
  const { repoPath, promptSummary, fullDoc } = req.body as {
    repoPath?: string;
    promptSummary?: string;
    fullDoc?: string;
  };
  if (!repoPath || !promptSummary || !fullDoc) {
    res.status(400).json({ error: "repoPath, promptSummary, and fullDoc required" });
    return;
  }
  const safeDir = safeProjectDir(repoPath);
  if (!safeDir) { res.status(400).json({ error: "repoPath must be within home directory" }); return; }

  const SECTION_START = "<!-- VibeScope:standards:start -->";
  const SECTION_END = "<!-- VibeScope:standards:end -->";
  const SUMMARY_START = "<!-- VibeScope:prompt-summary:start -->";
  const SUMMARY_END = "<!-- VibeScope:prompt-summary:end -->";

  const claudeMdPath = path.join(safeDir, "CLAUDE.md");
  const existing = fs.existsSync(claudeMdPath) ? fs.readFileSync(claudeMdPath, "utf-8") : "";

  const section = [
    SECTION_START, "",
    SUMMARY_START, promptSummary, SUMMARY_END,
    "", fullDoc, "",
    SECTION_END,
  ].join("\n");

  let updated: string;
  if (existing.includes(SECTION_START)) {
    const before = existing.slice(0, existing.indexOf(SECTION_START));
    const endIdx = existing.indexOf(SECTION_END);
    const after = endIdx !== -1 ? existing.slice(endIdx + SECTION_END.length) : "";
    updated = (before + section + after).trimEnd() + "\n";
  } else {
    updated = existing.trimEnd() + (existing.length > 0 ? "\n\n" : "") + section + "\n";
  }

  const tmp = claudeMdPath + ".tmp";
  try {
    fs.writeFileSync(tmp, updated, "utf-8");
    fs.renameSync(tmp, claudeMdPath);
    res.json({ ok: true });
  } catch (error) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    res.status(500).json({ error: error instanceof Error ? error.message : "write failed" });
  }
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
