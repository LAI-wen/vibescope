# VibeScope MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single-page AI coding session dashboard that takes a prompt, AI response, and git diff as input and produces a visual summary with changed files, risk notes, and next steps.

**Architecture:** React SPA with Zustand for state, mock analyzer first (replaced by OpenRouter in Task 8), all UI rendered client-side with no backend. Sessions are persisted in localStorage via Zustand persist middleware. Pages are managed by a simple string-based router (no react-router needed for MVP).

**Tech Stack:** React 19, Vite 6, TypeScript, Tailwind CSS v4, Framer Motion, Zustand, Lucide React, OpenRouter API (mocked first)

---

## File Map

| File | Responsibility |
|------|---------------|
| `src/types/session.ts` | All shared TypeScript types |
| `src/store/useSessionStore.ts` | Zustand store with localStorage persistence |
| `src/lib/mockAnalyzer.ts` | Fake analyzer returning hardcoded JSON |
| `src/lib/openRouterAnalyzer.ts` | Real OpenRouter API call |
| `src/lib/cn.ts` | Tailwind class merge utility |
| `src/components/layout/AppShell.tsx` | Root layout: sidebar + main content area |
| `src/components/layout/Sidebar.tsx` | Left nav with session list |
| `src/components/ui/Card.tsx` | Reusable dark card wrapper |
| `src/components/ui/Badge.tsx` | Risk level / status badge |
| `src/components/session/SessionInputForm.tsx` | Three textarea form + Analyze button |
| `src/components/session/SessionCard.tsx` | Compact session list item for sidebar |
| `src/components/dashboard/SummaryCard.tsx` | Displays session summary text |
| `src/components/dashboard/ChangedFilesCard.tsx` | List of changed files with icons |
| `src/components/dashboard/RisksCard.tsx` | Risk list with severity badges |
| `src/components/dashboard/NextStepsCard.tsx` | Checklist of next steps with toggle |
| `src/pages/NewSessionPage.tsx` | Page containing SessionInputForm |
| `src/pages/SessionDetailPage.tsx` | Page containing all four dashboard cards |
| `src/App.tsx` | Root: AppShell + page routing by Zustand `currentView` |
| `src/main.tsx` | React mount |
| `src/index.css` | Tailwind import + base styles |
| `vite.config.ts` | Vite + Tailwind v4 plugin |
| `package.json` | All dependencies |

---

## Task 1: Project Scaffolding

**Files:**
- Create: `vibescope/` (Vite project root)
- Create: `vite.config.ts`
- Create: `src/index.css`
- Create: `src/main.tsx`

- [ ] **Step 1: Scaffold Vite project**

```bash
cd /Users/wen/Documents/Development/active-projects
npm create vite@latest vibescope -- --template react-ts
cd vibescope
npm install
```

Expected: `node_modules/` created, `npm run dev` works at localhost:5173.

- [ ] **Step 2: Install all dependencies at once**

```bash
npm install framer-motion lucide-react zustand
npm install @tailwindcss/vite tailwindcss
npm install clsx tailwind-merge
```

- [ ] **Step 3: Replace `vite.config.ts`**

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

- [ ] **Step 4: Replace `src/index.css`**

```css
@import "tailwindcss";

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #080808;
  color: #f0f0f0;
  font-family: "Inter", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}

::-webkit-scrollbar {
  width: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: #333;
  border-radius: 3px;
}
```

- [ ] **Step 5: Replace `src/main.tsx`**

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

- [ ] **Step 6: Run dev server and verify blank page loads**

```bash
npm run dev
```

Expected: Browser shows blank dark page at localhost:5173 with no console errors.

- [ ] **Step 7: Commit**

```bash
git init
git add .
git commit -m "feat: scaffold Vite + React + Tailwind v4 project"
```

---

## Task 2: Types & Store

**Files:**
- Create: `src/types/session.ts`
- Create: `src/lib/cn.ts`
- Create: `src/store/useSessionStore.ts`

- [ ] **Step 1: Create `src/types/session.ts`**

