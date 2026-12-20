# This machine's Herdr setup

- Theme: `themes/graphite-deep.json`, a darker copy of graphite, used for dark mode via
  `settings.json` `"theme": { "light": "paper", "dark": "graphite-deep" }`.
- Layout `herdr-logos` (clone of `main`) uses the mod `logo-side` (clone of `sheet-side`)
  so each space shows its project logo. Logos are set in `space-logos.json`; the
  `/herdr-maintain` Claude skill (`~/.claude/skills/herdr-maintain/SKILL.md`) explains
  how it works and how to maintain it. Don't edit the shipped `sheet-side` for this.
- The same sidebar has a **Servers** section under Agents (`mods/logo-side/servers.js`):
  TCP listeners whose process tree leads to a Herdr terminal, never ones under an agent
  (Claude Code, omp, Codex, ...), plus Docker containers a terminal started. Naming and
  filtering rules are pure functions in `detect.js`; run
  `node ~/.config/herdr-app/mods/logo-side/detect.test.mjs` after changing them.
- Notifications use `mods/my-toast` (layout root `"toast": "my-toast"` in `herdr-logos`): a dark banner
  fused to the top edge that springs down. Herdr's toast frame can't move, so the mod reopens each
  notification as a frameless window (see the comment at the top of its `main.js`).
- The active layout is `herdr-code-glass`. Its top bar (`mods/logo-tabs`) has a **Tasks** panel: ClickUp
  tasks from `mods/clickup` (plan: `plans/clickup-integration.md`). Token: Keychain item `herdr-clickup`.
  After changes run `herdr-app check`, `model.test.mjs` and `api.test.mjs`. An empty file
  `mods/clickup/.demo` switches to made-up data; delete it and `.cache.json` afterwards.
- **Simulator** (from github.com/wobsoriano/herdr-sim, installed 2026-12-13): mods `herdr-sim` and
  `herdr-sim-screen`; the Simulator button in `mods/logo-tabs` toggles a pane
  (`sim-pane.js`; right-click opens it below). Keys under `layout:herdr-code-glass`: `⌘⇧S` pane
  right, `⌘⌥S` pane below, `⌃⇧S` side panel (the hidden `p-sim` block), `⌃⌘S` a second device pane. `herdr-sim/main.js` is also
  patched so a pane opened with `props.second` defaults to a device no other view shows. Two local patches in `mods/herdr-sim/main.js`, needed again after any
  update from the repo: `hidden()` looks for `p-sim`, and the stream request is HTTP/1.0 (with 1.1
  the body is chunked and frames are corrupt). Backup: `backup-before-herdr-sim-20261213/`.
- Simulator extras: the device menu has "Shut down <device>" / "Shut down all"; `⌃⌘X` or the palette
  asks first (`my-confirm`), then shuts down all. The pane boots Android with `-gpu host`.
- File editor: line commands in `mods/viewer/lines.js` (test: `node lines.test.mjs`), keys under
  `mod:viewer`; `viewer/main.js` and `text.js` are patched. Plan: `plans/file-editor.md`.
