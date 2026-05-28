# My Take UX Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "My Take" section to Session Detail where developers record their own decisions after reviewing AI analysis, and remove the now-redundant task checklist from the Feature Board strip.

**Architecture:** Three independent tasks: (1) update data types, (2) strip out Feature Board tasks, (3) add MyTake component to Session Detail. Each task is independently committable. No new pages, no new routes — only the two existing pages change.

**Tech Stack:** React 19, TypeScript, IndexedDB via `idb` (putSession already handles arbitrary fields), CSS custom properties matching existing design tokens.

---

## File Map

| File | Change |
|------|--------|
| `src/types/index.ts` | Add `MyTask` type + `myNote`/`myTasks` to `Session`; remove `FeatureTask` + `tasks` from `Feature` |
| `src/pages/FeatureBoardPage.tsx` | Remove task state/handlers/JSX; simplify strip to sessions-only |
| `src/pages/SessionDetailPage.tsx` | Add `MyTake` component; thread `onSessionUpdate` through `FullDetail` |
| `src/index.css` | Remove task strip CSS; add MyTake CSS |

---

## Task 1: Update Data Types

**Files:**
- Modify: `src/types/index.ts`

- [ ] **Step 1: Replace the types**

Open `src/types/index.ts`. Replace the entire file with:

```typescript
export type RiskLevel = "low" | "medium" | "high";
export type SessionStatus = "pending" | "analyzing" | "done" | "error";
export type FeatureStatus = "todo" | "in_progress" | "shipped";
export type ErrorStatus = "open" | "fixed" | "ignored";

export type Project = {
  id: string;
  name: string;
  repoPath?: string;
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

export type MyTask = {
  id: string;
  text: string;
  done: boolean;
  fromAI: boolean;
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
  projectDir?: string;
  featureId?: string;
  featureGuess?: string;
  title: string;
  commitHash?: string;
  commitMessage?: string;
  prompt?: string;
  aiResponse?: string;
  summary: string;
  changedFiles: ChangedFile[];
  risks: RiskItem[];
  nextSteps: NextStep[];
  myNote?: string;
  myTasks?: MyTask[];
  status: SessionStatus;
  createdAt: string;
  analysisNote?: string;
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
  | "feature-board"
  | "error-radar"
  | "settings";
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npx tsc --noEmit
```

Expected: errors about `FeatureTask` still being imported in `FeatureBoardPage.tsx`. That's fine — Task 2 fixes them.

- [ ] **Step 3: Commit**

```bash
git add src/types/index.ts
git commit -m "refactor: replace FeatureTask with MyTask, add myNote/myTasks to Session"
```

---

## Task 2: Clean Up Feature Board

**Files:**
- Modify: `src/pages/FeatureBoardPage.tsx`
- Modify: `src/index.css`

- [ ] **Step 1: Update the import line**

In `src/pages/FeatureBoardPage.tsx`, find line 12:
```typescript
import type { Feature, FeatureTask, Session, FeatureStatus } from "../types/index";
```
Replace with:
```typescript
import type { Feature, Session, FeatureStatus } from "../types/index";
```

- [ ] **Step 2: Remove task state and handlers**

Find and delete these two state declarations (around lines 111–112):
```typescript
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [newTaskText, setNewTaskText] = useState("");
```
Replace with (keep selectedFeatureId, drop newTaskText):
```typescript
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
```

Then delete the entire `handleToggleTask` function (lines ~139–151):
```typescript
  async function handleToggleTask(taskId: string) {
    if (!selectedFeatureId) return;
    const feature = features.find((f) => f.id === selectedFeatureId);
    if (!feature) return;
    const updated = {
      ...feature,
      tasks: (feature.tasks ?? []).map((t) =>
        t.id === taskId ? { ...t, done: !t.done } : t
      ),
    };
    setFeatures((fs) => fs.map((f) => (f.id === selectedFeatureId ? updated : f)));
    await putFeature(updated);
  }
```

And delete the entire `handleAddTask` function (lines ~153–161):
```typescript
  async function handleAddTask(text: string) {
    if (!selectedFeatureId) return;
    const feature = features.find((f) => f.id === selectedFeatureId);
    if (!feature) return;
    const task: FeatureTask = { id: nanoid(), text, done: false };
    const updated = { ...feature, tasks: [...(feature.tasks ?? []), task] };
    setFeatures((fs) => fs.map((f) => (f.id === selectedFeatureId ? updated : f)));
    await putFeature(updated);
  }
```

- [ ] **Step 3: Simplify the detail strip JSX**

Find the `{/* Detail strip */}` block (starts around line 323). Replace the entire block with this simplified version that has only sessions:

