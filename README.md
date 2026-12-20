# Herdr Configuration for Mobile Engineers

A ready-to-use Herdr setup for people who build **iOS and Android apps**.
It turns Herdr into a small mobile IDE: your terminals and AI coding agents on one side,
a **live iOS Simulator / Android Emulator pane** next to them, a file explorer with a code editor,
git status, open pull requests and a task list in the sidebar.

![Herdr for mobile engineers: an AI agent in the terminal, an iPhone simulator and an Android emulator side by side, the file explorer and the ClickUp tasks panel on the right](layouts/herdr-code-glass.png)

*One window, the whole mobile loop: a coding agent in the terminal (left), the iOS Simulator and Android Emulator
running side by side (middle), the project's files and git state plus your ClickUp tasks (right). Demo project and demo tasks.*

## What you get

| Feature | Where it lives |
|---|---|
| **Simulator pane** - run iOS Simulator and Android Emulator inside Herdr, tap/type/rotate, shut everything down with one key | `mods/herdr-sim`, `mods/herdr-sim-screen` |
| **Project logos per space** - each project in the sidebar shows its app icon (from `AppIcon.appiconset`, an Android launcher icon, ...) | `mods/logo-side`, `space-logos.example.json` |
| **Servers section** - dev servers and Docker containers started from a Herdr terminal show up in the sidebar | `mods/logo-side/servers.js` |
| **File explorer + editor** - quick open, search, git changes, syntax highlighting, VS Code style line shortcuts. Swift and Kotlin use the Java highlighter | `mods/files-grip`, `mods/viewer` |
| **Git changes / blame / diff** panel | `mods/changes`, `mods/changes-grip` |
| **Open PRs** panel (needs the [GitHub CLI](https://cli.github.com)) | `mods/open-prs` |
| **ClickUp tasks** panel in the top bar | `mods/clickup` |
| **AI usage panel** for Claude Code / Codex accounts (needs `ccswap`) | `mods/ccswap-watch` |
| **Notifications** as a banner that springs down from the top edge | `mods/my-toast` |
| **Themes**: `hexxt-glass` (default dark), `graphite-deep`, `atom-one-dark`, `hexxt-ayu`, `hexxt-theme`, `win98` | `themes/` |
| **Layouts**: `herdr-code-glass` (main one), `herdr-code`, `herdr-logos`, `terminals`, `main`, and a Windows 98 one just for fun | `layouts/` |

## Requirements

- macOS with Herdr installed (`herdr-app` on your `PATH`).
- For the **iOS Simulator**: Xcode with at least one simulator, and Node.js (`npx`) - the pane runs
  [`serve-sim`](https://www.npmjs.com/package/serve-sim) to stream the screen.
- For the **Android Emulator**: Android Studio / the Android SDK with an AVD. The SDK is found through
  `ANDROID_HOME`, `ANDROID_SDK_ROOT`, or `~/Library/Android/sdk`.
- Optional: `gh` for the PR panel, `ccswap` for the accounts panel, a ClickUp API token for the task panel.

## Install

Herdr reads its config from `~/.config/herdr-app`. **Back it up first.**

```bash
# 1. back up your current config
cp -R ~/.config/herdr-app ~/.config/herdr-app.backup

# 2. get this repo somewhere else
git clone https://github.com/01amine/Hedr-Configuration.git ~/herdr-config

# 3. copy it over your config (existing files with the same name are replaced)
rsync -a --exclude .git ~/herdr-config/ ~/.config/herdr-app/

# 4. check it and restart Herdr
herdr-app check
```

Then press `Cmd+Shift+L` in Herdr and pick the **herdr-code-glass** layout.
Want to keep it in sync with the repo? Clone straight into an empty `~/.config/herdr-app` instead of step 3.

`settings.json` sets the theme (`paper` for light, `hexxt-glass` for dark); change it in Herdr's settings or by hand.

### Set up the optional pieces

- **Project logos**: copy `space-logos.example.json` to `space-logos.json` and map your project folders to icon files.
  Paths can be relative to the project, so `.../AppIcon.appiconset/icon.png` just works.
- **ClickUp**: store your token in the macOS Keychain under the item name `herdr-clickup`.
  (An empty `mods/clickup/.demo` file switches the panel to made-up data for a quick look.)
- **Accounts panel**: install `ccswap` at `~/.local/bin/ccswap`, or remove the panel from the layout.

## Keyboard shortcuts

Defined in [`keys.json`](keys.json). The ones you will use most in `herdr-code-glass`:

| Key | Action |
|---|---|
| `Cmd+Shift+S` | Simulator pane on the right |
| `Cmd+Alt+S` | Simulator pane below |
| `Ctrl+Shift+S` | Simulator in the side panel |
| `Ctrl+Cmd+S` | Second device pane (picks a device no other pane shows) |
| `Ctrl+Cmd+X` | Shut down all simulators and emulators (asks first) |
| `Cmd+P` | Quick open file |
| `Cmd+Shift+F` / `Cmd+Shift+E` / `Ctrl+Shift+G` | Search / Explorer / Source control |
| `Cmd+B` | Toggle sidebar |
| `Cmd+D` / `Cmd+Shift+D` | Split pane right / down |
| `Cmd+Shift+Enter` | Zoom pane |
| `Cmd+Alt+Arrows` | Move between panes |
| `Cmd+Shift+L` | Switch layout |
| `Cmd+Shift+P` | Command palette |

In the editor (`mod:viewer`): `Cmd+S` save, `Cmd+/` comment, `Alt+Up/Down` move line,
`Alt+Shift+Up/Down` duplicate line, `Cmd+Shift+K` delete line, `Ctrl+G` go to line.

## Repository layout

```
settings.json     theme, font, zoom
keys.json         keyboard shortcuts (global, terminal, per layout, per mod)
programs.json     program icons
layouts/          window layouts (+ preview images)
themes/           colour themes
mods/             every panel, bar and menu (Herdr mods are plain JavaScript)
plans/            design notes for the ClickUp panel and the editor shortcuts
AGENTS.local.md   notes on how this setup is wired, for AI agents working on it
```

Run the mod tests with Node, for example `node mods/viewer/lines.test.mjs`.

## Not in this repo

Runtime state (`data/`, `telemetry/`, window and view state), files Herdr regenerates on update
(`AGENTS.md`, `*.d.ts`, `icons/`, `installed.json`) and personal files (`space-logos.json`, project logos)
are git-ignored. See [`.gitignore`](.gitignore).

## Credits and licenses

- `mods/herdr-sim*` is based on [wobsoriano/herdr-sim](https://github.com/wobsoriano/herdr-sim) (MIT, see
  `mods/herdr-sim/LICENSE`), with two local patches described in `AGENTS.local.md`.
- Many mods (`sheet-*`, `files`, `picker`, `menu`, `win98`, ...) are copies of, or are cloned from, mods that ship with Herdr.
  They stay under Herdr's own terms.
- `mods/win98/fonts` carry their own licenses (`LICENSE-MSSansSerif.txt`, `LICENSE-PxPlus.txt`).

Issues and pull requests are welcome, especially for Android/Kotlin and Flutter workflows.
