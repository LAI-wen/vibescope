# My Take — UX Redesign Spec

**Goal:** Give developers a first-class place to record their own decisions after reviewing a session's AI analysis, and surface those decisions prominently the next time they open the app.

**Problem solved:** Currently there is no place in the app where the user writes down what *they* decided to do next. AI Next Steps are suggestions, not decisions. Feature Board tasks are disconnected from sessions and from the moment decisions actually happen (right after reviewing a commit).

---

## Core Workflow

```
Commit → open session → read AI analysis → write My Take (decisions)
Next day → open app → auto-land on latest session → see My Take first → start working
```

Two use cases, same page, same session. No new page needed.

---

## Architecture

### What changes

| Area | Change |
|------|--------|
| `src/types/index.ts` | Add `myNote`, `myTasks` to `Session`; remove `tasks` from `Feature` |
| `src/pages/SessionDetailPage.tsx` | Add `MyTake` component; move it to top when content exists |
| `src/pages/FeatureBoardPage.tsx` | Remove task checklist from feature strip; strip shows sessions only |
| `src/lib/db.ts` | No changes needed — `putSession` already handles arbitrary fields |
| `src/index.css` | Add styles for My Take component |

### What stays the same

- Session list in sidebar (unchanged)
- Feature Board kanban drag & drop (unchanged)
- Feature strip sessions list (unchanged, just remove the tasks panel)
- All AI analysis cards: Summary, Changed Files, Risk Radar (unchanged)

---

## Data Model

```typescript
// Add to Session type
myNote?: string          // free-form observation (one line or paragraph)
myTasks?: MyTask[]       // user's action items for this session

type MyTask = {
  id: string
  text: string
  done: boolean
  fromAI: boolean        // true = imported from AI Next Steps; false = user-added
}
```

```typescript
// Remove from Feature type
tasks?: FeatureTask[]    // deleted — replaced by session-level myTasks
```

```typescript
// FeatureTask type — delete entirely
```

---

## Session Detail: My Take Component

### Position logic

- **No My Take written yet** → render below AI analysis cards (unobtrusive, invitation to write)
- **My Take has content** → render at the TOP of the page, before AI analysis cards

This means the page layout changes based on whether the user has engaged. First commit: AI analysis first. Return visit: your decisions first.

### My Take UI structure

```
┌─ My Take ──────────────────────────────────────────────┐
│                                                         │
│  [text input: "What I'm thinking…"]    ← myNote        │
│                                                         │
│  From AI — pick what matters:                           │
│  ☐  Add null guard to feature.tasks     [+ Add]        │
│  ☑  Fix drag-and-drop click conflict    [+ Add] ✓      │
│  ☐  Write unit test for toggle          [+ Add]        │
│                                                         │
│  My action items:                                       │
│  ☑  Fix drag-and-drop click conflict   ← fromAI: true  │
│  ☐  Also fix the inbox unassign bug    ← fromAI: false │
│  + Add item...                                          │
└─────────────────────────────────────────────────────────┘
```

**Interaction details:**

- **myNote**: single textarea, auto-saves on blur. Placeholder: "What I'm thinking…"
- **AI suggestions list**: shows all AI Next Steps from this session. Each has an "+ Add" button that copies it to myTasks with `fromAI: true`. Already-added items show a checkmark instead of the button.
- **myTasks list**: checkable list. Click text = toggle done. Each item has a delete button (×). 
- **"+ Add item..." input**: press Enter to add a new task with `fromAI: false`.
- All changes persist immediately via `putSession`.

### When My Take is empty

Show a subtle invitation card:

```
┌─ My Take ─────────────────────────────────────┐
│  ✏  What do you actually think about this?    │
│     Your decisions, not the AI's suggestions. │
│                        [Write my take →]       │
└────────────────────────────────────────────────┘
```

Clicking expands the full My Take form.

---

## Feature Board: Simplify Strip

Remove the TASKS panel from the feature detail strip. The strip becomes single-column: sessions list only.

**Before:**
```
┌─ Feature Name ─────────────────────────── × Close ─┐
│  TASKS              │  SESSIONS                     │
│  ☐ Do X             │  feat: something  abc1234 1d  │
│  + Add task...      │  fix: other thing def5678 3d  │
└─────────────────────────────────────────────────────┘
```

**After:**
```
┌─ Feature Name ─────────────────────────── × Close ─┐
│  SESSIONS                                            │
│  feat: something  abc1234  1d ago                   │
│  fix: other thing  def5678  3d ago                  │
└─────────────────────────────────────────────────────┘
```

Remove from `FeatureBoardPage.tsx`: `handleAddTask`, `handleToggleTask`, `newTaskText` state, and the tasks panel JSX.

---

## Spec Self-Review

- **Placeholders:** None.
- **Consistency:** `MyTask` type uses `fromAI: boolean` which is referenced consistently in UI and data model.
- **Scope:** Focused. Two files change substantively (SessionDetailPage, FeatureBoardPage). One type change (types/index.ts).
- **Ambiguity:** Position logic (top vs bottom) is determined by `session.myNote || session.myTasks?.length > 0`. This is unambiguous.
- **Edge case:** Sessions created before this change have no `myNote`/`myTasks` — they default to `undefined`, treated as empty, no migration needed.