```ts
export type RiskLevel = "low" | "medium" | "high";
export type SessionStatus = "analyzing" | "done" | "error";

export type ChangedFile = {
  path: string;
  changeType: "created" | "modified" | "deleted";
  riskLevel: RiskLevel;
};

export type RiskItem = {
  title: string;
  severity: RiskLevel;
  reason: string;
};

export type NextStep = {
  id: string;
  text: string;
  done: boolean;
};

export type AnalysisResult = {
  summary: string;
  changedFiles: ChangedFile[];
  risks: RiskItem[];
  nextSteps: NextStep[];
};

export type Session = {
  id: string;
  title: string;
  prompt: string;
  aiResponse: string;
  diff: string;
  status: SessionStatus;
  result?: AnalysisResult;
  createdAt: string;
};

export type AppView = "new-session" | "session-detail";
```

- [ ] **Step 2: Create `src/lib/cn.ts`**

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

- [ ] **Step 3: Create `src/store/useSessionStore.ts`**

```ts
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Session, AppView, AnalysisResult } from "../types/session";

type SessionStore = {
  sessions: Session[];
  currentView: AppView;
  selectedSessionId: string | null;

  addSession: (session: Session) => void;
  updateSession: (id: string, patch: Partial<Session>) => void;
  setCurrentView: (view: AppView) => void;
  setSelectedSessionId: (id: string | null) => void;
  setSessionResult: (id: string, result: AnalysisResult) => void;
  toggleNextStep: (sessionId: string, stepId: string) => void;
};

export const useSessionStore = create<SessionStore>()(
  persist(
    (set) => ({
      sessions: [],
      currentView: "new-session",
      selectedSessionId: null,

      addSession: (session) =>
        set((state) => ({ sessions: [session, ...state.sessions] })),

      updateSession: (id, patch) =>
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === id ? { ...s, ...patch } : s
          ),
        })),

      setCurrentView: (view) => set({ currentView: view }),

      setSelectedSessionId: (id) => set({ selectedSessionId: id }),

      setSessionResult: (id, result) =>
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === id ? { ...s, result, status: "done" } : s
          ),
        })),

      toggleNextStep: (sessionId, stepId) =>
        set((state) => ({
          sessions: state.sessions.map((s) => {
            if (s.id !== sessionId || !s.result) return s;
            return {
              ...s,
              result: {
                ...s.result,
                nextSteps: s.result.nextSteps.map((step) =>
                  step.id === stepId ? { ...step, done: !step.done } : step
                ),
              },
            };
          }),
        })),
    }),
    { name: "vibescope-sessions" }
  )
);
```

- [ ] **Step 4: Commit**

```bash
git add src/types/session.ts src/lib/cn.ts src/store/useSessionStore.ts
git commit -m "feat: add session types, cn utility, and zustand store"
```

---

## Task 3: Mock Analyzer

**Files:**
- Create: `src/lib/mockAnalyzer.ts`

- [ ] **Step 1: Create `src/lib/mockAnalyzer.ts`**

```ts
import type { AnalysisResult } from "../types/session";

export async function mockAnalyzeSession(_data: {
  prompt: string;
  aiResponse: string;
  diff: string;
}): Promise<AnalysisResult> {
  // Simulate network delay
  await new Promise((r) => setTimeout(r, 1200));

  return {
    summary:
      "新增雙欄 Layout Block，支援巢狀拖曳功能。修改了全域的 drag/drop handler 以允許 column 內的子元件互相移動，同時防止 layout block 拖入自身產生遞迴結構。",
    changedFiles: [
      {
        path: "src/components/LayoutBlock.jsx",
        changeType: "created",
        riskLevel: "medium",
      },
      {
        path: "src/App.jsx",
        changeType: "modified",
        riskLevel: "high",
      },
      {
        path: "src/components/BaseBlock.jsx",
        changeType: "modified",
        riskLevel: "low",
      },
      {
        path: "src/styles.css",
        changeType: "modified",
        riskLevel: "low",
      },
    ],
    risks: [
      {
        title: "可能發生 infinite nesting",
        severity: "high",
        reason:
          "若 layout block 可拖入自己的 column，資料結構會產生遞迴，導致 render loop。",
      },
      {
        title: "drag/drop state 同步問題",
        severity: "medium",
        reason:
          "多個 column 共享 global drag handler，快速連續拖曳可能導致 state 不一致。",
      },
    ],
    nextSteps: [
      { id: "1", text: "測試 layout block 無法拖入自身的 column", done: false },
      { id: "2", text: "測試 Timer block 能從 column 拖回 top-level canvas", done: false },
      { id: "3", text: "補上 empty column placeholder UI", done: false },
      { id: "4", text: "補上 mobile RWD 樣式", done: false },
      { id: "5", text: "commit 目前版本並建立 feature branch", done: false },
    ],
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/mockAnalyzer.ts
git commit -m "feat: add mock analyzer with realistic dummy data"
```

