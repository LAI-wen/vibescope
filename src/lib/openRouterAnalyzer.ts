import type { AnalysisResult } from "../types/session";

const SYSTEM_PROMPT = `You are a vibe coding session analyzer. Given a user's prompt, AI response, and git diff, output a JSON object with this exact shape:

{
  "summary": "string — one paragraph summarizing what changed and why",
  "changedFiles": [
    { "path": "string", "changeType": "created|modified|deleted", "riskLevel": "low|medium|high" }
  ],
  "risks": [
    { "title": "string", "severity": "low|medium|high", "reason": "string — explain WHY this is risky in plain language for a beginner" }
  ],
  "nextSteps": [
    { "id": "1", "text": "string", "done": false }
  ]
}

Output ONLY valid JSON. No markdown fences, no explanation outside the JSON.`;

export async function analyzeSession(data: {
  prompt: string;
  aiResponse: string;
  diff: string;
}): Promise<AnalysisResult> {
  const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("Missing VITE_OPENROUTER_API_KEY");

  const userContent = [
    `Prompt:\n${data.prompt}`,
    `AI Response:\n${data.aiResponse}`,
    `Git Diff / Errors:\n${data.diff}`,
  ].join("\n\n---\n\n");

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://vibescope.app",
      "X-Title": "VibeScope",
    },
    body: JSON.stringify({
      model: "mistralai/mistral-7b-instruct",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OpenRouter error ${res.status}: ${text}`);
  }

  const json = await res.json();
  const raw = JSON.parse(json.choices[0].message.content) as AnalysisResult;

  return {
    ...raw,
    nextSteps: (raw.nextSteps ?? []).map((step, i) => ({
      ...step,
      id: String(i + 1),
      done: false,
    })),
  };
}
