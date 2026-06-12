# VibeScope — Claude Code Guide

This file exists for Claude Code compatibility. The canonical repository instructions for coding agents are in [AGENTS.md](./AGENTS.md); keep this file aligned with that guide when changing project standards.

Electron + React 19 + TypeScript app that reads git commit hooks, analyses them with Claude, and displays commit history, risks, next steps, and feature tracking.

## Tech Stack

| Layer | Tool |
|-------|------|
| UI | React 19, TypeScript, CSS custom properties (no Tailwind in renderer) |
| Global state | Zustand (`useAppStore`) |
| Local/DB state | `useState` + `useDbWatch` |
| Database | IndexedDB via `idb` library |
| Build | electron-vite (Electron) / Vite (web) |
| Tests | Vitest |
| Shell hook | `hooks/post-commit.sh` (bash + embedded Python) |

## Project Structure

```
src/
  pages/          # Full-page views (SessionDetailPage, FeatureBoardPage, ErrorRadarPage, SettingsPage)
  components/
    layout/       # AppShell, LeftSidebar, RightPanel, ProjectSwitcher
    session/      # SessionHeader, ChangedFiles, RiskHeatmap, MyTake, SessionStates
    ui/           # Shared: Icons, Onboarding, SetupScreen, WaitingScreen, ErrorBoundary
  hooks/          # useDbWatch
  lib/            # db.ts, timeAgo.ts, heatmap.ts, queueReader.ts, config.ts
  store/          # useAppStore.ts (Zustand)
  types/          # index.ts — single source of truth for all types
hooks/
  post-commit.sh  # Git hook: captures diff → calls Claude → writes JSON to queue
server/
  queue-server.ts # Express server that reads queue files and writes to IDB
```

## State Architecture

**Two separate state systems — never mix them:**

| System | What it holds | How to update |
|--------|---------------|---------------|
| Zustand `useAppStore` | Navigation (currentView, selectedSessionId, activeProjectId), UI layout, theme, toast | `useAppStore()` setters |
| Component `useState` | DB-derived data (sessions, features, errors, projects) | Load on mount + reload on `useDbWatch` |

### Loading DB data in a component

```tsx
const [items, setItems] = useState<Item[]>([]);

useEffect(() => {
  if (!activeProjectId) return;
  getItemsByProject(activeProjectId).then(setItems);
}, [activeProjectId]);

useDbWatch(["items"], () => {
  if (!activeProjectId) return;
  getItemsByProject(activeProjectId).then(setItems);
});
```

`useDbWatch` fires whenever any `db.ts` function calls `notifyChange(store)` after a successful write. Never call `notifyChange` before `tx.done` or before a write resolves.

## React Patterns

### setState: functional updater vs snapshot

**Use functional updater** `setX(prev => ...)` when the new state depends on the previous state:

```tsx
// CORRECT — safe under React batching and concurrent mode
setFeatures(prev => prev.filter(f => f.id !== id));
setFeatures(prev => [...prev, newFeature]);
```

**Use snapshot** only when you compute one consistent new state from multiple inputs in a single synchronous block, and you are certain no concurrent setState can fire between reading and writing:

```tsx
// OK — handler reads features once, computes result, writes once
const newList = [...features.filter(...), updatedItem];
setFeatures(newList);
putFeature(updatedItem).catch(() => setFeatures(features)); // rollback to captured snapshot
```

**Never** call `setX(prev => ...)` just to read `prev` and then return it unchanged — that is a side-effect abuse. Read state before the updater if you need a stable reference.

### Side effects inside updaters

```tsx
// WRONG — putSession fires twice in React StrictMode
setDoneMap(prev => {
  putSession(updated); // side effect inside updater
  return { ...prev, [id]: true };
});

// CORRECT — side effect outside the updater
setDoneMap(prev => ({ ...prev, [id]: true }));
getSession(id).then(latest => {
  if (!latest) return;
  putSession({ ...latest, nextSteps: updated });
}).catch(() => setToast(...));
```

### Optimistic update pattern

For local IDB writes (the common case in this app):

