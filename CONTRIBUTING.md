# Contributing

Thanks for helping with VibeScope. This repo is still early, so the best collaboration style is small, focused changes with clear verification notes.

## Before You Start

1. Read [README.md](./README.md) for the app overview.
2. Read [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) before touching data flow, queue handling, Electron, or hook behavior.
3. Read [AGENTS.md](./AGENTS.md) before using Codex or another coding agent in this repo.
4. Create a branch from `main`.

## Development Setup

```bash
npm install
npm run dev
```

Use `npm run dev:web` when you only need the renderer and queue server in a browser.

## Expected Checks

Run the narrowest useful check while developing, then run these before opening a PR:

```bash
npm run lint
npm run test
npm run build
```

If a command cannot run locally, mention why in the PR.

## Code Guidelines

- Keep all shared types in `src/types/index.ts`.
- Keep all IndexedDB access inside `src/lib/db.ts`.
- Use Zustand only for navigation, layout, theme, toast, and active project state.
- Use component state for DB-derived lists and reload with `useDbWatch`.
- Put side effects outside React state updaters.
- Use functional state updaters when the new value depends on previous state.
- Show a toast for every save failure that rolls back optimistic state.
- Use CSS custom properties from `src/index.css`; do not introduce Tailwind classes in renderer UI.
- Sanitize all `dangerouslySetInnerHTML` content with DOMPurify.

## Pull Request Checklist

- Describe the behavior change, not just the files changed.
- Include screenshots or screen recordings for visible UI changes.
- List the commands you ran.
- Call out security, privacy, or data migration impact.
- Keep generated output, build output, local queue files, and archives out of git.

## Commit Hook Notes

The VibeScope hook is installed into watched repos, not into this repo automatically. The hook writes JSON queue files to `~/.vibescope/queue`, and the app drains them into IndexedDB.

Do not commit real queue files, hook logs, local `.env` files, or packaged app artifacts.
