import { useState, useEffect } from "react";
import { nanoid } from "nanoid";
import { useAppStore } from "../store/useAppStore";
import { getErrorsByProject, putError } from "../lib/db";
import type { ErrorItem } from "../types/index";
import Icons from "../components/ui/Icons";

type Tab = "open" | "fixed" | "ignored" | "all";

function statusColor(status: ErrorItem["status"]): string {
  if (status === "fixed") return "var(--green)";
  if (status === "ignored") return "var(--text-faint)";
  return "var(--red)";
}

async function doTranslateError(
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
  if (!res.ok) throw new Error(`OpenRouter error ${res.status}`);
  const json = await res.json();
  const content = json?.choices?.[0]?.message?.content;
  if (!content) throw new Error("Empty response from model");
  try {
    return JSON.parse(content);
  } catch {
    throw new Error("Model returned non-JSON response — try again");
  }
}

export function ErrorRadarPage() {
  const { activeProjectId } = useAppStore();
  const [errors, setErrors] = useState<ErrorItem[]>([]);
  const [raw, setRaw] = useState("");
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("open");
  const [timeFilter, setTimeFilter] = useState<"all" | "7d">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeProjectId) return;
    let cancelled = false;
    getErrorsByProject(activeProjectId).then((errs) => { if (!cancelled) setErrors(errs); });
    return () => { cancelled = true; };
  }, [activeProjectId]);

  async function handleTranslate() {
    if (!raw.trim() || !activeProjectId) return;
    setTranslating(true);
    setTranslateError(null);
    try {
      const result = await doTranslateError(raw);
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
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : "Translation failed — check your API key or network.");
    } finally {
      setTranslating(false);
    }
  }

  async function handleMarkFixed(id: string) {
    const error = errors.find((e) => e.id === id);
    if (!error) return;
    const updated: ErrorItem = { ...error, status: "fixed", fixedAt: new Date().toISOString() };
    setErrors((es) => es.map((e) => (e.id === id ? updated : e)));
    try {
      await putError(updated);
    } catch {
      setErrors((es) => es.map((e) => (e.id === id ? error : e)));
    }
  }

  async function handleIgnore(id: string) {
    const error = errors.find((e) => e.id === id);
    if (!error) return;
    const updated: ErrorItem = { ...error, status: "ignored" };
    setErrors((es) => es.map((e) => (e.id === id ? updated : e)));
    try {
      await putError(updated);
    } catch {
      setErrors((es) => es.map((e) => (e.id === id ? error : e)));
    }
  }

  const SEVEN_DAYS_MS = 7 * 86_400_000;
  const filteredErrors = errors.filter((e) => {
    if (timeFilter === "7d" && Date.now() - new Date(e.createdAt).getTime() > SEVEN_DAYS_MS) return false;
    if (tab === "open") return e.status === "open";
    if (tab === "fixed") return e.status === "fixed";
    if (tab === "ignored") return e.status === "ignored";
    return true;
  });

  const openCount = errors.filter((e) => e.status === "open").length;
  const fixedCount = errors.filter((e) => e.status === "fixed").length;
  const ignoredCount = errors.filter((e) => e.status === "ignored").length;
  const selected = errors.find((e) => e.id === selectedId);

  if (!activeProjectId) {
    return (
      <div className="page">
        <div style={{ padding: "32px 24px", fontSize: 13, color: "var(--text-faint)" }}>
          Select a project first.
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-h">
        <div>
          <div className="sub">Error Radar</div>
          <div className="title">Errors</div>
        </div>
        <div className="page-h-actions">
          <button
            className="btn"
            data-variant={timeFilter === "7d" ? "primary" : "ghost"}
            onClick={() => setTimeFilter(timeFilter === "7d" ? "all" : "7d")}
          >
            Last 7 days
          </button>
        </div>
      </div>

      {/* Paste area */}
      <div className="er-paste">
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-dim)" }}>
          <Icons.Lightbulb size={13} />
          <span>Paste any error message to translate it into plain English and get a suggested fix.</span>
        </div>
        <textarea
          className="er-paste-textarea"
          placeholder="Paste an error from your terminal, browser console, or test output…"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
        />
        {translateError && (
          <div style={{ fontSize: 11.5, color: "var(--red)", marginTop: 4 }}>
            {translateError}
          </div>
        )}
        <div className="er-paste-row">
          <span className="hint">
            Runs through <code style={{ fontFamily: "var(--font-mono)" }}>claude --print</code> locally via OpenRouter. Stays on this machine.
          </span>
          <span style={{ flex: 1 }}></span>
          <button className="btn" data-variant="ghost" onClick={() => setRaw("")}>Clear</button>
          <button
            className="btn"
            data-variant="primary"
            onClick={handleTranslate}
            disabled={translating || !raw.trim()}
          >
            {translating ? (
              <><span className="sb-spin" style={{ width: 10, height: 10 }}></span> Translating…</>
            ) : (
              <><Icons.Sparkle size={12} /> Translate</>
            )}
          </button>
        </div>
      </div>

      {/* Tabs + list + detail */}
      <div className="er-grid">
        <div className="er-list">
          <div className="er-tabs">
            {(
              [
                ["open", "Open", openCount],
                ["fixed", "Fixed", fixedCount],
                ["ignored", "Ignored", ignoredCount],
                ["all", "All", errors.length],
              ] as [Tab, string, number][]
            ).map(([k, label, n]) => (
              <button
                key={k}
                className="er-tab"
                data-active={String(tab === k)}
                onClick={() => { setTab(k); setSelectedId(null); }}
              >
                {label} <span className="num">{n}</span>
              </button>
            ))}
          </div>

          {filteredErrors.map((e) => (
            <div
              key={e.id}
              className={"er-error-card" + (selectedId === e.id ? " er-error-card-active" : "")}
              onClick={() => setSelectedId(e.id)}
            >
              <div className="er-error-card-raw">{e.raw.split("\n")[0].slice(0, 60)}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 500,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: statusColor(e.status),
                  }}
                >
                  {e.status}
                </span>
                <span style={{ fontSize: 10, color: "var(--text-faint)" }}>
                  {new Date(e.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          ))}

          {filteredErrors.length === 0 && (
            <div
              style={{
                padding: "24px 12px",
                textAlign: "center",
                fontSize: 12,
                color: "var(--text-faint)",
              }}
            >
              No {tab} errors.
            </div>
          )}
        </div>

        {/* Detail panel */}
        {selected ? (
          <div className="er-detail">
            <div className="er-error-header">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, color: "var(--text-mute)", marginBottom: 4 }}>
                  {new Date(selected.createdAt).toLocaleString()}
                </div>
                <div
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: 11,
                    color: "var(--text-dim)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {selected.raw.split("\n")[0]}
                </div>
              </div>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 500,
                  textTransform: "uppercase",
                  color: statusColor(selected.status),
                }}
              >
                {selected.status}
              </span>
            </div>

            <div className="er-error-section">
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  color: "var(--text-mute)",
                  marginBottom: 6,
                }}
              >
                Raw Error
              </div>
              <pre className="er-error-raw">{selected.raw}</pre>
            </div>

            {selected.translation && (
              <div className="er-error-section">
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--accent)",
                    marginBottom: 6,
                  }}
                >
                  In plain English
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text)" }}>
                  {selected.translation}
                </div>
              </div>
            )}

            {selected.suggestion && (
              <div className="er-error-section">
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--text-mute)",
                    marginBottom: 6,
                  }}
                >
                  Suggestion
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.6, color: "var(--text)" }}>
                  {selected.suggestion}
                </div>
              </div>
            )}

            {selected.relatedFiles && selected.relatedFiles.length > 0 && (
              <div className="er-error-section">
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "var(--text-mute)",
                    marginBottom: 6,
                  }}
                >
                  Related files
                </div>
                {selected.relatedFiles.map((f, i) => (
                  <div
                    key={i}
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 11,
                      color: "var(--text-dim)",
                      marginBottom: 2,
                    }}
                  >
                    {f}
                  </div>
                ))}
              </div>
            )}

            {selected.status === "open" && (
              <div className="er-actions">
                <button
                  className="btn"
                  data-variant="ghost"
                  onClick={() => handleIgnore(selected.id)}
                >
                  Ignore
                </button>
                <button
                  className="btn"
                  data-variant="primary"
                  onClick={() => handleMarkFixed(selected.id)}
                >
                  <Icons.Check size={12} /> Mark as Fixed
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="er-detail er-detail-empty">
            <Icons.AlertTri size={20} stroke="var(--text-faint)" />
            <span>Select an error to see details.</span>
          </div>
        )}
      </div>
    </div>
  );
}
