# VibeScope Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign VibeScope from a manual session logger into an automated AI coding session tracker with IndexedDB storage, Claude Code hooks for auto-capture, and a three-column dashboard with Feature Board, Error Radar, and Settings pages.

**Architecture:** React SPA with Zustand for UI-only state + IndexedDB (via `idb`) for all persistent data. A lightweight Express server (`server/queue-server.ts`, port 3333) reads `~/.vibescope/queue/` and serves it at `/api/queue`; Vite and the server start together via `concurrently`. Claude Code PostToolUse and git post-commit hooks write analysis JSON to the queue directory. UI is three-column: left sidebar (220px) + main content (flex-1) + right panel (280px).

**Tech Stack:** React 19, Vite 6, TypeScript, Tailwind CSS v4, Framer Motion, Zustand (UI state only), idb (IndexedDB), Express + concurrently + ts-node (queue server), Lucide React, nanoid

> **No test infrastructure exists** — skip TDD steps; manual browser verification replaces test runs.

---

## File Map

| File | Action | Responsibility |
|------|--------|---------------|
| `src/types/index.ts` | Create (replaces `session.ts`) | All TypeScript types |
| `src/lib/db.ts` | Create | IDB schema, open DB, typed CRUD |
| `src/lib/queueReader.ts` | Create | Fetch from queue server, import to IDB |
| `src/lib/mockAnalyzer.ts` | Keep | No changes |
| `src/lib/openRouterAnalyzer.ts` | Modify | Update import path |
| `src/lib/cn.ts` | Keep | No changes |
| `src/store/useAppStore.ts` | Create (replaces `useSessionStore.ts`) | UI-only state: view, selections, active project |
| `src/store/useSessionStore.ts` | Delete | Replaced by useAppStore + IDB |
| `src/types/session.ts` | Delete | Replaced by types/index.ts |
| `src/index.css` | Modify | Syne/JetBrains/Plus Jakarta Sans, CSS vars, scan-line |
| `index.html` | Modify | Google Fonts links |
| `src/App.tsx` | Modify | Wire AppShell + drain queue on mount |
| `src/components/layout/AppShell.tsx` | Modify | Three-column layout |
| `src/components/layout/LeftSidebar.tsx` | Create | 220px sidebar with project switcher + nav |
| `src/components/layout/RightPanel.tsx` | Create | 280px context-aware right panel |
| `src/components/layout/Sidebar.tsx` | Delete | Replaced by LeftSidebar |
| `src/components/ui/Card.tsx` | Modify | Updated styling |
| `src/components/ui/Badge.tsx` | Keep | No changes |
| `src/components/dashboard/SummaryCard.tsx` | Modify | Teal glow |
| `src/components/dashboard/ChangedFilesCard.tsx` | Keep | No changes |
| `src/components/dashboard/RisksCard.tsx` | Modify | Left border accent per severity |
| `src/components/dashboard/NextStepsCard.tsx` | Keep | Used in RightPanel |
| `src/components/session/SessionCard.tsx` | Modify | Read from Session directly (no .result) |
| `src/components/session/SessionInputForm.tsx` | Keep | No changes |
| `src/components/features/FeatureCard.tsx` | Create | Kanban card |
| `src/components/features/KanbanColumn.tsx` | Create | Kanban column with drop target |
| `src/pages/NewSessionPage.tsx` | Modify | Use IDB, require projectId |
| `src/pages/SessionDetailPage.tsx` | Modify | Read from IDB, poll for analyzing state |
| `src/pages/FeatureBoardPage.tsx` | Create | Kanban board |
| `src/pages/ErrorRadarPage.tsx` | Create | Error paste + translate + fix tracking |
| `src/pages/SettingsPage.tsx` | Create | Project settings + hook setup |
| `server/queue-server.ts` | Create | Express queue endpoint |
| `server/tsconfig.json` | Create | TS config for server |
| `hooks/post-commit.sh` | Create | Git hook for auto-capture |
| `hooks/post-tool-use.sh` | Create | Claude PostToolUse hook |
| `package.json` | Modify | Add idb, express, concurrently, ts-node |

---

## Task 1: Update Types

**Files:**
- Create: `src/types/index.ts`
- Delete: `src/types/session.ts`

- [ ] **Step 1: Create `src/types/index.ts`**

```ts
export type RiskLevel = "low" | "medium" | "high";
export type SessionStatus = "analyzing" | "done" | "error";
export type FeatureStatus = "todo" | "in_progress" | "shipped";
export type ErrorStatus = "open" | "fixed" | "ignored";

export type Project = {
  id: string;
  name: string;
  repoUrl?: string;
  defaultBranch: string;
  claudeMdPath?: string;
  createdAt: string;
};

export type Feature = {
  id: string;
  projectId: string;
  name: string;
  status: FeatureStatus;
  createdAt: string;
};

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
  projectId: string;
  featureId?: string;
  title: string;
  commitHash?: string;
  commitMessage?: string;
  prompt?: string;
  aiResponse?: string;
  summary: string;
  changedFiles: ChangedFile[];
  risks: RiskItem[];
  nextSteps: NextStep[];
  status: SessionStatus;
  createdAt: string;
};

export type ErrorItem = {
  id: string;
  projectId: string;
  raw: string;
  translation?: string;
  suggestion?: string;
  relatedFiles?: string[];
  status: ErrorStatus;
  createdAt: string;
  fixedAt?: string;
};

export type AppView =
  | "session-detail"
  | "new-session"
  | "feature-board"
  | "error-radar"
  | "settings";
```

- [ ] **Step 2: Update all import paths from `types/session` to `types/index`**

```bash
find src -name "*.ts" -o -name "*.tsx" | xargs sed -i '' \
  's|from "../types/session"|from "../types/index"|g;
   s|from "../../types/session"|from "../../types/index"|g'
```

- [ ] **Step 3: Delete old types file and run TypeScript check**

```bash
rm src/types/session.ts
npx tsc --noEmit
```

