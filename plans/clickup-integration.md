# ClickUp in Herdr — plan

Status: built on 2026-12-13 in `mods/clickup/` and connected to the real account (reads only so far).
Differences from the plan below: every refresh fetches all my open tasks (no
changes-only fetch), and assignees are shown but not editable.
Done already: the Nutrition tab and its panel are removed (see "Undo" at the end).

## The idea

Herdr is where the agents run; ClickUp is where the work is listed. The mod closes
that gap: see what is assigned to me, change it, and start working on a task
without leaving the window.

Three uses, in order of how often they happen:

1. **Glance**: what is mine, what is due, what is in progress.
2. **Update**: move status, change priority or due date, comment, create a task.
3. **Start**: turn a task into a branch and an agent tab, and see which tab is on which task.

(3) is what a browser tab of ClickUp cannot do.

## Surfaces

| Surface | Opened by | Content |
|---|---|---|
| Side panel "Tasks" | top-right button, where Nutrition was | compact list of my open tasks |
| Full tab | panel's expand button, palette | List and Board views, filters |
| Task dialog | click a task | details, edit, comments, start work |
| New task dialog | `+`, palette | create |

The panel is 280 to 900 px wide, too narrow for a board, so the board lives in a tab
(`tab.new {mod: "clickup", props: {view: "board"}}`).

### Panel

```
Tasks                           ↻  ⤢  +
OVERDUE · 1
 ● Fix call re-entry            Dec 11
IN PROGRESS · 2
 ● Orders refund sheet iOS           Dec 15
 ● MLS key replenishment
TO DO · 4
 ▸ …
```

Dot = priority colour. Clicking the dot changes status; clicking the row opens the dialog.

### Full tab, List view

- Columns: title, status, priority, due date, ClickUp list.
- Group by: status (default), due date, priority, list.
- Search box, filters (list, status, priority), "show closed" toggle.
- Keyboard: ↑↓ move, Enter open, `c` new, `s` status, `/` search, `r` refresh.

### Full tab, Board view

```
 TO DO (4)        IN PROGRESS (2)    REVIEW (1)       DONE
┌────────────┐   ┌────────────┐     ┌────────────┐
│ Title      │   │ Title      │     │ Title      │
│ ● Dec 15   │   │ ● agent ⟳  │     │ PR #386    │
└────────────┘   └────────────┘     └────────────┘
```

- Drag a card to another column to change its status.
- **Statuses differ per ClickUp list.** One list selected: its exact statuses and order.
  "All lists": columns are merged by status name; a drop is refused when the card's
  list has no such status, and those columns dim while dragging.
- Closed tasks: last 7 days only, in the Done column.

### Task dialog

Title, status, priority, due date, assignees, Markdown description, last comments
and a comment box. Buttons: **Start work**, **Open in ClickUp**, **Copy ID**.

### New task dialog

List (defaults to the last used one), title (required), description, status,
priority, due date, assignee (defaults to me). `⌘Enter` creates.

## Start work

A confirm dialog shows, all editable:

- Space / folder (defaults to the current space).
- Branch: `CU-<taskid>-short-title`, optionally as a git worktree. ClickUp's GitHub
  integration links a branch or PR carrying `CU-<taskid>`, if it is enabled.
- The first message for the agent, built from title + description.
- Checkbox: move the task to "in progress".

Confirm runs `tab.new {folder, argv: ["claude"], task: <message>, name}` and records
`tabId → taskId`. The card then shows the tab's live status (working, blocked, done),
and clicking it selects the tab. When the agent is done, the mod *offers* to move the
task to review; it never changes ClickUp on its own.

**Safety:** task text is written by other people and can contain instructions aimed at
an agent. So the message is always shown before it is sent, and nothing auto-starts.

## ClickUp API (v2, `https://api.clickup.com/api`)

| Need | Call |
|---|---|
| Who am I | `GET /v2/user` |
| Workspaces | `GET /v2/team` |
| My tasks | `GET /v2/team/{team}/task?assignees[]={me}&subtasks=true&include_markdown_description=true&page=0` |
| Changes only | same, plus `date_updated_gt={ms}&include_closed=true` |
| Lists for "new task" | `GET /v2/team/{team}/space`, `/v2/space/{id}/folder`, `/v2/folder/{id}/list`, `/v2/space/{id}/list` |
| A list's statuses | `GET /v2/list/{id}` → `statuses[]` |
| People | `GET /v2/list/{id}/member` |
| Create | `POST /v2/list/{id}/task` — `name`, `markdown_content`, `status`, `priority`, `due_date` (ms), `assignees: [id]` |
| Update | `PUT /v2/task/{id}` — same fields, but `assignees: {add: [], rem: []}` |
| Comments | `GET` / `POST /v2/task/{id}/comment` (`comment_text`, `notify_all`) |

