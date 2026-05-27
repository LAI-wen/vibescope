import express from "express";
import fs from "fs";
import path from "path";
import os from "os";

const app = express();
const PORT = 3333;
const QUEUE_DIR = path.join(os.homedir(), ".vibescope", "queue");

app.use((req, res, next) => {
  const origin = req.headers.origin ?? "";
  if (/^http:\/\/localhost:\d+$/.test(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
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