```tsx
const original = items;
setItems(prev => prev.map(x => x.id === id ? updated : x)); // optimistic
putItem(updated).catch(() => {
  setItems(original); // rollback to pre-action snapshot
  setToast({ title: "Save failed", body: "...", sessionId: null });
});
```

The `original` snapshot is captured synchronously before `setItems`. This is safe because the rollback target is the state before this specific action, not the current state at catch time.

**React 19 alternative — `useOptimistic`:** React 19 provides a built-in hook for optimistic updates, designed primarily for server mutations via `startTransition`. If this app ever adds server-side writes, prefer `useOptimistic` over the manual pattern:

```tsx
const [optimisticItems, setOptimistic] = useOptimistic(items);

async function handleUpdate(updated: Item) {
  startTransition(async () => {
    setOptimistic(prev => prev.map(x => x.id === updated.id ? updated : x));
    await putItem(updated); // if this throws, React auto-reverts optimisticItems
  });
}
```

`useOptimistic` must be called inside a `startTransition`. For local-only IDB writes the manual pattern is simpler and sufficient.

### Effect with one-shot guard (prevents re-firing after rollback)

```tsx
const attemptedRef = useRef(false);

useEffect(() => {
  if (!session || session.viewedAt || attemptedRef.current) return;
  attemptedRef.current = true;
  const viewed = { ...session, viewedAt: new Date().toISOString() };
  setSession(viewed);
  putSession(viewed).catch(() => setSession(session));
}, [session?.id, session?.status, session?.viewedAt]);
```

Always use a ref guard when an effect's dependency array includes a value that the effect itself sets. Without the guard, a rollback changes the dep → re-fires the effect → infinite loop.

### Async effect with cancellation

```tsx
useEffect(() => {
  let cancelled = false;
  async function load() {
    const data = await fetchSomething();
    if (cancelled) return; // component unmounted or deps changed — discard stale result
    setData(data);
  }
  load();
  return () => { cancelled = true; };
}, [id]);
```

For HTTP requests, prefer `AbortController` so the in-flight request is actually cancelled, not just its result ignored:

```tsx
useEffect(() => {
  const controller = new AbortController();
  fetch(url, { signal: controller.signal })
    .then(r => r.json())
    .then(setData)
    .catch(err => { if (err.name !== "AbortError") setError(err); });
  return () => controller.abort();
}, [url]);
```

### Filtering and selectedId

When a component has both a filter and a selected item, always derive `selected` from the **full unfiltered list**, not from `filteredItems`:

```tsx
// CORRECT
const selected = items.find(x => x.id === selectedId);
const filtered = items.filter(x => matchesFilter(x));

// WRONG — selected disappears when filter hides it
const filtered = items.filter(x => matchesFilter(x));
const selected = filtered.find(x => x.id === selectedId); // ← bug
```

If you want the detail panel to hide when the item is not in the filtered view, do it explicitly with a condition in JSX, not by making `selected` depend on `filtered`.

When performing an optimistic status change (e.g. mark-as-fixed), preserve `selectedId` so the detail panel stays open until the user navigates away.

## IndexedDB Patterns

All DB access goes through `src/lib/db.ts`. Do not call `idb` directly from components.

### Single-record write

```ts
export async function putX(x: X): Promise<void> {
  const db = await getDb();
  await db.put("xs", x);
  notifyChange("xs"); // always after the write
}
```

### Multi-record transaction

```ts
const tx = db.transaction(["a", "b"], "readwrite");
await Promise.all([
  tx.objectStore("a").delete(id),
  ...items.map(x => tx.objectStore("b").put(x)),
  tx.done, // include tx.done here — idb library's canonical pattern
]);
notifyChange("a"); // always after the Promise.all resolves
notifyChange("b");
```

`tx.done` goes **inside** `Promise.all` — this is the `idb` library's own recommended pattern. It resolves when the transaction successfully commits, so `Promise.all` waits for both all individual operations and the commit in one shot.

**Never await non-IDB operations inside a transaction.** An IDB transaction auto-closes once there are no pending IDB requests in the microtask queue. A `fetch()`, `setTimeout`, or any non-IDB await in the middle of a transaction will close it prematurely:

