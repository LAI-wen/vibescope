# Architecture

VibeScope has three cooperating parts: an Electron/React app, a local queue server, and a git post-commit hook.

## Runtime Flow

```text
watched git repo
  -> .git/hooks/post-commit
  -> claude --print
  -> ~/.vibescope/queue/<commit>.json
  -> queue server /api/queue
  -> renderer drainQueue()
  -> IndexedDB
  -> React pages
```

The hook is intentionally best-effort. It should not block a developer from committing. If analysis fails, the hook still writes a pending queue item when possible.

## Electron

`electron/main.ts` owns the desktop shell:

- Creates the BrowserWindow.
- Starts the managed queue server through `electron/server.ts`.
- Keeps the app in the menu bar/tray.
- Sends native notifications.
- Exposes narrow IPC handlers to the renderer.

Security-sensitive BrowserWindow settings are explicit:

- `contextIsolation: true`
- `nodeIntegration: false`
- preload script through `electron/preload.ts`

## Renderer

The React app lives under `src/`.

- `src/App.tsx` applies theme tokens, connects to queue events, drains queue files, and wires global notification navigation.
- `src/pages/` contains full-page views.
- `src/components/` contains layout, session, and shared UI components.
- `src/store/useAppStore.ts` stores navigation and UI state.
- `src/lib/db.ts` is the only IndexedDB access layer.
- `src/lib/queueReader.ts` converts queue JSON into `Session` records.

## State Boundaries

VibeScope deliberately uses two state systems:

| State | Owner | Examples |
| --- | --- | --- |
| UI/global state | Zustand | current view, active project, selected session, toast, theme |
| DB-derived state | Component `useState` | sessions, features, errors, projects |

Components load DB-derived data on mount and refresh with `useDbWatch`. DB writes call `notifyChange(store)` only after the write or transaction has completed.

## IndexedDB

The database name is `vibescope`. Object stores:

- `projects`
- `features`
- `sessions`
- `errors`

Schema changes are versioned in `src/lib/db.ts`. Add a new `if (oldVersion < N)` block for migrations; do not edit old migration blocks.

## Queue Server

`server/queue-server.ts` is an Express server used by both Electron and browser-only dev mode.

Important endpoints:

- `GET /health`
- `GET /notify` for SSE drain events.
- `POST /notify` called by the hook after queue writes.
- `GET /api/queue`
- `DELETE /api/queue/:file`
- `POST /api/install-hook`
- `POST /api/hook-status`
- `POST /api/features`
- `POST /api/reanalyze-session`
- `GET /api/diff`
- `POST /api/detect-stack`
- `POST /api/generate-standards`
- `POST /api/write-claude-md`

Project paths accepted by server endpoints must resolve inside the user's home directory.

## Git Hook

`hooks/post-commit.sh` captures:

- commit hash
- commit message
- branch
- repo path
- capped diff
- optional Claude Code metadata
- synced feature list from `~/.vibescope/projects/current-features.json`

It calls `claude --print`, parses JSON with embedded Python, writes atomically to `~/.vibescope/queue`, then notifies the queue server.

## Data Model

Shared TypeScript types live in `src/types/index.ts`. Do not redefine domain types inside components.

Primary records:

- `Project`
- `Feature`
- `Session`
- `ErrorItem`

Render code should receive normalized data. If older records may miss a field, normalize at the data entry point instead of adding defensive render checks throughout the UI.

## Design Notes

Use `docs/superpowers/specs/` for design specs and `docs/superpowers/plans/` for implementation plans. Existing files in those directories document earlier product and UX decisions.
