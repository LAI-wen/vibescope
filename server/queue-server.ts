import express from "express";
import fs from "fs";
import path from "path";
import os from "os";

const app = express();
const PORT = 3333;
const QUEUE_DIR = path.join(os.homedir(), ".vibescope", "queue");

app.use((_req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "http://localhost:5173");
  res.setHeader("Access-Control-Allow-Methods", "GET, DELETE");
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
  const filePath = path.join(QUEUE_DIR, req.params.file);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`VibeScope queue server at http://localhost:${PORT}`);
});
