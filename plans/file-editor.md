# File editor with VS Code shortcuts (steps 1 and 2 done 2026-12-13; 3 not started)

Don't write an editor: `mods/viewer` already edits files opened from the Files panel
(highlighting, save, undo/redo, go to line, git diff/blame, drafts, changed-on-disk warning).
The work is keys and a few line commands.

## 1. Keys for `layout:herdr-code-glass` (keys.json only)
| Key | Command |
|---|---|
| cmd-p | mod.open:files-grip (quick open) |
| cmd-shift-f | logo-tabs.search |
| cmd-shift-e | logo-tabs.explorer |
| ctrl-shift-g | logo-tabs.scm |
| cmd-w | logo-tabs.close (asks before discarding edits) |
| cmd-b | logo-tabs.sidebar |

## 2. Line commands in the editor (`mod:viewer` keys)
cmd-/ comment, alt-up/down move line, shift-alt-up/down duplicate, cmd-shift-k delete line,
cmd-l select line, cmd-] / cmd-[ indent/outdent. Pure functions in `viewer/lines.js` with a
test, applied through `EditorState.value/selected_range/replace`.
First check that a `mod:viewer` key beats the global one (cmd-/, cmd-], cmd-[) and that
`replace` keeps undo. `viewer` comes from the herdr-code package, so edit it in place after a backup;
updating that package would overwrite the changes.

## 3. Find and replace
Test whether the native editor already answers cmd-f. If not, add a bar like `GotoLine`.

## Not possible
Multiple cursors (the editor has one selection), autocomplete, go to definition, rename,
errors as you type. Kotlin and Swift use the Java highlighter.