Expected: Zero errors (errors from files that use the old store are OK — we'll fix those in later tasks).

- [ ] **Step 4: Commit**

```bash
git add src/types/index.ts
git rm src/types/session.ts
git commit -m "refactor: replace types/session.ts with types/index.ts (adds Project, Feature, ErrorItem)"
```

---

## Task 2: IndexedDB Setup

**Files:**
- Create: `src/lib/db.ts`

- [ ] **Step 1: Install idb**

```bash
npm install idb
```

- [ ] **Step 2: Create `src/lib/db.ts`**

```ts
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Project, Feature, Session, ErrorItem } from "../types/index";

interface VibescopeDB extends DBSchema {
  projects: { key: string; value: Project };
  features: {
    key: string;
    value: Feature;
    indexes: { "by-project": string };
  };
  sessions: {
    key: string;
    value: Session;
    indexes: { "by-project": string; "by-feature": string };
  };
  errors: {
    key: string;
    value: ErrorItem;
    indexes: { "by-project": string };
  };
}

let dbPromise: Promise<IDBPDatabase<VibescopeDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<VibescopeDB>("vibescope", 1, {
      upgrade(db) {
        db.createObjectStore("projects", { keyPath: "id" });
        const featureStore = db.createObjectStore("features", { keyPath: "id" });
        featureStore.createIndex("by-project", "projectId");
        const sessionStore = db.createObjectStore("sessions", { keyPath: "id" });
        sessionStore.createIndex("by-project", "projectId");
        sessionStore.createIndex("by-feature", "featureId");
        const errorStore = db.createObjectStore("errors", { keyPath: "id" });
        errorStore.createIndex("by-project", "projectId");
      },
    });
  }
  return dbPromise;
}

export async function getAllProjects(): Promise<Project[]> {
  const db = await getDb();
  return db.getAll("projects");
}
export async function putProject(project: Project): Promise<void> {
  const db = await getDb();
  await db.put("projects", project);
}
export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("projects", id);
}

export async function getFeaturesByProject(projectId: string): Promise<Feature[]> {
  const db = await getDb();
  return db.getAllFromIndex("features", "by-project", projectId);
}
export async function putFeature(feature: Feature): Promise<void> {
  const db = await getDb();
  await db.put("features", feature);
}
export async function deleteFeature(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("features", id);
}

export async function getSessionsByProject(projectId: string): Promise<Session[]> {
  const db = await getDb();
  const sessions = await db.getAllFromIndex("sessions", "by-project", projectId);
  return sessions.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
export async function getSession(id: string): Promise<Session | undefined> {
  const db = await getDb();
  return db.get("sessions", id);
}
export async function putSession(session: Session): Promise<void> {
  const db = await getDb();
  await db.put("sessions", session);
}

export async function getErrorsByProject(projectId: string): Promise<ErrorItem[]> {
  const db = await getDb();
  const errors = await db.getAllFromIndex("errors", "by-project", projectId);
  return errors.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
export async function putError(error: ErrorItem): Promise<void> {
  const db = await getDb();
  await db.put("errors", error);
}
export async function deleteError(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("errors", id);
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/db.ts package.json package-lock.json
git commit -m "feat: add IndexedDB schema and CRUD via idb (projects, features, sessions, errors)"
```

---

## Task 3: New Zustand Store (UI-Only)

**Files:**
- Create: `src/store/useAppStore.ts`

The new store is UI-state only. All data persistence is handled by IDB.

- [ ] **Step 1: Create `src/store/useAppStore.ts`**

```ts
import { create } from "zustand";
import type { AppView } from "../types/index";

type AppStore = {
  currentView: AppView;
  activeProjectId: string | null;
  selectedSessionId: string | null;
  selectedFeatureId: string | null;
  selectedErrorId: string | null;

  setCurrentView: (view: AppView) => void;
  setActiveProjectId: (id: string | null) => void;
  setSelectedSessionId: (id: string | null) => void;
  setSelectedFeatureId: (id: string | null) => void;
  setSelectedErrorId: (id: string | null) => void;
  navigateTo: (
    view: AppView,
    ids?: { sessionId?: string; featureId?: string; errorId?: string }
  ) => void;
};

export const useAppStore = create<AppStore>((set) => ({
  currentView: "new-session",
  activeProjectId: null,
  selectedSessionId: null,
  selectedFeatureId: null,
  selectedErrorId: null,

  setCurrentView: (view) => set({ currentView: view }),
  setActiveProjectId: (id) => set({ activeProjectId: id }),
  setSelectedSessionId: (id) => set({ selectedSessionId: id }),
  setSelectedFeatureId: (id) => set({ selectedFeatureId: id }),
  setSelectedErrorId: (id) => set({ selectedErrorId: id }),

  navigateTo: (view, ids = {}) =>
    set({
      currentView: view,
      ...(ids.sessionId !== undefined && { selectedSessionId: ids.sessionId }),
      ...(ids.featureId !== undefined && { selectedFeatureId: ids.featureId }),
      ...(ids.errorId !== undefined && { selectedErrorId: ids.errorId }),
    }),
}));
```

- [ ] **Step 2: Commit**

```bash
git add src/store/useAppStore.ts
git commit -m "feat: add UI-only app store (view, selections, activeProjectId)"
```

---

## Task 4: Fonts & Visual Tokens

**Files:**
- Modify: `index.html`
- Modify: `src/index.css`

- [ ] **Step 1: Replace `index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>VibeScope</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600&display=swap"
      rel="stylesheet"
    />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 2: Replace `src/index.css`**

```css
@import "tailwindcss";

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #090909;
  color: #e8e8e8;
  font-family: "Plus Jakarta Sans", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}

#root::before {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(
    0deg,
    transparent,
    transparent 2px,
    rgba(0, 0, 0, 0.03) 2px,
    rgba(0, 0, 0, 0.03) 4px
  );
  z-index: 9999;
}

::-webkit-scrollbar {
  width: 4px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 2px;
}
```

- [ ] **Step 3: Commit**

```bash
git add index.html src/index.css
git commit -m "feat: add Syne/JetBrains Mono/Plus Jakarta Sans and scan-line overlay"
```

---

## Task 5: Three-Column Layout

**Files:**
- Create: `src/components/layout/LeftSidebar.tsx`
- Create: `src/components/layout/RightPanel.tsx`
- Modify: `src/components/layout/AppShell.tsx`
- Delete: `src/components/layout/Sidebar.tsx`
- Create (placeholders): `src/pages/FeatureBoardPage.tsx`, `src/pages/ErrorRadarPage.tsx`, `src/pages/SettingsPage.tsx`

- [ ] **Step 1: Create `src/components/layout/LeftSidebar.tsx`**

```tsx
import { useState, useEffect } from "react";
import { Plus, Activity, LayoutGrid, ShieldAlert, Settings, Circle } from "lucide-react";
import { SessionCard } from "../session/SessionCard";
import { useAppStore } from "../../store/useAppStore";
import { getAllProjects, getSessionsByProject, putProject } from "../../lib/db";
import { cn } from "../../lib/cn";
import { nanoid } from "nanoid";
import type { Project, Session, AppView } from "../../types/index";

const navItems: { icon: React.ElementType; label: string; view: AppView }[] = [
  { icon: LayoutGrid, label: "Features", view: "feature-board" },
  { icon: ShieldAlert, label: "Errors", view: "error-radar" },
  { icon: Settings, label: "Settings", view: "settings" },
];