---

## Task 4: UI Primitives (Card, Badge)

**Files:**
- Create: `src/components/ui/Card.tsx`
- Create: `src/components/ui/Badge.tsx`

- [ ] **Step 1: Create `src/components/ui/Card.tsx`**

```tsx
import { cn } from "../../lib/cn";

type CardProps = {
  children: React.ReactNode;
  className?: string;
};

export function Card({ children, className }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-white/8 bg-white/4 p-6 backdrop-blur-sm",
        className
      )}
    >
      {children}
    </div>
  );
}
```

- [ ] **Step 2: Create `src/components/ui/Badge.tsx`**

```tsx
import { cn } from "../../lib/cn";
import type { RiskLevel } from "../../types/session";

type BadgeProps = {
  level: RiskLevel;
  label?: string;
};

const levelConfig: Record<RiskLevel, { color: string; defaultLabel: string }> = {
  low: { color: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30", defaultLabel: "Low" },
  medium: { color: "bg-amber-500/15 text-amber-400 border-amber-500/30", defaultLabel: "Medium" },
  high: { color: "bg-red-500/15 text-red-400 border-red-500/30", defaultLabel: "High" },
};

export function Badge({ level, label }: BadgeProps) {
  const { color, defaultLabel } = levelConfig[level];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
        color
      )}
    >
      {label ?? defaultLabel}
    </span>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/components/ui/
git commit -m "feat: add Card and Badge UI primitives"
```

---

## Task 5: Dashboard Cards

**Files:**
- Create: `src/components/dashboard/SummaryCard.tsx`
- Create: `src/components/dashboard/ChangedFilesCard.tsx`
- Create: `src/components/dashboard/RisksCard.tsx`
- Create: `src/components/dashboard/NextStepsCard.tsx`

- [ ] **Step 1: Create `src/components/dashboard/SummaryCard.tsx`**

```tsx
import { Sparkles } from "lucide-react";
import { Card } from "../ui/Card";

type SummaryCardProps = {
  summary: string;
};

export function SummaryCard({ summary }: SummaryCardProps) {
  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <Sparkles size={16} className="text-violet-400" />
        <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-400">
          Summary
        </h2>
      </div>
      <p className="text-zinc-100 leading-relaxed">{summary}</p>
    </Card>
  );
}
```

- [ ] **Step 2: Create `src/components/dashboard/ChangedFilesCard.tsx`**

```tsx
import { FilePlus, FilePen, FileX } from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import type { ChangedFile } from "../../types/session";

const changeIcon = {
  created: <FilePlus size={14} className="text-emerald-400" />,
  modified: <FilePen size={14} className="text-amber-400" />,
  deleted: <FileX size={14} className="text-red-400" />,
};

type ChangedFilesCardProps = {
  files: ChangedFile[];
};

export function ChangedFilesCard({ files }: ChangedFilesCardProps) {
  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <FilePen size={16} className="text-amber-400" />
        <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-400">
          Changed Files
        </h2>
        <span className="ml-auto text-xs text-zinc-500">{files.length} files</span>
      </div>
      <ul className="space-y-2">
        {files.map((file) => (
          <li
            key={file.path}
            className="flex items-center justify-between gap-3 rounded-lg bg-white/3 px-3 py-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              {changeIcon[file.changeType]}
              <span className="font-mono text-xs text-zinc-300 truncate">
                {file.path}
              </span>
            </div>
            <Badge level={file.riskLevel} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
```

