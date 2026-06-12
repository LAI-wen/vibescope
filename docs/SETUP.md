# Setup

This guide gets a collaborator from a fresh clone to a running VibeScope dev environment.

## Requirements

- Node.js 20 or newer.
- npm.
- git.
- Python 3, required by `hooks/post-commit.sh`.
- Claude CLI available as `claude` if you want real commit analysis.

The app can run without commit analysis while developing UI, but hook-generated sessions will stay pending if `claude --print` is unavailable or out of quota.

## Install

```bash
npm install
```

Optional environment file:

```bash
cp .env.example .env.local
```

`VITE_OPENROUTER_API_KEY` is currently kept for analyzer experiments. The active hook path calls the local `claude` CLI.

## Run Electron App

```bash
npm run dev
```

Electron starts the renderer and a managed queue server. The server tries ports `3333`, `3334`, and `3335`, then exposes the chosen port to the renderer through IPC.

## Run Browser-Only Dev Mode

```bash
npm run dev:web
```

This starts:

- Vite renderer at `http://localhost:5173`.
- Queue server at `http://localhost:3333`.

If you change the queue server port manually, the renderer reads `localStorage["vs-queue-port"]`.

## Add a Watched Project

1. Open VibeScope.
2. Add a project with a local git repo path.
3. Go to Settings.
4. Install the post-commit hook.
5. Make a commit in the watched repo.
6. Wait for the queue server to drain the session into the app.

The hook writes files to `~/.vibescope/queue`. The app listens for server-sent events from `/notify` and also polls every 30 seconds.

## Useful Commands

```bash
npm run lint
npm run test
npm run build
npm run build:web
npm run dist
```

`npm run dist` builds the Electron app and packages it with electron-builder.

## Troubleshooting

If no sessions appear:

- Confirm the watched repo has `.git/hooks/post-commit`.
- Run `which claude`.
- Check `~/.vibescope/hook.log`.
- Check `~/.vibescope/queue` for pending JSON files.
- Confirm the queue server health endpoint responds at `/health`.

If the renderer cannot reach the queue server in browser mode:

- Make sure `npm run dev:web` is running.
- Confirm `localStorage["vs-queue-port"]` matches the server port.
- Set `VS_EXTRA_ORIGINS` when testing from a non-default origin.