```ts
// WRONG — fetch closes the transaction
const tx = db.transaction("items", "readwrite");
await tx.store.put(item);
await fetch("/api/sync"); // transaction closes here!
await tx.store.put(other); // TransactionInactiveError
```

If you need to mix IDB writes with network calls, do the network call first, then open the transaction.

### Schema changes

Add a new `if (oldVersion < N)` block in the `upgrade` callback. Never modify existing migration blocks.

## Shell Hook (`hooks/post-commit.sh`)

### Temporary files

Every temp file must be per-invocation scoped and cleaned up:

```bash
TMPFILE=$(mktemp /tmp/vs-claude-err.XXXXXX) || exit 1
trap 'rm -f "$TMPFILE"' EXIT  # single quotes: variable expands at exit, not at trap definition

claude --print 2>"$TMPFILE" || {
  # read only this run's stderr
  STDERR=$(cat "$TMPFILE")
  log_err_bash "$STDERR"
}
```

Never use a fixed path like `/tmp/vs-claude-err` — concurrent hook invocations from different repos will corrupt each other's output.

### Single logging path

The Python section has `log_err(text)` which writes to `~/.vibescope/hook.log`. Use only that for structured error logging. Do not duplicate the timestamp+append pattern in bash.

### Atomic file writes

Write to a `.tmp` file then `os.replace()` to the target. Never write directly to the destination — a crash mid-write leaves a corrupt file that blocks the next run.

## CSS / Design Conventions

### Custom properties (always use these, never hardcode colours)

```css
--text          /* primary text */
--text-mute     /* secondary/placeholder text */
--surface       /* page background */
--surface-2     /* card / panel background */
--surface-3     /* hover / highlight */
--border        /* divider lines */
--accent        /* interactive / active colour (user-configurable) */
```

### Class naming

Flat BEM-like: `component-element` or `component-element--modifier`. Examples: `sb-proj-item`, `cf-row`, `rp-section`. No deep nesting in class names.

### Empty states

Every list or panel that can be empty must show a descriptive message. Use `--text-mute` colour. The message should say **why** it's empty, not just "No items":

- "No sessions on this branch" — not "No sessions"
- "No matches" — when a search query filters everything out

### Toast for all save failures

Any `putX().catch(...)` that rolls back state must also call:

```tsx
setToast({ title: "Save failed", body: "Could not save — try again.", sessionId: null });
```

Never silently swallow a DB write failure.

## Types

`src/types/index.ts` is the single source of truth. Do not redefine types inline in components.

Fields typed as `string` (non-optional) in the type may be absent at runtime if written by an older hook version or a partial write. Guard at the **data entry point** (normalise in `getSession` / `putSession`), not in render:

```ts
// In db.ts — normalise on read
export async function getSession(id: string): Promise<Session | undefined> {
  const db = await getDb();
  const s = await db.get("sessions", id);
  if (!s) return undefined;
  return { nextSteps: [], ...s }; // fill missing array fields
}
```

This way render code never needs `?? []` defensively.

## Security

### XSS — `dangerouslySetInnerHTML` 規則

React 的 JSX 自動 escape 文字，**只有** `dangerouslySetInnerHTML` 會真正插入 HTML。規則：

```tsx
// WRONG — AI 回傳的內容直接插入 HTML
<div dangerouslySetInnerHTML={{ __html: session.summary }} />

// CORRECT — 先過 DOMPurify
import DOMPurify from "dompurify";
const safe = DOMPurify.sanitize(marked.parse(content));
<div dangerouslySetInnerHTML={{ __html: safe }} />
```

`dangerouslySetInnerHTML` 一律搭配 `DOMPurify.sanitize()`，沒有例外。AI 生成的純文字欄位（`summary`、`risks`、`nextSteps`）用 `{value}` JSX 插值即可，不需要 DOMPurify，也不應該用 `dangerouslySetInnerHTML`。

保持 DOMPurify 版本更新，因為瀏覽器行為改變可能引入新的 bypass。

參考：[OWASP XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)

---

### Electron — WebPreferences 設定