- [ ] **Step 3: Create `src/components/dashboard/RisksCard.tsx`**

```tsx
import { ShieldAlert } from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import type { RiskItem } from "../../types/session";

type RisksCardProps = {
  risks: RiskItem[];
};

export function RisksCard({ risks }: RisksCardProps) {
  if (risks.length === 0) {
    return (
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <ShieldAlert size={16} className="text-emerald-400" />
          <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-400">
            Risk Radar
          </h2>
        </div>
        <p className="text-zinc-500 text-sm">No risks detected.</p>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <ShieldAlert size={16} className="text-red-400" />
        <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-400">
          Risk Radar
        </h2>
        <span className="ml-auto text-xs text-zinc-500">{risks.length} risks</span>
      </div>
      <ul className="space-y-3">
        {risks.map((risk, i) => (
          <li key={i} className="rounded-lg border border-white/6 bg-white/3 p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-zinc-200">{risk.title}</span>
              <Badge level={risk.severity} />
            </div>
            <p className="text-xs text-zinc-500 leading-relaxed">{risk.reason}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
```

- [ ] **Step 4: Create `src/components/dashboard/NextStepsCard.tsx`**

```tsx
import { CheckSquare, Square, ListChecks } from "lucide-react";
import { Card } from "../ui/Card";
import type { NextStep } from "../../types/session";

type NextStepsCardProps = {
  steps: NextStep[];
  sessionId: string;
  onToggle: (sessionId: string, stepId: string) => void;
};

export function NextStepsCard({ steps, sessionId, onToggle }: NextStepsCardProps) {
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <ListChecks size={16} className="text-sky-400" />
        <h2 className="text-sm font-semibold uppercase tracking-widest text-zinc-400">
          Next Steps
        </h2>
        <span className="ml-auto text-xs text-zinc-500">
          {doneCount}/{steps.length}
        </span>
      </div>
      <ul className="space-y-2">
        {steps.map((step) => (
          <li
            key={step.id}
            className="flex items-start gap-3 cursor-pointer group"
            onClick={() => onToggle(sessionId, step.id)}
          >
            <span className="mt-0.5 shrink-0 text-zinc-400 group-hover:text-sky-400 transition-colors">
              {step.done ? (
                <CheckSquare size={16} className="text-sky-400" />
              ) : (
                <Square size={16} />
              )}
            </span>
            <span
              className={`text-sm leading-relaxed transition-colors ${
                step.done ? "line-through text-zinc-600" : "text-zinc-300"
              }`}
            >
              {step.text}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
```

- [ ] **Step 5: Commit**

```bash
git add src/components/dashboard/
git commit -m "feat: add all four dashboard cards (summary, files, risks, next steps)"
```

---

## Task 6: Session Input Form

**Files:**
- Create: `src/components/session/SessionInputForm.tsx`

- [ ] **Step 1: Create `src/components/session/SessionInputForm.tsx`**

