# VibeScope

VibeScope is a local-first Electron app for tracking what happened after each git commit. A post-commit hook captures commit metadata and a capped diff, asks the local Claude CLI to analyze it, then the app turns the result into commit sessions, risk notes, next steps, and feature tracking.

![VibeScope screenshot](./vs-live.png)

## What It Does

- Captures commits from any registered local git repo.
- Summarizes what changed and why.
- Flags changed files and risks by severity.
- Suggests concrete next steps.
- Groups sessions by project, branch, and feature.
- Stores app data locally in IndexedDB.
- Runs as an Electron menu bar app, with a browser-only dev mode.

## Tech Stack

| Layer | Tool |
| --- | --- |
| Desktop shell | Electron + electron-vite |
| Renderer | React 19 + TypeScript |
| Styling | CSS custom properties, no Tailwind in renderer |
| App state | Zustand |
| Local database | IndexedDB via `idb` |
| Queue bridge | Express server |
| Tests | Vitest |
| Commit capture | `hooks/post-commit.sh` |

## Quick Start

```bash
npm install
npm run dev
```

For browser-only development:

```bash
npm run dev:web
```

Then add a project in the app and install the hook from Settings. The hook expects the `claude` CLI to be available on your PATH.

## Project Layout

```text
src/
  components/    Shared UI, layout, and session components
  hooks/         Browser event and IndexedDB watch hooks
  lib/           IndexedDB, queue reader, config, utility functions
  pages/         Full-page app views
  store/         Zustand navigation/UI state
  types/         Shared TypeScript types
electron/        Electron main/preload and managed queue server startup
hooks/           Git hooks installed into watched repos
server/          Express queue server for web/dev mode
docs/            Architecture, setup, security, and implementation notes
```

## Documentation

- [Docs Index](./docs/README.md)
- [Setup](./docs/SETUP.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Security Notes](./docs/SECURITY.md)
- [Contributing](./CONTRIBUTING.md)
- [Agent Instructions](./AGENTS.md)

## Common Commands

```bash
npm run dev        # Electron app
npm run dev:web    # Vite renderer + queue server
npm run test       # Vitest
npm run lint       # ESLint
npm run build      # Electron build
npm run build:web  # Browser build
```

## Local Data

VibeScope keeps runtime data out of git:

- IndexedDB in the browser/Electron renderer profile.
- Queue files under `~/.vibescope/queue`.
- Hook logs under `~/.vibescope/hook.log`.
- Feature sync metadata under `~/.vibescope/projects`.

Commit diffs are sent to the configured analysis CLI, so avoid using VibeScope on commits that contain secrets or sensitive data.
