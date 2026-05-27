import { useState, useEffect } from "react";
import { Loader2, CheckCircle } from "lucide-react";
import { nanoid } from "nanoid";
import { useAppStore } from "../store/useAppStore";
import { getErrorsByProject, putError } from "../lib/db";
import type { ErrorItem } from "../types/index";

type Tab = "open" | "fixed" | "all";

async function translateError(
  raw: string
): Promise<{ translation: string; suggestion: string; relatedFiles: string[] }> {
  const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;
  if (!apiKey) {
    await new Promise((r) => setTimeout(r, 600));
    return {
      translation: "（未設定 VITE_OPENROUTER_API_KEY，無法翻譯）",
      suggestion: "請在 .env 加入 VITE_OPENROUTER_API_KEY。",
      relatedFiles: [],
    };
  }

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "mistralai/mistral-7b-instruct",
      messages: [
        {
          role: "system",
          content: `Given an error message, output ONLY JSON (no markdown):
{"translation":"explain in plain language (Traditional Chinese preferred)","suggestion":"how to fix it","relatedFiles":["file paths in error if any"]}`,
        },
        { role: "user", content: raw },
      ],
      response_format: { type: "json_object" },
    }),
  });
  const json = await res.json();
  return JSON.parse(json.choices[0].message.content);
}

export function ErrorRadarPage() {
  const { activeProjectId } = useAppStore();
  const [errors, setErrors] = useState<ErrorItem[]>([]);
  const [raw, setRaw] = useState("");
  const [translating, setTranslating] = useState(false);
  const [tab, setTab] = useState<Tab>("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeProjectId) return;
    getErrorsByProject(activeProjectId).then(setErrors);
  }, [activeProjectId]);

  async function handleTranslate() {
    if (!raw.trim() || !activeProjectId) return;
    setTranslating(true);
    try {
      const result = await translateError(raw);
      const error: ErrorItem = {
        id: nanoid(),
        projectId: activeProjectId,
        raw,
        translation: result.translation,
        suggestion: result.suggestion,
        relatedFiles: result.relatedFiles,
        status: "open",
        createdAt: new Date().toISOString(),
      };
      await putError(error);
      setErrors((es) => [error, ...es]);
      setRaw("");
      setSelectedId(error.id);
    } finally {
      setTranslating(false);
    }
  }

  async function handleMarkFixed(id: string) {
    const error = errors.find((e) => e.id === id);
    if (!error) return;
    const updated: ErrorItem = { ...error, status: "fixed", fixedAt: new Date().toISOString() };
    setErrors((es) => es.map((e) => (e.id === id ? updated : e)));
    await putError(updated);
  }

  const filteredErrors = errors.filter((e) => {
    if (tab === "open") return e.status === "open";
    if (tab === "fixed") return e.status === "fixed";
    return true;
  });
  const selected = errors.find((e) => e.id === selectedId);

  if (!activeProjectId) {
    return <div className="p-8 text-sm" style={{ color: "#71717a" }}>Select a project first.</div>;
  }

  return (
    <div className="p-8 h-full flex flex-col gap-6">
      {/* Paste area */}
      <div>
        <h1
          className="text-xl font-bold mb-4"
          style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
        >
          Error Radar
        </h1>
        <textarea
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="Paste error message, stack trace, or build log here..."
          className="w-full h-28 rounded-xl px-4 py-3 text-sm resize-none focus:outline-none"
          style={{
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.08)",
            color: "#e8e8e8",
            fontFamily: "JetBrains Mono, monospace",
          }}
        />
        <p className="text-xs mt-1 mb-2" style={{ color: "#3f3f46" }}>
          Stays on this machine. Goes to Claude via OpenRouter for translation only.
        </p>
        <button
          onClick={handleTranslate}
          disabled={translating || !raw.trim()}
          className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-40"
          style={{ background: "#00e5cc", color: "#000" }}
        >
          {translating && <Loader2 size={14} className="animate-spin" />}
          {translating ? "Translating..." : "Translate Error"}
        </button>
      </div>

      {/* Error list + detail */}
      <div className="flex gap-6 flex-1 min-h-0">
        {/* Left: list */}
        <div className="w-64 shrink-0 flex flex-col">
          <div className="flex gap-1 mb-3">
            {(["open", "fixed", "all"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className="px-3 py-1 rounded-lg text-xs capitalize"
                style={
                  tab === t
                    ? { background: "#00e5cc", color: "#000" }
                    : { background: "rgba(255,255,255,0.04)", color: "#71717a" }
                }
              >
                {t}
              </button>
            ))}
          </div>
          <div className="space-y-2 overflow-y-auto flex-1">
            {filteredErrors.map((e) => (
              <button
                key={e.id}
                onClick={() => setSelectedId(e.id)}
                className="w-full text-left rounded-xl p-3"
                style={{
                  background: selectedId === e.id ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.03)",
                  border: `1px solid ${selectedId === e.id ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.05)"}`,
                }}
              >
                <p
                  className="text-xs truncate mb-1"
                  style={{ color: "#e8e8e8", fontFamily: "JetBrains Mono, monospace" }}
                >
                  {e.raw.split("\n")[0].slice(0, 50)}
                </p>
                <span
                  className="text-xs"
                  style={{ color: e.status === "fixed" ? "#10b981" : "#ef4444" }}
                >
                  {e.status}
                </span>
              </button>
            ))}
            {filteredErrors.length === 0 && (
              <p className="text-xs text-center py-4" style={{ color: "#3f3f46" }}>
                No {tab} errors.
              </p>
            )}
          </div>
        </div>

        {/* Right: detail */}
        {selected ? (
          <div
            className="flex-1 rounded-2xl p-5 overflow-y-auto"
            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
          >
            <div className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: "#71717a" }}>
                Raw Error
              </p>
              <pre
                className="text-xs rounded-lg p-3 overflow-x-auto"
                style={{
                  background: "rgba(0,0,0,0.3)",
                  color: "#ef4444",
                  fontFamily: "JetBrains Mono, monospace",
                  whiteSpace: "pre-wrap",
                }}
              >
                {selected.raw}
              </pre>
            </div>
            {selected.translation && (
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: "#00e5cc" }}>
                  In Plain English
                </p>
                <p className="text-sm leading-relaxed" style={{ color: "#e8e8e8" }}>
                  {selected.translation}
                </p>
              </div>
            )}
            {selected.suggestion && (
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: "#71717a" }}>
                  Suggestion
                </p>
                <p className="text-sm leading-relaxed" style={{ color: "#e8e8e8" }}>
                  {selected.suggestion}
                </p>
              </div>
            )}
            {selected.relatedFiles && selected.relatedFiles.length > 0 && (
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: "#71717a" }}>
                  Related Files
                </p>
                <ul className="space-y-1">
                  {selected.relatedFiles.map((f) => (
                    <li key={f} className="text-xs" style={{ color: "#71717a", fontFamily: "JetBrains Mono, monospace" }}>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {selected.status === "open" && (
              <button
                onClick={() => handleMarkFixed(selected.id)}
                className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium"
                style={{
                  background: "rgba(16,185,129,0.15)",
                  color: "#10b981",
                  border: "1px solid rgba(16,185,129,0.3)",
                }}
              >
                <CheckCircle size={14} />
                Mark as Fixed
              </button>
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-sm" style={{ color: "#3f3f46" }}>Select an error to see details.</p>
          </div>
        )}
      </div>
    </div>
  );
}