```tsx
import { useState } from "react";
import { motion } from "framer-motion";
import { Loader2, Zap } from "lucide-react";
import { cn } from "../../lib/cn";

type SessionInputFormProps = {
  onAnalyze: (data: {
    prompt: string;
    aiResponse: string;
    diff: string;
  }) => Promise<void>;
};

type Field = {
  key: "prompt" | "aiResponse" | "diff";
  label: string;
  placeholder: string;
};

const fields: Field[] = [
  {
    key: "prompt",
    label: "Your Prompt",
    placeholder: "請幫我新增雙欄 layout block，支援巢狀拖曳...",
  },
  {
    key: "aiResponse",
    label: "AI Response",
    placeholder: "I'll add LayoutBlock.jsx and modify the drag handler...",
  },
  {
    key: "diff",
    label: "Git Diff / Error Log",
    placeholder: "Paste git diff output, console errors, or build errors here...",
  },
];

export function SessionInputForm({ onAnalyze }: SessionInputFormProps) {
  const [values, setValues] = useState({ prompt: "", aiResponse: "", diff: "" });
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.prompt.trim()) return;
    setLoading(true);
    try {
      await onAnalyze(values);
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.form
      onSubmit={handleSubmit}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-4 max-w-2xl mx-auto"
    >
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-zinc-100">New Session</h1>
        <p className="text-zinc-500 text-sm mt-1">
          Paste your prompt, AI response, and diff to get an analysis.
        </p>
      </div>

      {fields.map((field) => (
        <div key={field.key} className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
            {field.label}
          </label>
          <textarea
            value={values[field.key]}
            onChange={(e) =>
              setValues((v) => ({ ...v, [field.key]: e.target.value }))
            }
            placeholder={field.placeholder}
            className={cn(
              "w-full h-32 rounded-xl bg-white/4 border border-white/8",
              "px-4 py-3 text-sm text-zinc-200 placeholder:text-zinc-600",
              "focus:outline-none focus:border-white/20 focus:bg-white/6",
              "resize-none transition-colors font-mono"
            )}
          />
        </div>
      ))}

      <button
        type="submit"
        disabled={loading || !values.prompt.trim()}
        className={cn(
          "w-full flex items-center justify-center gap-2",
          "rounded-xl px-6 py-3 text-sm font-semibold",
          "bg-white text-black transition-all",
          "hover:bg-zinc-100 active:scale-98",
          "disabled:opacity-40 disabled:cursor-not-allowed disabled:scale-100"
        )}
      >
        {loading ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            Analyzing...
          </>
        ) : (
          <>
            <Zap size={16} />
            Analyze Session
          </>
        )}
      </button>
    </motion.form>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/session/SessionInputForm.tsx
git commit -m "feat: add session input form with loading state"
```

---

## Task 7: Session Card (Sidebar Item)

**Files:**
- Create: `src/components/session/SessionCard.tsx`

- [ ] **Step 1: Create `src/components/session/SessionCard.tsx`**

```tsx
import { Clock, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { cn } from "../../lib/cn";
import type { Session } from "../../types/session";

type SessionCardProps = {
  session: Session;
  isSelected: boolean;
  onClick: () => void;
};

const statusIcon: Record<Session["status"], React.ReactNode> = {
  analyzing: <Loader2 size={12} className="animate-spin text-zinc-400" />,
  done: <CheckCircle size={12} className="text-emerald-400" />,
  error: <AlertCircle size={12} className="text-red-400" />,
};

export function SessionCard({ session, isSelected, onClick }: SessionCardProps) {
  const date = new Date(session.createdAt);
  const timeStr = date.toLocaleTimeString("zh-TW", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left rounded-xl px-3 py-2.5 transition-all",
        "border border-transparent",
        isSelected
          ? "bg-white/8 border-white/12"
          : "hover:bg-white/4"
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <span className="text-sm font-medium text-zinc-200 truncate">
          {session.title}
        </span>
        {statusIcon[session.status]}
      </div>
      <div className="flex items-center gap-1.5 text-xs text-zinc-600">
        <Clock size={10} />
        {timeStr}
        {session.result && (
          <>
            <span>·</span>
            <span>{session.result.changedFiles.length} files</span>
          </>
        )}
      </div>
    </button>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/session/SessionCard.tsx
git commit -m "feat: add session card for sidebar"
```

---

## Task 8: Pages

**Files:**
- Create: `src/pages/NewSessionPage.tsx`
- Create: `src/pages/SessionDetailPage.tsx`

- [ ] **Step 1: Create `src/pages/NewSessionPage.tsx`**