```ts
// electron/main.ts
webPreferences: {
  preload: path.join(__dirname, "../preload/index.js"),
  contextIsolation: true,  // 必須為 true — 隔離 renderer 與 Node.js 環境
  nodeIntegration: false,  // 必須明確寫 false，不依賴預設值
}
```

`contextIsolation: true` 讓 renderer 的 JS 無法存取 Electron/Node API。`nodeIntegration: false` 防止 renderer 直接使用 `require()`。兩者都要明確設定，不要依賴版本預設值。

透過 `contextBridge.exposeInMainWorld()` 暴露的 API 要最小化 — 只暴露 renderer 實際需要的操作，不要暴露原始 `ipcRenderer`。

參考：[Electron Security Tutorial](https://www.electronjs.org/docs/latest/tutorial/security)

---

### IPC Payload 驗證

Main process 收到 IPC 訊息時，要驗證來源與資料型態，不能盲目信任 renderer：

```ts
// electron/main.ts
ipcMain.on("vs-analysis-complete", (event, payload) => {
  // 驗證 sender 是否為預期的 webContents
  if (event.senderFrame?.url && !event.senderFrame.url.startsWith("file://")) return;
  // 驗證必要欄位存在且型態正確
  if (typeof payload?.sessionId !== "string") return;
  // ... 再繼續處理
});
```

---

### Shell Hook — Command Injection

Shell 腳本裡不要把外部資料插值進指令字串。目前 hook 用 `printf '%s' "$VAR"` 的方式把 commit message 和 diff 作為 positional argument 傳入，這是正確的做法：

```bash
# CORRECT — %s positional arg，不會被 shell 解讀
printf '... %s ...' "$COMMIT_MSG" "$DIFF_CAPPED" | claude --print

# WRONG — 直接插值到指令字串，可能注入
claude --print "analyze: $COMMIT_MSG"
```

即使 `printf` 是安全的，也不要在 hook 裡用 `eval` 或動態組合 shell 指令。

參考：[OWASP Command Injection](https://owasp.org/www-community/attacks/Command_Injection)

---

### 隱私風險 — Diff 傳送給 Claude

Commit diff 會被傳送到 Claude API。開發者應了解這個風險：

- 被刪除的程式碼（`-` 行）也會出現在 diff 裡
- 這些內容可能包含 API key、密碼、內部 URL、個人資訊
- 即使已從版本控制移除，這些內容仍會離開本機

**建議做法：**
- 提醒使用者在有敏感資料的 commit 後謹慎（例如剛移除了寫死的 key）
- 未來可加入 `.vibescope-ignore` 讓使用者排除特定檔案的 diff

---

## Testing

```
src/lib/__tests__/   # unit tests for pure functions (timeAgo, heatmap, etc.)
```

Run with `npm test`. Write tests for every function in `src/lib/` that has non-trivial branching. Do not mock IndexedDB in tests — test pure utility functions only; DB integration is validated by running the app.

## Running the App

```bash
npm run dev        # Electron app (full)
npm run dev:web    # Browser-only (Vite + queue server)
npm run test       # Vitest unit tests
npm run lint       # ESLint
```

## References

### React
- [useState — React 官方文件](https://react.dev/reference/react/useState)
- [useEffect — React 官方文件](https://react.dev/reference/react/useEffect)
- [useOptimistic — React 官方文件](https://react.dev/reference/react/useOptimistic)

### IndexedDB / idb
- [idb — GitHub (Jake Archibald)](https://github.com/jakearchibald/idb)
- [Using IndexedDB — MDN](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)

### Security
- [Electron Security Tutorial](https://www.electronjs.org/docs/latest/tutorial/security)
- [OWASP XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- [OWASP DOM-based XSS Prevention](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)
- [OWASP Command Injection](https://owasp.org/www-community/attacks/Command_Injection)
- [DOMPurify — GitHub (cure53)](https://github.com/cure53/DOMPurify)

### Shell Scripting
- [mktemp + trap — SixArm unix-shell-script-tactics](https://github.com/SixArm/unix-shell-script-tactics/tree/main/doc/temporary-file-using-mktemp-and-trap)
