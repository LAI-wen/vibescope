# Security Notes

VibeScope is local-first, but it handles sensitive developer data: git diffs, commit messages, repo paths, local files, and AI-generated text. Treat security and privacy changes as high review priority.

## Diff Privacy

The post-commit hook sends a capped git diff to the configured analysis CLI. A diff may include:

- Deleted secrets.
- Internal URLs.
- Personal data.
- Proprietary source code.
- Credentials that were removed in the commit.

Do not use VibeScope on commits containing sensitive material unless that risk is acceptable. A future `.vibescope-ignore` mechanism should let users exclude paths from analysis.

## Electron Renderer Isolation

BrowserWindow settings must remain explicit:

```ts
webPreferences: {
  preload: path.join(__dirname, "../preload/index.js"),
  contextIsolation: true,
  nodeIntegration: false,
}
```

Expose only narrow APIs from preload. Do not expose raw `ipcRenderer` to the renderer.

## IPC Validation

The main process must validate renderer IPC payloads before using them. This is especially important for:

- Notification payloads.
- Navigation session IDs.
- File picker results.
- Queue server port handoff.

When adding IPC channels, validate source and payload shape in `electron/main.ts` or the narrowest owning module.

## XSS

React JSX escapes interpolated text. Prefer normal JSX interpolation for AI-generated summaries, risks, and next steps.

If HTML rendering is needed, sanitize first:

```tsx
import DOMPurify from "dompurify";

const safe = DOMPurify.sanitize(marked.parse(content));
return <div dangerouslySetInnerHTML={{ __html: safe }} />;
```

Never pass AI output, markdown output, diffs, commit messages, or repo content directly to `dangerouslySetInnerHTML`.

## Queue Server Boundaries

The queue server accepts local HTTP requests. Keep these protections intact:

- Restrict CORS to known dev origins.
- Resolve project paths and require them to stay under the user's home directory.
- Validate commit hashes as hex strings before calling git.
- Resolve queue file deletes inside `~/.vibescope/queue`.
- Keep responses JSON-only.

Avoid adding endpoints that execute arbitrary shell strings. Prefer command + argument arrays with `spawn`.

## Hook Safety

The hook must:

- Use per-run temporary files from `mktemp`.
- Clean temporary files with `trap`.
- Write queue JSON through `.tmp` + atomic replace.
- Avoid `eval`.
- Pass external data through positional arguments or environment variables.
- Keep logging on the single `~/.vibescope/hook.log` path.

The hook should be best-effort and should not prevent commits when analysis fails.

## Dependencies

Keep DOMPurify and Electron current. Browser and Electron behavior can change in ways that affect XSS and renderer isolation.

Useful references:

- [Electron Security Tutorial](https://www.electronjs.org/docs/latest/tutorial/security)
- [OWASP XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- [OWASP Command Injection](https://owasp.org/www-community/attacks/Command_Injection)
- [DOMPurify](https://github.com/cure53/DOMPurify)