```tsx
import { nanoid } from "nanoid";
import { SessionInputForm } from "../components/session/SessionInputForm";
import { mockAnalyzeSession } from "../lib/mockAnalyzer";
import { useSessionStore } from "../store/useSessionStore";
import type { Session } from "../types/session";

export function NewSessionPage() {
  const { addSession, setSessionResult, setCurrentView, setSelectedSessionId } =
    useSessionStore();

  async function handleAnalyze(data: {
    prompt: string;
    aiResponse: string;
    diff: string;
  }) {
    const id = nanoid();
    const titleLine = data.prompt.split("\n")[0].trim().slice(0, 60);

    const session: Session = {
      id,
      title: titleLine || "Untitled Session",
      prompt: data.prompt,
      aiResponse: data.aiResponse,
      diff: data.diff,
      status: "analyzing",
      createdAt: new Date().toISOString(),
    };

    addSession(session);
    setSelectedSessionId(id);
    setCurrentView("session-detail");

    const result = await mockAnalyzeSession(data);
    setSessionResult(id, result);
  }

  return (
    <div className="p-8">
      <SessionInputForm onAnalyze={handleAnalyze} />
    </div>
  );
}
```

- [ ] **Step 2: Install nanoid**

```bash
npm install nanoid
```

- [ ] **Step 3: Create `src/pages/SessionDetailPage.tsx`**

```tsx
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { SummaryCard } from "../components/dashboard/SummaryCard";
import { ChangedFilesCard } from "../components/dashboard/ChangedFilesCard";
import { RisksCard } from "../components/dashboard/RisksCard";
import { NextStepsCard } from "../components/dashboard/NextStepsCard";
import { useSessionStore } from "../store/useSessionStore";

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
};

const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0 },
};

export function SessionDetailPage() {
  const { sessions, selectedSessionId, toggleNextStep } = useSessionStore();
  const session = sessions.find((s) => s.id === selectedSessionId);

  if (!session) {
    return (
      <div className="p-8 text-zinc-600 text-sm">Session not found.</div>
    );
  }

  if (session.status === "analyzing" || !session.result) {
    return (
      <div className="p-8 flex items-center gap-3 text-zinc-400">
        <Loader2 size={20} className="animate-spin" />
        <span>Analyzing your session...</span>
      </div>
    );
  }

  const { result } = session;

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-zinc-100 truncate">
          {session.title}
        </h1>
        <p className="text-xs text-zinc-600 mt-1">
          {new Date(session.createdAt).toLocaleString("zh-TW")}
        </p>
      </div>

      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="grid gap-4 lg:grid-cols-2"
      >
        <motion.div variants={item} className="lg:col-span-2">
          <SummaryCard summary={result.summary} />
        </motion.div>
        <motion.div variants={item}>
          <ChangedFilesCard files={result.changedFiles} />
        </motion.div>
        <motion.div variants={item}>
          <RisksCard risks={result.risks} />
        </motion.div>
        <motion.div variants={item} className="lg:col-span-2">
          <NextStepsCard
            steps={result.nextSteps}
            sessionId={session.id}
            onToggle={toggleNextStep}
          />
        </motion.div>
      </motion.div>
    </div>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add src/pages/ package.json package-lock.json
git commit -m "feat: add NewSessionPage and SessionDetailPage"
```

---

## Task 9: Layout (Sidebar + AppShell)

**Files:**
- Create: `src/components/layout/Sidebar.tsx`
- Create: `src/components/layout/AppShell.tsx`

- [ ] **Step 1: Create `src/components/layout/Sidebar.tsx`**

```tsx
import { Plus, Activity } from "lucide-react";
import { SessionCard } from "../session/SessionCard";
import { useSessionStore } from "../../store/useSessionStore";
import { cn } from "../../lib/cn";

export function Sidebar() {
  const {
    sessions,
    currentView,
    selectedSessionId,
    setCurrentView,
    setSelectedSessionId,
  } = useSessionStore();

  function handleNewSession() {
    setCurrentView("new-session");
    setSelectedSessionId(null);
  }

  function handleSelectSession(id: string) {
    setSelectedSessionId(id);
    setCurrentView("session-detail");
  }

  return (
    <aside className="w-60 shrink-0 flex flex-col border-r border-white/6 bg-white/2 h-screen">
      <div className="p-4 border-b border-white/6">
        <div className="flex items-center gap-2 mb-4">
          <Activity size={18} className="text-violet-400" />
          <span className="font-bold text-zinc-100 tracking-tight">VibeScope</span>
        </div>
        <button
          onClick={handleNewSession}
          className={cn(
            "w-full flex items-center justify-center gap-2",
            "rounded-xl border border-white/10 px-3 py-2",
            "text-xs font-medium text-zinc-400",
            "hover:bg-white/6 hover:text-zinc-200 transition-all",
            currentView === "new-session" && "bg-white/6 text-zinc-200 border-white/15"
          )}
        >
          <Plus size={14} />
          New Session
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {sessions.length === 0 && (
          <p className="text-xs text-zinc-600 px-2 py-4 text-center">
            No sessions yet.
          </p>
        )}
        {sessions.map((session) => (
          <SessionCard
            key={session.id}
            session={session}
            isSelected={
              currentView === "session-detail" &&
              selectedSessionId === session.id
            }
            onClick={() => handleSelectSession(session.id)}
          />
        ))}
      </div>
    </aside>
  );
}
```