```tsx
      {/* Detail strip */}
      {selectedFeatureId && (() => {
        const feature = features.find((f) => f.id === selectedFeatureId);
        if (!feature) return null;
        const featureSessions = sessions.filter((s) => s.featureId === selectedFeatureId);
        return (
          <div className="fb-strip">
            <div className="fb-strip-header">
              <span className="fb-strip-header-name">{feature.name}</span>
              <button className="btn" onClick={() => setSelectedFeatureId(null)}>× Close</button>
            </div>
            <div className="fb-strip-sessions-only">
              <div className="fb-strip-section-h">Sessions</div>
              <div className="fb-strip-session-list">
                {featureSessions.length === 0 ? (
                  <div className="fb-strip-empty">No sessions assigned to this feature yet.</div>
                ) : (
                  featureSessions.map((s) => (
                    <button
                      key={s.id}
                      className="fb-strip-session-item"
                      onClick={() => navigateTo("session-detail", { sessionId: s.id })}
                    >
                      <span className="fb-strip-session-title">{s.title}</span>
                      <div className="fb-strip-session-meta">
                        {s.commitHash && (
                          <span className="fb-strip-session-hash">{s.commitHash.slice(0, 7)}</span>
                        )}
                        <span>{timeAgo(s.createdAt)}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        );
      })()}
```

- [ ] **Step 4: Update strip CSS**

In `src/index.css`, find the `.fb-strip-body` block and everything below it through `.fb-strip-task-input::placeholder`. Delete all of these rules:

```css
.fb-strip-body { ... }
.fb-strip-tasks { ... }
.fb-strip-sessions { ... }         /* old two-column version */
.fb-strip-task-list { ... }
.fb-strip-task-item { ... }
.fb-strip-task-item:hover { ... }
.fb-strip-task-item input[type="checkbox"] { ... }
.fb-strip-task-text { ... }
.fb-strip-task-text[data-done="true"] { ... }
.fb-strip-task-add { ... }
.fb-strip-task-input { ... }
.fb-strip-task-input:focus { ... }
.fb-strip-task-input::placeholder { ... }
```

And add this replacement (single-column sessions layout) in their place:

```css
.fb-strip-sessions-only {
  display: flex;
  flex-direction: column;
  max-height: 220px;
  overflow-y: auto;
}
```

Keep `.fb-strip-section-h`, `.fb-strip-session-list`, `.fb-strip-session-item`, `.fb-strip-session-item:hover`, `.fb-strip-session-item:last-child`, `.fb-strip-session-title`, `.fb-strip-session-meta`, `.fb-strip-session-hash` — these are unchanged.

- [ ] **Step 5: Verify TypeScript and visually test**

```bash
npx tsc --noEmit
```

Expected: no errors.

Open Feature Board, click a feature card — strip should appear with sessions only, no tasks panel.

- [ ] **Step 6: Commit**

```bash
git add src/pages/FeatureBoardPage.tsx src/index.css
git commit -m "refactor: remove task checklist from feature strip, sessions only"
```

---

## Task 3: Add MyTake to Session Detail

**Files:**
- Modify: `src/pages/SessionDetailPage.tsx`
- Modify: `src/index.css`

### 3a — Thread update callback through FullDetail

- [ ] **Step 1: Update FullDetail props and call site**

In `SessionDetailPage.tsx`, find where `FullDetail` is called inside the main `SessionDetailPage` return (around line 168):

```tsx
      ) : session.summary ? (
        <FullDetail session={session} />
      ) : (
```

Replace with:

```tsx
      ) : session.summary ? (
        <FullDetail
          session={session}
          onSessionUpdate={(updated) => {
            setSession(updated);
            putSession(updated);
          }}
        />
      ) : (
```

Then update the `FullDetail` function signature (around line 447):

```tsx
function FullDetail({ session }: { session: Session }) {
```

Replace with:

```tsx
function FullDetail({
  session,
  onSessionUpdate,
}: {
  session: Session;
  onSessionUpdate: (updated: Session) => void;
}) {
```

### 3b — Add MyTake component

- [ ] **Step 2: Add the MyTake component**

Add this entire component to `SessionDetailPage.tsx`, before the `ChangedFiles` function (around line 496):

