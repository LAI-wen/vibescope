import express from "express";
import fs from "fs";
import path from "path";
import os from "os";
import { exec } from "child_process";

const app = express();
const PORT = 3333;
const QUEUE_DIR = path.join(os.homedir(), ".vibescope", "queue");

app.use((req, res, next) => {
  const origin = req.headers.origin ?? "";
  if (/^http:\/\/localhost:\d+$/.test(origin)) {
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
fs.watch(QUEUE_DIR, (_event, filename) => {
  if (filename && filename.endsWith(".json") && sseClients.size > 0) {
    for (const client of sseClients) {
      client.write("event: drain\ndata: {}\n\n");
    }
  }
});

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
const HOOK_SRC = path.join(import.meta.dirname ?? __dirname, "../hooks/post-commit.sh");

// POST /api/install-hook: copies post-commit.sh into the given repo's .git/hooks/
app.post("/api/install-hook", express.json(), (req, res) => {
  const repoPath = req.body?.repoPath as string | undefined;
  if (!repoPath) { res.status(400).json({ error: "repoPath required" }); return; }
  const hooksDir = path.join(repoPath, ".git", "hooks");
  if (!fs.existsSync(hooksDir)) { res.status(400).json({ error: "not a git repo (no .git/hooks)" }); return; }
  const dest = path.join(hooksDir, "post-commit");
  fs.copyFileSync(HOOK_SRC, dest);
  fs.chmodSync(dest, 0o755);
  res.json({ ok: true, dest });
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

app.delete("/api/queue/:file", (req, res) => {
  const resolved = path.resolve(QUEUE_DIR, req.params.file);
  if (!resolved.startsWith(QUEUE_DIR + path.sep)) {
    res.status(400).json({ error: "invalid file" });
    return;
  }
  if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`VibeScope queue server at http://localhost:${PORT}`);
});