- [ ] **Step 2: Create `src/components/layout/AppShell.tsx`**

```tsx
import { Sidebar } from "./Sidebar";
import { useSessionStore } from "../../store/useSessionStore";
import { NewSessionPage } from "../../pages/NewSessionPage";
import { SessionDetailPage } from "../../pages/SessionDetailPage";

export function AppShell() {
  const { currentView } = useSessionStore();

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">
        {currentView === "new-session" && <NewSessionPage />}
        {currentView === "session-detail" && <SessionDetailPage />}
      </main>
    </div>
  );
}
```

- [ ] **Step 3: Commit**

```bash
git add src/components/layout/
git commit -m "feat: add sidebar and app shell layout"
```

---

## Task 10: Wire App.tsx & Test Full Flow

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Replace `src/App.tsx`**

```tsx
import { AppShell } from "./components/layout/AppShell";

export default function App() {
  return <AppShell />;
}
```

- [ ] **Step 2: Run dev server**

```bash
npm run dev
```

- [ ] **Step 3: Manual verification checklist**

Open browser at localhost:5173 and verify:

- [ ] Sidebar shows "VibeScope" logo + "New Session" button
- [ ] Clicking "New Session" shows three textareas + Analyze button
- [ ] Button is disabled when prompt textarea is empty
- [ ] Typing in prompt enables the button
- [ ] Clicking "Analyze Session" adds session to sidebar with spinning indicator, navigates to detail page
- [ ] After ~1.2s the analysis cards appear with stagger animation
- [ ] Summary card shows text
- [ ] Changed Files shows 4 files with correct icons (green/amber/red) and badges
- [ ] Risk Radar shows 2 risk items with severity badges
- [ ] Next Steps shows 5 checkboxes, clicking toggles done state
- [ ] Clicking "New Session" in sidebar resets to form
- [ ] Sessions persist across page refresh (localStorage)

- [ ] **Step 4: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: Zero errors.

- [ ] **Step 5: Commit**

```bash
git add src/App.tsx
git commit -m "feat: wire AppShell into App, complete MVP flow"
```

---

## Task 11: OpenRouter Real Analyzer (Opt-in)

**Files:**
- Create: `src/lib/openRouterAnalyzer.ts`
- Create: `.env.example`
- Modify: `src/pages/NewSessionPage.tsx` (swap analyzer)

- [ ] **Step 1: Create `.env.example`**

```bash
VITE_OPENROUTER_API_KEY=sk-or-...
```

- [ ] **Step 2: Create `src/lib/openRouterAnalyzer.ts`**

```ts
import type { AnalysisResult } from "../types/session";

const SYSTEM_PROMPT = `You are a vibe coding session analyzer. Given a user's prompt, AI response, and git diff, output a JSON object with this exact shape:

{
  "summary": "string — one paragraph summarizing what changed and why",
  "changedFiles": [
    { "path": "string", "changeType": "created|modified|deleted", "riskLevel": "low|medium|high" }
  ],
  "risks": [
    { "title": "string", "severity": "low|medium|high", "reason": "string — explain WHY this is risky in plain language" }
  ],
  "nextSteps": [
    { "id": "1", "text": "string", "done": false }
  ]
}