```tsx
// ── My Take ───────────────────────────────────────────────────────────────────

function MyTake({
  session,
  onUpdate,
}: {
  session: Session;
  onUpdate: (updated: Session) => void;
}) {
  const [note, setNote] = useState(session.myNote ?? "");
  const [newItem, setNewItem] = useState("");
  const [open, setOpen] = useState(!!(session.myNote || (session.myTasks?.length ?? 0) > 0));

  function saveNote() {
    const trimmed = note.trim() || undefined;
    if (trimmed === session.myNote) return;
    onUpdate({ ...session, myNote: trimmed });
  }

  function addFromAI(step: { id: string; text: string }) {
    const already = (session.myTasks ?? []).some((t) => t.text === step.text);
    if (already) return;
    const task: MyTask = { id: crypto.randomUUID(), text: step.text, done: false, fromAI: true };
    onUpdate({ ...session, myTasks: [...(session.myTasks ?? []), task] });
  }

  function addOwn(text: string) {
    const task: MyTask = { id: crypto.randomUUID(), text, done: false, fromAI: false };
    onUpdate({ ...session, myTasks: [...(session.myTasks ?? []), task] });
  }

  function toggleTask(id: string) {
    onUpdate({
      ...session,
      myTasks: (session.myTasks ?? []).map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    });
  }

  function deleteTask(id: string) {
    onUpdate({ ...session, myTasks: (session.myTasks ?? []).filter((t) => t.id !== id) });
  }

  if (!open) {
    return (
      <div
        className="card span-2 my-take-invite"
        onClick={() => setOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && setOpen(true)}
      >
        <Icons.Edit size={13} stroke="var(--text-mute)" />
        <span className="my-take-invite-text">What do you actually think about this?</span>
        <span className="my-take-invite-sub">Your decisions, not the AI's suggestions</span>
      </div>
    );
  }

  const aiAddedTexts = new Set((session.myTasks ?? []).filter((t) => t.fromAI).map((t) => t.text));

  return (
    <div className="card span-2 my-take">
      <div className="card-h">
        <Icons.Edit size={13} />
        <span className="title">My Take</span>
        <span className="sub">your decisions</span>
      </div>
      <div className="card-body my-take-body">
        {/* Free-form note */}
        <textarea
          className="my-take-note"
          placeholder="What I'm thinking…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={saveNote}
        />

        {/* AI suggestions to accept/reject */}
        {session.nextSteps.length > 0 && (
          <div className="my-take-section">
            <div className="my-take-section-h">From AI — pick what matters</div>
            {session.nextSteps.map((step) => (
              <div key={step.id} className="my-take-ai-row">
                <span className="my-take-ai-text">{step.text}</span>
                {aiAddedTexts.has(step.text) ? (
                  <span className="my-take-ai-added">✓ Added</span>
                ) : (
                  <button className="btn" onClick={() => addFromAI(step)}>
                    + Add
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* My tasks */}
        {(session.myTasks ?? []).length > 0 && (
          <div className="my-take-section">
            <div className="my-take-section-h">My action items</div>
            {(session.myTasks ?? []).map((t) => (
              <div key={t.id} className="my-take-task-row">
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={() => toggleTask(t.id)}
                />
                <span className="my-take-task-text" data-done={String(t.done)}>
                  {t.text}
                </span>
                <button
                  className="my-take-task-del"
                  onClick={() => deleteTask(t.id)}
                  title="Remove"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Add own item */}
        <input
          className="my-take-add"
          placeholder="+ Add my own item…"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && newItem.trim()) {
              addOwn(newItem.trim());
              setNewItem("");
            }
            if (e.key === "Escape") setNewItem("");
          }}
        />
      </div>
    </div>
  );
}
```

Note: `MyTask` is already imported via `import type { Session, Feature, ChangedFile } from "../types/index"` — add `MyTask` to that import:

```typescript
import type { Session, Feature, ChangedFile, MyTask } from "../types/index";
```

### 3c — Wire MyTake into FullDetail

- [ ] **Step 3: Update FullDetail to render MyTake**

Replace the entire `FullDetail` function body with:

```tsx
function FullDetail({
  session,
  onSessionUpdate,
}: {
  session: Session;
  onSessionUpdate: (updated: Session) => void;
}) {
  const heatmap = buildHeatmap(session.changedFiles);
  const hasMyTake = !!(session.myNote || (session.myTasks?.length ?? 0) > 0);

  return (
    <div className="sd-grid">
      {/* My Take — top if has content */}
      {hasMyTake && <MyTake session={session} onUpdate={onSessionUpdate} />}

      {/* Summary card — spans 2 columns */}
      <div className="card span-2">
        <div className="card-h">
          <Icons.Brain size={13} />
          <span className="title">Summary</span>
          <span className="sub">AI generated</span>
        </div>
        <div className="card-body">
          <div className="sd-summary">
            <div className="lede">{session.summary}</div>
          </div>
        </div>
      </div>

      {/* Changed files card */}
      <div className="card">
        <div className="card-h">
          <Icons.Code size={13} />
          <span className="title">Changed files</span>
          <span className="sub">{session.changedFiles.length} files</span>
        </div>
        <div className="card-body" style={{ padding: 10 }}>
          <ChangedFiles
            files={session.changedFiles}
            commitHash={session.commitHash}
            projectDir={session.projectDir}
          />
        </div>
      </div>

      {/* Risk radar card */}
      <div className="card">
        <div className="card-h">
          <Icons.AlertTri size={13} />
          <span className="title">Risk radar</span>
          <span className="sub">file churn heatmap</span>
        </div>
        <div className="card-body">
          <RiskHeatmap heatmap={heatmap} risks={session.risks} />
        </div>
      </div>

      {/* My Take — bottom invitation if no content yet */}
      {!hasMyTake && <MyTake session={session} onUpdate={onSessionUpdate} />}
    </div>
  );
}
```