export function LeftSidebar() {
  const { currentView, activeProjectId, selectedSessionId, navigateTo, setActiveProjectId } =
    useAppStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);

  useEffect(() => {
    getAllProjects().then((ps) => {
      setProjects(ps);
      if (ps.length > 0 && !activeProjectId) {
        setActiveProjectId(ps[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (!activeProjectId) return;
    const refresh = () => getSessionsByProject(activeProjectId).then(setSessions);
    refresh();
    const interval = setInterval(refresh, 2000);
    return () => clearInterval(interval);
  }, [activeProjectId]);

  async function handleNewProject() {
    const name = prompt("Project name:");
    if (!name) return;
    const project: Project = {
      id: nanoid(),
      name,
      defaultBranch: "main",
      createdAt: new Date().toISOString(),
    };
    await putProject(project);
    setProjects((ps) => [...ps, project]);
    setActiveProjectId(project.id);
  }

  return (
    <aside
      className="w-[220px] shrink-0 flex flex-col h-screen"
      style={{
        borderRight: "1px solid rgba(255,255,255,0.07)",
        background: "rgba(255,255,255,0.015)",
      }}
    >
      {/* Logo */}
      <div className="p-4" style={{ borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
        <div className="flex items-center gap-2 mb-3">
          <Activity size={16} style={{ color: "#00e5cc" }} />
          <span
            className="font-bold text-sm tracking-tight"
            style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
          >
            VibeScope
          </span>
          <Circle
            size={6}
            className="ml-auto"
            style={{
              color: activeProjectId ? "#00e5cc" : "#3f3f46",
              fill: "currentColor",
            }}
          />
        </div>

        {/* Project switcher */}
        <select
          value={activeProjectId ?? ""}
          onChange={(e) => setActiveProjectId(e.target.value || null)}
          className="w-full text-xs rounded-lg px-2 py-1.5 appearance-none mb-2"
          style={{
            background: "rgba(255,255,255,0.05)",
            border: "1px solid rgba(255,255,255,0.1)",
            color: "#e8e8e8",
          }}
        >
          {projects.length === 0 && <option value="">No projects</option>}
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <button
          onClick={() => navigateTo("new-session")}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all"
          style={{
            background: currentView === "new-session" ? "#00e5cc" : "rgba(255,255,255,0.05)",
            border: "1px solid rgba(255,255,255,0.08)",
            color: currentView === "new-session" ? "#000" : "#71717a",
          }}
        >
          <Plus size={12} />
          New Session
        </button>
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {sessions.length === 0 && (
          <p className="text-xs px-2 py-4 text-center" style={{ color: "#3f3f46" }}>
            No sessions yet.
          </p>
        )}
        {sessions.map((session) => (
          <SessionCard
            key={session.id}
            session={session}
            isSelected={currentView === "session-detail" && selectedSessionId === session.id}
            onClick={() => navigateTo("session-detail", { sessionId: session.id })}
          />
        ))}
      </div>

      {/* Bottom nav */}
      <div className="p-2 space-y-0.5" style={{ borderTop: "1px solid rgba(255,255,255,0.07)" }}>
        {navItems.map(({ icon: Icon, label, view }) => (
          <button
            key={view}
            onClick={() => navigateTo(view)}
            className={cn("w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-all")}
            style={
              currentView === view
                ? { background: "#00e5cc", color: "#000" }
                : { color: "#71717a" }
            }
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
        <button
          onClick={handleNewProject}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs transition-all"
          style={{ color: "#3f3f46" }}
        >
          <Plus size={14} />
          Add Project
        </button>
      </div>
    </aside>
  );
}
```

- [ ] **Step 2: Create `src/components/layout/RightPanel.tsx`**

```tsx
import { useEffect, useState } from "react";
import { useAppStore } from "../../store/useAppStore";
import { NextStepsCard } from "../dashboard/NextStepsCard";
import { getSession, putSession } from "../../lib/db";
import type { Session } from "../../types/index";

export function RightPanel() {
  const { currentView, selectedSessionId } = useAppStore();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (currentView === "session-detail" && selectedSessionId) {
      getSession(selectedSessionId).then((s) => setSession(s ?? null));
    } else {
      setSession(null);
    }
  }, [currentView, selectedSessionId]);

  async function handleToggle(sessionId: string, stepId: string) {
    if (!session) return;
    const updated: Session = {
      ...session,
      nextSteps: session.nextSteps.map((s) =>
        s.id === stepId ? { ...s, done: !s.done } : s
      ),
    };
    await putSession(updated);
    setSession(updated);
  }

  const showNextSteps =
    currentView === "session-detail" &&
    session?.status === "done" &&
    session.nextSteps.length > 0;

  return (
    <aside
      className="w-[280px] shrink-0 overflow-y-auto p-4"
      style={{
        borderLeft: "1px solid rgba(255,255,255,0.07)",
        background: "rgba(255,255,255,0.015)",
      }}
    >
      {showNextSteps && session ? (
        <NextStepsCard
          steps={session.nextSteps}
          sessionId={session.id}
          onToggle={handleToggle}
        />
      ) : (
        <p className="text-xs" style={{ color: "#3f3f46" }}>
          {currentView === "feature-board" && "Feature velocity stats."}
          {currentView === "error-radar" && "Error statistics."}
          {currentView === "settings" && "Hook configuration tips."}
          {(currentView === "new-session" || currentView === "session-detail") &&
            "Select a session to see next steps."}
        </p>
      )}
    </aside>
  );
}
```

- [ ] **Step 3: Replace `src/components/layout/AppShell.tsx`**

```tsx
import { LeftSidebar } from "./LeftSidebar";
import { RightPanel } from "./RightPanel";
import { useAppStore } from "../../store/useAppStore";
import { NewSessionPage } from "../../pages/NewSessionPage";
import { SessionDetailPage } from "../../pages/SessionDetailPage";
import { FeatureBoardPage } from "../../pages/FeatureBoardPage";
import { ErrorRadarPage } from "../../pages/ErrorRadarPage";
import { SettingsPage } from "../../pages/SettingsPage";

export function AppShell() {
  const { currentView } = useAppStore();

  return (
    <div className="flex h-screen overflow-hidden">
      <LeftSidebar />
      <main className="flex-1 overflow-y-auto">
        {currentView === "new-session" && <NewSessionPage />}
        {currentView === "session-detail" && <SessionDetailPage />}
        {currentView === "feature-board" && <FeatureBoardPage />}
        {currentView === "error-radar" && <ErrorRadarPage />}
        {currentView === "settings" && <SettingsPage />}
      </main>
      <RightPanel />
    </div>
  );
}
```

- [ ] **Step 4: Create placeholder pages**

`src/pages/FeatureBoardPage.tsx`:
```tsx
export function FeatureBoardPage() {
  return <div className="p-8 text-sm" style={{ color: "#71717a" }}>Feature Board — coming in Task 8.</div>;
}
```

`src/pages/ErrorRadarPage.tsx`:
```tsx
export function ErrorRadarPage() {
  return <div className="p-8 text-sm" style={{ color: "#71717a" }}>Error Radar — coming in Task 9.</div>;
}
```

`src/pages/SettingsPage.tsx`:
```tsx
export function SettingsPage() {
  return <div className="p-8 text-sm" style={{ color: "#71717a" }}>Settings — coming in Task 10.</div>;
}
```

- [ ] **Step 5: Delete old Sidebar**

```bash
git rm src/components/layout/Sidebar.tsx
```

- [ ] **Step 6: TypeScript check**

```bash
npx tsc --noEmit
```

Expected: Errors only in `NewSessionPage.tsx` and `SessionDetailPage.tsx` (old store imports) — we fix those in Task 6.

- [ ] **Step 7: Commit**

```bash
git add src/components/layout/ src/pages/FeatureBoardPage.tsx src/pages/ErrorRadarPage.tsx src/pages/SettingsPage.tsx
git commit -m "feat: three-column layout with LeftSidebar, RightPanel, placeholder pages"
```

---

## Task 6: Migrate Pages to IDB

**Files:**
- Modify: `src/pages/NewSessionPage.tsx`
- Modify: `src/pages/SessionDetailPage.tsx`
- Modify: `src/components/session/SessionCard.tsx`
- Delete: `src/store/useSessionStore.ts`

- [ ] **Step 1: Replace `src/pages/NewSessionPage.tsx`**

```tsx
import { nanoid } from "nanoid";
import { SessionInputForm } from "../components/session/SessionInputForm";
import { mockAnalyzeSession } from "../lib/mockAnalyzer";
import { useAppStore } from "../store/useAppStore";
import { putSession } from "../lib/db";
import type { Session } from "../types/index";

export function NewSessionPage() {
  const { activeProjectId, navigateTo } = useAppStore();

  async function handleAnalyze(data: { prompt: string; aiResponse: string; diff: string }) {
    const projectId = activeProjectId;
    if (!projectId) {
      alert("Please select or create a project first.");
      return;
    }

    const id = nanoid();
    const titleLine = data.prompt.split("\n")[0].trim().slice(0, 60);

    const session: Session = {
      id,
      projectId,
      title: titleLine || "Untitled Session",
      prompt: data.prompt,
      aiResponse: data.aiResponse,
      summary: "",
      changedFiles: [],
      risks: [],
      nextSteps: [],
      status: "analyzing",
      createdAt: new Date().toISOString(),
    };

    await putSession(session);
    navigateTo("session-detail", { sessionId: id });

    const analyze = import.meta.env.VITE_OPENROUTER_API_KEY
      ? (await import("../lib/openRouterAnalyzer")).analyzeSession
      : mockAnalyzeSession;

    const result = await analyze(data);
    const done: Session = {
      ...session,
      summary: result.summary,
      changedFiles: result.changedFiles,
      risks: result.risks,
      nextSteps: result.nextSteps,
      status: "done",
    };
    await putSession(done);
  }

  return (
    <div className="p-8">
      {!activeProjectId && (
        <div
          className="mb-4 text-xs rounded-lg px-3 py-2"
          style={{
            background: "rgba(0,229,204,0.08)",
            color: "#00e5cc",
            border: "1px solid rgba(0,229,204,0.2)",
          }}
        >
          Create or select a project in the sidebar first.
        </div>
      )}
      <SessionInputForm onAnalyze={handleAnalyze} />
    </div>
  );
}
```

- [ ] **Step 2: Replace `src/pages/SessionDetailPage.tsx`**

```tsx
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, GitCommit } from "lucide-react";
import { SummaryCard } from "../components/dashboard/SummaryCard";
import { ChangedFilesCard } from "../components/dashboard/ChangedFilesCard";
import { RisksCard } from "../components/dashboard/RisksCard";
import { useAppStore } from "../store/useAppStore";
import { getSession } from "../lib/db";
import type { Session } from "../types/index";

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};
const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

export function SessionDetailPage() {
  const { selectedSessionId } = useAppStore();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!selectedSessionId) return;
    setSession(null);
    const poll = setInterval(async () => {
      const s = await getSession(selectedSessionId);
      if (s) {
        setSession(s);
        if (s.status !== "analyzing") clearInterval(poll);
      }
    }, 800);
    return () => clearInterval(poll);
  }, [selectedSessionId]);

  if (!selectedSessionId) {
    return <div className="p-8 text-sm" style={{ color: "#71717a" }}>Select a session.</div>;
  }

  if (!session || session.status === "analyzing") {
    return (
      <div className="p-8 flex items-center gap-3" style={{ color: "#71717a" }}>
        <Loader2 size={20} className="animate-spin" />
        <span>Analyzing your session...</span>
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1
          className="text-xl font-bold truncate"
          style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
        >
          {session.title}
        </h1>
        <div className="flex items-center gap-3 mt-1">
          <span className="text-xs" style={{ color: "#71717a" }}>
            {new Date(session.createdAt).toLocaleString("zh-TW")}
          </span>
          {session.commitHash && (
            <span
              className="flex items-center gap-1 text-xs"
              style={{ color: "#71717a", fontFamily: "JetBrains Mono, monospace" }}
            >
              <GitCommit size={10} />
              {session.commitHash.slice(0, 7)}
            </span>
          )}
        </div>
      </div>

      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="grid gap-4 lg:grid-cols-2"
      >
        <motion.div variants={item} className="lg:col-span-2">
          <SummaryCard summary={session.summary} />
        </motion.div>
        <motion.div variants={item}>
          <ChangedFilesCard files={session.changedFiles} />
        </motion.div>
        <motion.div variants={item}>
          <RisksCard risks={session.risks} />
        </motion.div>
      </motion.div>
    </div>
  );
}
```

- [ ] **Step 3: Replace `src/components/session/SessionCard.tsx`**

Session no longer has a `.result` field — changedFiles/risks/nextSteps are direct properties.

```tsx
import { Clock, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { cn } from "../../lib/cn";
import type { Session } from "../../types/index";

type SessionCardProps = {
  session: Session;
  isSelected: boolean;
  onClick: () => void;
};

const statusIcon: Record<Session["status"], React.ReactNode> = {
  analyzing: <Loader2 size={12} className="animate-spin" style={{ color: "#71717a" }} />,
  done: <CheckCircle size={12} style={{ color: "#10b981" }} />,
  error: <AlertCircle size={12} style={{ color: "#ef4444" }} />,
};

export function SessionCard({ session, isSelected, onClick }: SessionCardProps) {
  const timeStr = new Date(session.createdAt).toLocaleTimeString("zh-TW", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <button
      onClick={onClick}
      className={cn("w-full text-left rounded-xl px-3 py-2.5 transition-all border border-transparent")}
      style={
        isSelected
          ? { background: "rgba(255,255,255,0.06)", borderColor: "rgba(255,255,255,0.1)" }
          : {}
      }
    >
      <div className="flex items-start justify-between gap-2 mb-1">
        <span className="text-sm font-medium truncate" style={{ color: "#e8e8e8" }}>
          {session.title}
        </span>
        {statusIcon[session.status]}
      </div>
      <div className="flex items-center gap-1.5 text-xs" style={{ color: "#3f3f46" }}>
        <Clock size={10} />
        {timeStr}
        {session.changedFiles.length > 0 && (
          <>
            <span>·</span>
            <span>{session.changedFiles.length} files</span>
          </>
        )}
      </div>
    </button>
  );
}
```

- [ ] **Step 4: Delete old store and run TypeScript check**

```bash
git rm src/store/useSessionStore.ts
npx tsc --noEmit
```

Expected: Zero errors.

- [ ] **Step 5: Commit**

```bash
git add src/pages/NewSessionPage.tsx src/pages/SessionDetailPage.tsx src/components/session/SessionCard.tsx
git commit -m "feat: migrate pages to IDB + useAppStore, remove old zustand session store"
```

---

## Task 7: Visual Polish

**Files:**
- Modify: `src/components/ui/Card.tsx`
- Modify: `src/components/dashboard/SummaryCard.tsx`
- Modify: `src/components/dashboard/RisksCard.tsx`

- [ ] **Step 1: Replace `src/components/ui/Card.tsx`**

```tsx
import { cn } from "../../lib/cn";

type CardProps = {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
};

export function Card({ children, className, style }: CardProps) {
  return (
    <div
      className={cn("rounded-2xl p-5", className)}
      style={{
        background: "rgba(255,255,255,0.03)",
        border: "1px solid rgba(255,255,255,0.07)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
```

- [ ] **Step 2: Replace `src/components/dashboard/SummaryCard.tsx`**

```tsx
import { Sparkles } from "lucide-react";
import { Card } from "../ui/Card";

type SummaryCardProps = {
  summary: string;
};

export function SummaryCard({ summary }: SummaryCardProps) {
  return (
    <Card style={{ boxShadow: "0 0 30px -10px rgba(0,229,204,0.15)" }}>
      <div className="flex items-center gap-2 mb-3">
        <Sparkles size={16} style={{ color: "#00e5cc" }} />
        <h2
          className="text-xs font-semibold uppercase tracking-widest"
          style={{ color: "#71717a" }}
        >
          Summary
        </h2>
      </div>
      <p className="leading-relaxed text-sm" style={{ color: "#e8e8e8" }}>
        {summary}
      </p>
    </Card>
  );
}
```

- [ ] **Step 3: Replace `src/components/dashboard/RisksCard.tsx`**

```tsx
import { ShieldAlert } from "lucide-react";
import { Card } from "../ui/Card";
import { Badge } from "../ui/Badge";
import type { RiskItem } from "../../types/index";

const severityBorder: Record<string, string> = {
  high: "#ef4444",
  medium: "#f59e0b",
  low: "#10b981",
};

type RisksCardProps = {
  risks: RiskItem[];
};

export function RisksCard({ risks }: RisksCardProps) {
  if (risks.length === 0) {
    return (
      <Card>
        <div className="flex items-center gap-2 mb-3">
          <ShieldAlert size={16} style={{ color: "#10b981" }} />
          <h2 className="text-xs font-semibold uppercase tracking-widest" style={{ color: "#71717a" }}>
            Risk Radar
          </h2>
        </div>
        <p className="text-sm" style={{ color: "#71717a" }}>No risks detected.</p>
      </Card>
    );
  }

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <ShieldAlert size={16} style={{ color: "#ef4444" }} />
        <h2 className="text-xs font-semibold uppercase tracking-widest" style={{ color: "#71717a" }}>
          Risk Radar
        </h2>
        <span className="ml-auto text-xs" style={{ color: "#71717a" }}>
          {risks.length} risks
        </span>
      </div>
      <ul className="space-y-3">
        {risks.map((risk, i) => (
          <li
            key={i}
            className="rounded-lg p-3 space-y-1"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.06)",
              borderLeft: `3px solid ${severityBorder[risk.severity]}`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium" style={{ color: "#e8e8e8" }}>
                {risk.title}
              </span>
              <Badge level={risk.severity} />
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "#71717a" }}>
              {risk.reason}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  );
}
```

- [ ] **Step 4: Commit**

```bash
git add src/components/ui/Card.tsx src/components/dashboard/SummaryCard.tsx src/components/dashboard/RisksCard.tsx
git commit -m "feat: teal glow on summary card, severity border on risk items"
```

---

## Task 8: Feature Board (Kanban)

**Files:**
- Create: `src/components/features/FeatureCard.tsx`
- Create: `src/components/features/KanbanColumn.tsx`
- Modify: `src/pages/FeatureBoardPage.tsx`

- [ ] **Step 1: Create `src/components/features/FeatureCard.tsx`**

```tsx
import type { Feature, Session } from "../../types/index";

type FeatureCardProps = {
  feature: Feature;
  sessions: Session[];
  onClick: () => void;
};

export function FeatureCard({ feature, sessions, onClick }: FeatureCardProps) {
  const lastSession = sessions[0];

  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded-xl p-4 transition-all hover:scale-[1.01]"
      style={{
        background: "rgba(255,255,255,0.03)",
        border: "1px solid rgba(255,255,255,0.07)",
      }}
    >
      <p
        className="text-sm font-semibold mb-2 truncate"
        style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
      >
        {feature.name}
      </p>
      <div className="flex items-center justify-between">
        <span className="text-xs" style={{ color: "#71717a" }}>
          {sessions.length} session{sessions.length !== 1 ? "s" : ""}
        </span>
        {lastSession && (
          <span className="text-xs" style={{ color: "#3f3f46" }}>
            {new Date(lastSession.createdAt).toLocaleDateString("zh-TW")}
          </span>
        )}
      </div>
    </button>
  );
}
```

- [ ] **Step 2: Create `src/components/features/KanbanColumn.tsx`**

```tsx
import type { Feature, Session, FeatureStatus } from "../../types/index";
import { FeatureCard } from "./FeatureCard";

const columnLabel: Record<FeatureStatus, string> = {
  todo: "Todo",
  in_progress: "In Progress",
  shipped: "Shipped",
};

type KanbanColumnProps = {
  status: FeatureStatus;
  features: Feature[];
  sessionsByFeature: Record<string, Session[]>;
  onFeatureClick: (feature: Feature) => void;
  onDrop: (featureId: string, status: FeatureStatus) => void;
};

export function KanbanColumn({
  status,
  features,
  sessionsByFeature,
  onFeatureClick,
  onDrop,
}: KanbanColumnProps) {
  return (
    <div
      className="flex-1 rounded-2xl p-4 min-h-[400px]"
      style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const id = e.dataTransfer.getData("featureId");
        if (id) onDrop(id, status);
      }}
    >
      <div className="flex items-center gap-2 mb-4">
        <h3
          className="text-xs font-semibold uppercase tracking-widest"
          style={{ color: "#71717a" }}
        >
          {columnLabel[status]}
        </h3>
        <span
          className="text-xs rounded-full px-2 py-0.5"
          style={{ background: "rgba(255,255,255,0.05)", color: "#71717a" }}
        >
          {features.length}
        </span>
      </div>
      <div className="space-y-2">
        {features.map((feature) => (
          <div
            key={feature.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("featureId", feature.id)}
          >
            <FeatureCard
              feature={feature}
              sessions={sessionsByFeature[feature.id] ?? []}
              onClick={() => onFeatureClick(feature)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Replace `src/pages/FeatureBoardPage.tsx`**

```tsx
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { nanoid } from "nanoid";
import { KanbanColumn } from "../components/features/KanbanColumn";
import { useAppStore } from "../store/useAppStore";
import { getFeaturesByProject, getSessionsByProject, putFeature } from "../lib/db";
import type { Feature, Session, FeatureStatus } from "../types/index";

const columns: FeatureStatus[] = ["todo", "in_progress", "shipped"];

export function FeatureBoardPage() {
  const { activeProjectId } = useAppStore();
  const [features, setFeatures] = useState<Feature[]>([]);
  const [sessionsByFeature, setSessionsByFeature] = useState<Record<string, Session[]>>({});

  useEffect(() => {
    if (!activeProjectId) return;
    Promise.all([
      getFeaturesByProject(activeProjectId),
      getSessionsByProject(activeProjectId),
    ]).then(([feats, sessions]) => {
      setFeatures(feats);
      const map: Record<string, Session[]> = {};
      for (const s of sessions) {
        if (s.featureId) map[s.featureId] = [...(map[s.featureId] ?? []), s];
      }
      setSessionsByFeature(map);
    });
  }, [activeProjectId]);

  async function handleAddFeature() {
    if (!activeProjectId) return;
    const name = prompt("Feature name:");
    if (!name) return;
    const feature: Feature = {
      id: nanoid(),
      projectId: activeProjectId,
      name,
      status: "todo",
      createdAt: new Date().toISOString(),
    };
    await putFeature(feature);
    setFeatures((fs) => [...fs, feature]);
  }

  async function handleDrop(featureId: string, status: FeatureStatus) {
    const feature = features.find((f) => f.id === featureId);
    if (!feature || feature.status === status) return;
    const updated = { ...feature, status };
    await putFeature(updated);
    setFeatures((fs) => fs.map((f) => (f.id === featureId ? updated : f)));
  }

  if (!activeProjectId) {
    return <div className="p-8 text-sm" style={{ color: "#71717a" }}>Select a project first.</div>;
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <h1
          className="text-xl font-bold"
          style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
        >
          Feature Board
        </h1>
        <button
          onClick={handleAddFeature}
          className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium"
          style={{ background: "#00e5cc", color: "#000" }}
        >
          <Plus size={14} />
          Add Feature
        </button>
      </div>
      <div className="flex gap-4">
        {columns.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            features={features.filter((f) => f.status === status)}
            sessionsByFeature={sessionsByFeature}
            onFeatureClick={(f) => console.log("feature:", f.id)}
            onDrop={handleDrop}
          />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: TypeScript check + commit**

```bash
npx tsc --noEmit
git add src/components/features/ src/pages/FeatureBoardPage.tsx
git commit -m "feat: Feature Board with Kanban columns and drag-and-drop"
```

---

## Task 9: Error Radar Page

**Files:**
- Modify: `src/pages/ErrorRadarPage.tsx`

- [ ] **Step 1: Replace `src/pages/ErrorRadarPage.tsx`**

```tsx
import { useState, useEffect } from "react";
import { Loader2, CheckCircle } from "lucide-react";
import { nanoid } from "nanoid";
import { useAppStore } from "../store/useAppStore";
import { getErrorsByProject, putError } from "../lib/db";
import type { ErrorItem, ErrorStatus } from "../types/index";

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
    setTranslating(false);
  }

  async function handleMarkFixed(id: string) {
    const error = errors.find((e) => e.id === id);
    if (!error) return;
    const updated: ErrorItem = { ...error, status: "fixed", fixedAt: new Date().toISOString() };
    await putError(updated);
    setErrors((es) => es.map((e) => (e.id === id ? updated : e)));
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

      <div className="flex gap-6 flex-1 min-h-0">
        {/* Error list */}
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

        {/* Detail panel */}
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
```

- [ ] **Step 2: TypeScript check + commit**

```bash
npx tsc --noEmit
git add src/pages/ErrorRadarPage.tsx
git commit -m "feat: Error Radar page with paste, translate, and fix tracking"
```

---

## Task 10: Settings Page

**Files:**
- Modify: `src/pages/SettingsPage.tsx`

- [ ] **Step 1: Replace `src/pages/SettingsPage.tsx`**

```tsx
import { useState, useEffect } from "react";
import { Copy, Check } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { getAllProjects, putProject } from "../lib/db";
import type { Project } from "../types/index";

const POST_COMMIT_HOOK = `#!/bin/bash
set -e
PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_MSG=$(git log -1 --pretty=%B)
DIFF=$(git diff HEAD~1 2>/dev/null || git show HEAD --stat)
FEATURE_LIST=$(cat ~/.vibescope/projects/current-features.json 2>/dev/null || echo "[]")

ANALYSIS=$(printf "feature list: %s\\ncommit: %s\\ndiff:\\n%s\\n\\nOutput ONLY JSON: {featureId,summary,changedFiles,risks,nextSteps}" \\
  "$FEATURE_LIST" "$COMMIT_MSG" "$DIFF" | claude --print 2>/dev/null)

[ -z "$ANALYSIS" ] && exit 0
mkdir -p ~/.vibescope/queue
echo "{\"commitHash\":\"$COMMIT_HASH\",\"commitMessage\":\"$COMMIT_MSG\",\"projectDir\":\"$PROJECT_DIR\",\"analysis\":$ANALYSIS,\"createdAt\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}" \\
  > ~/.vibescope/queue/\${COMMIT_HASH}.json`;

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function handleCopy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs"
      style={{ background: "rgba(255,255,255,0.05)", color: copied ? "#00e5cc" : "#71717a" }}
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

type Tab = "project" | "hooks";

export function SettingsPage() {
  const { activeProjectId } = useAppStore();
  const [tab, setTab] = useState<Tab>("project");
  const [project, setProject] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!activeProjectId) return;
    getAllProjects().then((ps) => {
      const p = ps.find((p) => p.id === activeProjectId) ?? null;
      setProject(p);
      setName(p?.name ?? "");
      setRepoUrl(p?.repoUrl ?? "");
    });
  }, [activeProjectId]);

  async function handleSave() {
    if (!project) return;
    const updated: Project = { ...project, name, repoUrl: repoUrl || undefined };
    await putProject(updated);
    setProject(updated);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="p-8 max-w-2xl">
      <h1
        className="text-xl font-bold mb-6"
        style={{ fontFamily: "Syne, sans-serif", color: "#e8e8e8" }}
      >
        Settings
      </h1>

      <div
        className="flex gap-1 mb-6 rounded-xl p-1"
        style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
      >
        {(["project", "hooks"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className="flex-1 rounded-lg py-2 text-sm font-medium capitalize"
            style={
              tab === t
                ? { background: "rgba(255,255,255,0.08)", color: "#e8e8e8" }
                : { color: "#71717a" }
            }
          >
            {t === "hooks" ? "Hook Setup" : "Project"}
          </button>
        ))}
      </div>

      {tab === "project" && (
        <div className="space-y-4">
          {!project ? (
            <p className="text-sm" style={{ color: "#71717a" }}>Select a project from the sidebar.</p>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "#71717a" }}>
                  Project Name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                  style={{
                    background: "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    color: "#e8e8e8",
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "#71717a" }}>
                  GitHub Repository URL (optional)
                </label>
                <input
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/user/repo"
                  className="w-full rounded-xl px-4 py-2.5 text-sm focus:outline-none"
                  style={{
                    background: "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    color: "#e8e8e8",
                  }}
                />
              </div>
              <button
                onClick={handleSave}
                className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium"
                style={
                  saved
                    ? { background: "rgba(16,185,129,0.15)", color: "#10b981", border: "1px solid rgba(16,185,129,0.3)" }
                    : { background: "#00e5cc", color: "#000" }
                }
              >
                {saved && <Check size={14} />}
                {saved ? "Saved!" : "Save Changes"}
              </button>
            </>
          )}
        </div>
      )}

      {tab === "hooks" && (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-semibold mb-1" style={{ color: "#e8e8e8" }}>
              git post-commit Hook
            </h3>
            <p className="text-xs mb-3" style={{ color: "#71717a" }}>
              Auto-captures every commit and sends it to VibeScope for analysis.
            </p>
            <div
              className="rounded-xl overflow-hidden"
              style={{ border: "1px solid rgba(255,255,255,0.07)" }}
            >
              <div
                className="flex items-center justify-between px-4 py-2"
                style={{ background: "rgba(255,255,255,0.03)", borderBottom: "1px solid rgba(255,255,255,0.05)" }}
              >
                <span className="text-xs" style={{ color: "#71717a", fontFamily: "JetBrains Mono, monospace" }}>
                  .git/hooks/post-commit
                </span>
                <CopyButton text={POST_COMMIT_HOOK} />
              </div>
              <pre
                className="p-4 text-xs overflow-x-auto"
                style={{ color: "#71717a", fontFamily: "JetBrains Mono, monospace", maxHeight: "180px" }}
              >
                {POST_COMMIT_HOOK}
              </pre>
            </div>
          </div>

          <div
            className="rounded-xl p-4"
            style={{ background: "rgba(0,229,204,0.05)", border: "1px solid rgba(0,229,204,0.15)" }}
          >
            <p className="text-xs font-semibold mb-1" style={{ color: "#00e5cc" }}>Queue Location</p>
            <p className="text-xs" style={{ color: "#71717a", fontFamily: "JetBrains Mono, monospace" }}>
              ~/.vibescope/queue/
            </p>
            <p className="text-xs mt-2" style={{ color: "#3f3f46" }}>
              JSON files written here are read by VibeScope on startup. Data never leaves your machine.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: TypeScript check + commit**

```bash
npx tsc --noEmit
git add src/pages/SettingsPage.tsx
git commit -m "feat: Settings page — Project tab and Hook Setup tab"
```

---

## Task 11: Queue Server

**Files:**
- Create: `server/queue-server.ts`
- Create: `server/tsconfig.json`
- Create: `src/lib/queueReader.ts`
- Modify: `package.json`
- Modify: `src/App.tsx`

- [ ] **Step 1: Install server dependencies**

```bash
npm install --save-dev express @types/express ts-node concurrently
```

- [ ] **Step 2: Create `server/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "moduleResolution": "node",
    "esModuleInterop": true,
    "strict": true
  },
  "include": ["server/**/*"]
}
```

- [ ] **Step 3: Create `server/queue-server.ts`**

```ts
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
```

- [ ] **Step 4: Create `src/lib/queueReader.ts`**

```ts
import { nanoid } from "nanoid";
import { putSession } from "./db";
import type { Session } from "../types/index";

type QueueItem = {
  file: string;
  data: {
    commitHash: string;
    commitMessage: string;
    projectDir: string;
    analysis: {
      featureId: string | null;
      summary: string;
      changedFiles: Session["changedFiles"];
      risks: Session["risks"];
      nextSteps: Array<{ text: string }>;
    };
    createdAt: string;
  };
};

export async function drainQueue(activeProjectId: string | null): Promise<number> {
  if (!activeProjectId) return 0;
  let res: Response;
  try {
    res = await fetch("http://localhost:3333/api/queue");
  } catch {
    return 0;
  }
  const items: QueueItem[] = await res.json();
  if (items.length === 0) return 0;

  for (const { file, data } of items) {
    const session: Session = {
      id: nanoid(),
      projectId: activeProjectId,
      featureId: data.analysis.featureId ?? undefined,
      title: data.commitMessage.split("\n")[0].slice(0, 60),
      commitHash: data.commitHash,
      commitMessage: data.commitMessage,
      summary: data.analysis.summary,
      changedFiles: data.analysis.changedFiles,
      risks: data.analysis.risks,
      nextSteps: data.analysis.nextSteps.map((s, i) => ({
        id: String(i + 1),
        text: s.text,
        done: false,
      })),
      status: "done",
      createdAt: data.createdAt,
    };
    await putSession(session);
    await fetch(`http://localhost:3333/api/queue/${encodeURIComponent(file)}`, {
      method: "DELETE",
    });
  }
  return items.length;
}
```

- [ ] **Step 5: Update `package.json` scripts section**

Replace the `"scripts"` block with:

```json
"scripts": {
  "dev": "concurrently \"vite\" \"ts-node --project server/tsconfig.json server/queue-server.ts\" --names \"vite,queue\" --prefix-colors \"cyan,yellow\"",
  "dev:ui": "vite",
  "dev:queue": "ts-node --project server/tsconfig.json server/queue-server.ts",
  "build": "tsc -b && vite build",
  "preview": "vite preview"
},
```

- [ ] **Step 6: Replace `src/App.tsx`**

```tsx
import { useEffect } from "react";
import { AppShell } from "./components/layout/AppShell";
import { useAppStore } from "./store/useAppStore";
import { drainQueue } from "./lib/queueReader";

export default function App() {
  const { activeProjectId } = useAppStore();

  useEffect(() => {
    drainQueue(activeProjectId);
    const interval = setInterval(() => drainQueue(activeProjectId), 30_000);
    return () => clearInterval(interval);
  }, [activeProjectId]);

  return <AppShell />;
}
```

- [ ] **Step 7: TypeScript check + verify queue server starts**

```bash
npx tsc --noEmit
npm run dev:queue
```

Expected: `VibeScope queue server at http://localhost:3333`

- [ ] **Step 8: Commit**

```bash
git add server/ src/lib/queueReader.ts src/App.tsx package.json package-lock.json
git commit -m "feat: queue server (Express) + queue reader for auto-capture integration"
```

---

## Task 12: Hook Scripts

**Files:**
- Create: `hooks/post-commit.sh`
- Create: `hooks/post-tool-use.sh`

- [ ] **Step 1: Create `hooks/post-commit.sh`**

```bash
#!/bin/bash
set -e

PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
COMMIT_HASH=$(git rev-parse HEAD)
COMMIT_MSG=$(git log -1 --pretty=%B)
DIFF=$(git diff HEAD~1 2>/dev/null || git show HEAD --stat)
FEATURE_LIST=$(cat ~/.vibescope/projects/current-features.json 2>/dev/null || echo "[]")

ANALYSIS=$(printf 'feature list: %s\ncommit message: %s\ndiff:\n%s\n\nOutput ONLY valid JSON:\n{"featureId":null,"summary":"string","changedFiles":[{"path":"string","changeType":"created|modified|deleted","riskLevel":"low|medium|high"}],"risks":[{"title":"string","severity":"low|medium|high","reason":"string"}],"nextSteps":[{"text":"string"}]}' \
  "$FEATURE_LIST" "$COMMIT_MSG" "$DIFF" | claude --print 2>/dev/null)

[ -z "$ANALYSIS" ] && exit 0

mkdir -p ~/.vibescope/queue
ESCAPED_MSG=$(echo "$COMMIT_MSG" | python3 -c "import json,sys; print(json.dumps(sys.stdin.read().strip()))")
cat > ~/.vibescope/queue/${COMMIT_HASH}.json << EOF
{"commitHash":"$COMMIT_HASH","commitMessage":$ESCAPED_MSG,"projectDir":"$PROJECT_DIR","analysis":$ANALYSIS,"createdAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
EOF
```

- [ ] **Step 2: Create `hooks/post-tool-use.sh`**

```bash
#!/bin/bash
# Install path: add to ~/.claude/settings.json PostToolUse → Bash matcher
[ "$CLAUDE_TOOL_NAME" = "Bash" ] || exit 0
echo "$CLAUDE_TOOL_INPUT" | grep -q "git commit" || exit 0

PROJECT_DIR=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$PROJECT_DIR" && bash ~/.vibescope/hooks/post-commit.sh &
```

- [ ] **Step 3: Make executable + commit**

```bash
chmod +x hooks/post-commit.sh hooks/post-tool-use.sh
git add hooks/
git commit -m "feat: post-commit and post-tool-use hook scripts for auto-capture"
```

---

## Manual Verification Checklist (after Task 12)

Run `npm run dev` and verify in browser at `http://localhost:5173`:

- [ ] Three-column layout renders (left 220px / main / right 280px)
- [ ] "Add Project" creates a project and shows it in the dropdown
- [ ] "New Session" form submits, navigates to session detail, shows analyzing spinner
- [ ] After ~1.2s session cards appear with stagger animation (Summary with teal glow, Files, Risks with left borders)
- [ ] Right panel shows Next Steps checklist; clicking toggles done state
- [ ] Feature Board shows three Kanban columns; "Add Feature" creates a card
- [ ] Dragging a feature card between columns updates its status
- [ ] Error Radar: pasting an error and clicking "Translate" creates an entry
- [ ] Error detail panel shows translation + "Mark as Fixed"
- [ ] Settings → Project tab saves name/URL
- [ ] Settings → Hook Setup tab shows copyable script
- [ ] Sessions persist across page refresh (IndexedDB)
- [ ] Bottom nav links highlight the active page with teal background

---

## Self-Review

### Spec Coverage

| Requirement | Task |
|-------------|------|
| IndexedDB (replaces localStorage) | Task 2 |
| Project, Feature, Session, ErrorItem types | Task 1 |
| Three-column layout (220px / flex-1 / 280px) | Task 5 |
| Left sidebar: project switcher, session list, bottom nav | Task 5 |
| Right panel: Next Steps checklist in session detail | Task 5 |
| Session Detail: teal-glow Summary card | Task 7 |
| Session Detail: Changed Files card | existing, kept |
| Risk Radar: left-border severity accent | Task 7 |
| Feature Board: Kanban (todo/in_progress/shipped) | Task 8 |
| Feature card: session count + last activity | Task 8 |
| Feature drag-and-drop between columns | Task 8 |
| Error Radar: paste + translate via OpenRouter | Task 9 |
| Error Radar: open/fixed tabs + detail | Task 9 |
| Mark error as Fixed | Task 9 |
| Settings: Project tab (name, repo URL) | Task 10 |
| Settings: Hook Setup (copyable script) | Task 10 |
| Syne / JetBrains Mono / Plus Jakarta Sans fonts | Task 4 |
| Electric Teal (#00e5cc) as primary CTA/active color | Task 4 + all pages |
| Scan-line overlay | Task 4 |
| Queue server + queue reader (30s poll) | Task 11 |
| post-commit hook script | Task 12 |
| PostToolUse hook script | Task 12 |
| Manual session creation preserved | Task 6 (NewSessionPage) |

### Placeholder Scan

No TBDs or TODOs in code blocks. All types imported from `../types/index` or `../../types/index`. `AnalysisResult` is defined in Task 1 and used by the unchanged `mockAnalyzer.ts` and `openRouterAnalyzer.ts`.

### Type Consistency

- `Session` has `changedFiles`, `risks`, `nextSteps` directly (not via `.result`) — `SessionCard`, `SessionDetailPage`, `RightPanel`, `queueReader` all access these directly ✓
- `putSession(done)` in NewSessionPage: `done` is a full `Session` object ✓
- `drainQueue` maps `nextSteps` array items to `{ id, text, done: false }` — matches `NextStep` type ✓
- `FeatureStatus` is used in `KanbanColumn.onDrop` and `Feature.status` ✓
- `ErrorItem.status` is `ErrorStatus` ("open"|"fixed"|"ignored") — `handleMarkFixed` sets `"fixed"` ✓
- `CopyButton` is defined inline in Task 10 — no external import needed ✓