Output ONLY valid JSON. No markdown, no explanation.`;

export async function analyzeSession(data: {
  prompt: string;
  aiResponse: string;
  diff: string;
}): Promise<AnalysisResult> {
  const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("Missing VITE_OPENROUTER_API_KEY");

  const userContent = `Prompt:\n${data.prompt}\n\nAI Response:\n${data.aiResponse}\n\nGit Diff / Errors:\n${data.diff}`;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "mistralai/mistral-7b-instruct",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) throw new Error(`OpenRouter error: ${res.status}`);

  const json = await res.json();
  const raw = JSON.parse(json.choices[0].message.content) as AnalysisResult;

  // Ensure nextSteps have sequential string IDs
  return {
    ...raw,
    nextSteps: raw.nextSteps.map((step, i) => ({
      ...step,
      id: String(i + 1),
      done: false,
    })),
  };
}
```

- [ ] **Step 3: Swap to real analyzer in `src/pages/NewSessionPage.tsx`**

Change this line:
```ts
import { mockAnalyzeSession } from "../lib/mockAnalyzer";
```
to:
```ts
import { mockAnalyzeSession } from "../lib/mockAnalyzer"; // swap to analyzeSession from openRouterAnalyzer when ready
```

Add the env check near the top of `handleAnalyze`:
```ts
const analyze = import.meta.env.VITE_OPENROUTER_API_KEY
  ? (await import("../lib/openRouterAnalyzer")).analyzeSession
  : mockAnalyzeSession;

const result = await analyze(data);
```

Full updated `handleAnalyze` in `NewSessionPage.tsx`:
```ts
async function handleAnalyze(data: {
  prompt: string;
  aiResponse: string;
  diff: string;
}) {
  const id = nanoid();
  const titleLine = data.prompt.split("\n")[0].trim().slice(0, 60);

  const session: Session = {
    id,
    title: titleLine || "Untitled Session",
    prompt: data.prompt,
    aiResponse: data.aiResponse,
    diff: data.diff,
    status: "analyzing",
    createdAt: new Date().toISOString(),
  };

  addSession(session);
  setSelectedSessionId(id);
  setCurrentView("session-detail");

  const analyze = import.meta.env.VITE_OPENROUTER_API_KEY
    ? (await import("../lib/openRouterAnalyzer")).analyzeSession
    : mockAnalyzeSession;

  const result = await analyze(data);
  setSessionResult(id, result);
}
```

- [ ] **Step 4: Add `.env.example` and commit**

```bash
echo "VITE_OPENROUTER_API_KEY=" >> .gitignore
git add src/lib/openRouterAnalyzer.ts .env.example src/pages/NewSessionPage.tsx
git commit -m "feat: add OpenRouter analyzer with env-based toggle"
```

---

## Self-Review

### Spec Coverage

| Spec Requirement | Covered in |
|-----------------|-----------|
| Project Overview dashboard | Task 10 (SessionDetailPage with 4 cards) |
| Changed Files Map | Task 5 (ChangedFilesCard) |
| Error/Risk Radar | Task 5 (RisksCard) |
| Next Step checklist | Task 5 (NextStepsCard) + store.toggleNextStep |
| Session history in sidebar | Task 9 (Sidebar) |
| AI analysis via mock | Task 3 (mockAnalyzer) |
| AI analysis via OpenRouter | Task 11 |
| Framer Motion animations | Task 8 (stagger on SessionDetailPage), Task 6 (form) |
| localStorage persistence | Task 2 (Zustand persist) |
| TypeScript types | Task 2 |

### Placeholder Scan
No TBD or TODO items — all code blocks are complete and self-contained.

### Type Consistency
- `Session`, `AnalysisResult`, `ChangedFile`, `RiskItem`, `NextStep` defined once in `src/types/session.ts`
- All components import from the same types file
- `toggleNextStep` signature matches usage in NextStepsCard (`sessionId`, `stepId`)
- `mockAnalyzeSession` and `analyzeSession` both return `Promise<AnalysisResult>`