### 3d — Add CSS for MyTake

- [ ] **Step 4: Add MyTake CSS**

In `src/index.css`, find the `/* Risk Heatmap */` comment and add these rules immediately before it:

```css
/* My Take */
.my-take-invite {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 18px;
  cursor: pointer;
  transition: background 80ms;
}
.my-take-invite:hover { background: var(--hover); }
.my-take-invite-text {
  font-size: 13px;
  color: var(--text-dim);
}
.my-take-invite-sub {
  font-size: 12px;
  color: var(--text-faint);
  margin-left: auto;
}

.my-take-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 14px 18px;
}
.my-take-note {
  width: 100%;
  min-height: 60px;
  resize: vertical;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 8px 10px;
  font-size: 13px;
  font-family: var(--font);
  color: var(--text);
  outline: none;
  box-sizing: border-box;
}
.my-take-note:focus { border-color: var(--accent); }
.my-take-note::placeholder { color: var(--text-faint); }

.my-take-section { display: flex; flex-direction: column; gap: 4px; }
.my-take-section-h {
  font-size: 10px;
  font-weight: 600;
  color: var(--text-mute);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 2px;
}

.my-take-ai-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 5px 0;
  border-bottom: 1px solid var(--border);
}
.my-take-ai-row:last-child { border-bottom: none; }
.my-take-ai-text {
  flex: 1;
  font-size: 12.5px;
  color: var(--text-dim);
  line-height: 1.45;
}
.my-take-ai-added {
  font-size: 11px;
  color: var(--green);
  white-space: nowrap;
  padding-top: 2px;
}

.my-take-task-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}
.my-take-task-text {
  flex: 1;
  font-size: 12.5px;
  color: var(--text);
}
.my-take-task-text[data-done="true"] {
  color: var(--text-faint);
  text-decoration: line-through;
}
.my-take-task-del {
  background: none;
  border: none;
  color: var(--text-faint);
  cursor: pointer;
  font-size: 14px;
  padding: 0 2px;
  line-height: 1;
  opacity: 0;
  transition: opacity 80ms;
}
.my-take-task-row:hover .my-take-task-del { opacity: 1; }

.my-take-add {
  background: none;
  border: none;
  border-bottom: 1px solid var(--border);
  padding: 6px 0;
  font-size: 12.5px;
  color: var(--text);
  font-family: var(--font);
  width: 100%;
  outline: none;
}
.my-take-add::placeholder { color: var(--text-faint); }
.my-take-add:focus { border-color: var(--accent); }
```

- [ ] **Step 5: Verify TypeScript and test**

```bash
npx tsc --noEmit
```

Expected: no errors.

Open any session with AI-analyzed content:
1. Scroll to bottom — should see "What do you actually think about this?" invitation card
2. Click it — expands to full My Take form
3. Click "+ Add" on an AI Next Step — it should appear in "My action items"
4. Type a note in the textarea, click away — should persist (reload page to confirm)
5. Close and reopen the session — My Take should now appear at the TOP

- [ ] **Step 6: Commit**

```bash
git add src/pages/SessionDetailPage.tsx src/index.css
git commit -m "feat: add My Take to session detail — capture developer decisions post-commit"
```

---

## Self-Review

**Spec coverage:**
- ✅ myNote + myTasks on Session type
- ✅ MyTask type with fromAI field
- ✅ Feature.tasks removed, FeatureTask removed
- ✅ My Take position: top if content, bottom (invitation) if empty
- ✅ Free-form text (myNote)
- ✅ AI suggestions shown with "+ Add" button
- ✅ Own items addable via input
- ✅ Tasks checkable and deletable
- ✅ All persisted immediately via putSession
- ✅ Feature strip simplified to sessions-only

**Placeholders:** None.

**Type consistency:** `MyTask` defined in Task 1, imported in Task 3. `fromAI: boolean` used consistently. `crypto.randomUUID()` used (already available in the codebase, no new import needed).

**Edge cases:** Sessions with no `myTasks`/`myNote` (legacy or new) default to `undefined`, treated as empty — no migration needed. The `??` null-coalescing guards handle this throughout.