- Auth: header `Authorization: pk_…` (personal token, no "Bearer").
- Rate limit: 100 requests/min on Free, Unlimited and Business plans; 429 with
  `X-RateLimit-Reset`.
- 100 tasks per page, `page` starts at 0.

To confirm against the real API in phase 0 (the docs do not say):

- End of pagination (assume: fewer than 100 results).
- Priority numbers (assume 1 urgent, 2 high, 3 normal, 4 low).
- Whether `list/{id}/member` misses people who only inherit access (the docs say it
  returns explicit members only). If so, take members from `GET /v2/team`.

## Design

### Files

```
~/.config/herdr-app/mods/clickup/
  mod.json       place "none"; palette: Open tasks, Open board, New task, Refresh
  main.js        picks the view from props (panel, tab, task, new, start)
  api.js         fetch wrapper: auth, errors, 429 backoff, paging
  store.js       cache, sync, optimistic writes (shared by all copies)
  model.js       pure functions: grouping, board columns, due labels, branch name
  panel.js  list.js  board.js  task.js  create.js  start.js
  model.test.mjs api.test.mjs
  clickup.svg
```

A new mod of its own. The only edits elsewhere: `logo-tabs` (a fourth panel button)
and a `p-clickup` block in `herdr-code-glass.json`.

### Token

Kept in the macOS Keychain, never in the mod, a layout or `localStorage`.
You run this once; it prompts for the token, so it stays out of shell history:

```sh
security add-generic-password -a "$USER" -s herdr-clickup -w
```

The mod reads it with `exec("security", ["find-generic-password", "-s", "herdr-clickup", "-w"])`
and keeps it in memory. No token or a 401 shows a setup screen with these steps.

### Sync

- Show the cache from `localStorage` at once, then refresh.
- Changes-only fetch every 60 s while the window is visible; full fetch every
  15 min and on `↻`, which is what drops deleted and reassigned tasks.
- Lists, statuses and members cached for 1 hour.
- One fetch in flight across all copies (panel and tab share the data).

### Writes

Update the card at once, send the request, roll back with a toast on failure.
While a write is pending, a refresh must not overwrite that task.
Creating is not optimistic: wait for the ID. Never retry a create automatically,
to avoid duplicates. No offline queue.

### Drag and drop

No built-in card drag exists; use `on_mouse_down` + `on_window_mouse_move` /
`on_window_mouse_up`, the pattern `meals/grip.js` uses for panels. A 5 px threshold
separates click from drag. Status is also changeable by menu, so the board does not
depend on dragging.

## Phases

| # | Delivers | Done when | Rough size |
|---|---|---|---|
| 0 | token, `api.js`, a probe of real data | unknowns above answered; your statuses known | 0.5 day |
| 1 | read-only panel, top-right button, open in ClickUp | panel matches "assigned to me" in ClickUp | 1 day |
| 2 | task dialog, status/priority/due, comments, create | a task created and updated shows correctly in ClickUp | 1–1.5 days |
| 3 | full tab: list view, filters, keyboard | usable without the mouse | 1 day |
| 4 | board with drag and drop | drop changes status; invalid drop refused; failure rolls back | 1 day |
| 5 | start work, tab ↔ task link, agent status on cards | one click from task to agent on its own branch | 1 day |

Each phase ends with `herdr-app check`, the `.test.mjs` files, and a look at the live window.
Write tests use a scratch ClickUp list, not a real one.

## Later, not in this plan

Notifications when a task is assigned to me, "create task from selected terminal
text", time tracking, attaching the PR to the task.

Left out on purpose: custom fields, subtask editing, Docs, goals, deleting tasks.

## Decisions for you

| Question | Assumed |
|---|---|
| Which workspace, and all lists or some? | all lists in one workspace |
| Do Project tasks already live in ClickUp with a GitHub integration? | yes to the first, unknown to the second |
| Board in a full tab, or a wide side panel? | full tab |
| Start work: worktree by default? | no, a checkbox |
| Show tasks I created but am not assigned to? | no |

## Undo the Nutrition removal

Originals are in `~/.config/herdr-app/backup-before-removing-nutrition-20261213/`
(`main.js` and `mod.json` go to `mods/logo-tabs/`, the two JSON files to `layouts/`).
`mods/meals/` was not touched.
