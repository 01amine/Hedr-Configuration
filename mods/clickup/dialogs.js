// The dialogs: a task, a new task, start work on a task.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, TextView, TextareaState, Textarea } from "gpui-base";
import { theme, props, closeOverlay, run, exec, spaces, knownAgents, home, checking, notify } from "herdr";
import * as store from "./store.js";
import { PRIORITIES, dateInput, parseDue, taskKey, branchName, tabName, startMessage, progressStatus, reviewStatus, isDone, key } from "./model.js";
import { button, chip, iconButton, priorityColor, statusDot, scroller, field, textState, statusMenu, priorityMenu, openMenu, withMenu, measured, act, stop, ground } from "./ui.js";
import { openStart, taskTab, showTab } from "./open.js";

// Closing cancels the dialog's requests, so it waits for a write that is on its way.
function close() {
  if (store.writing()) {
    notify({ title: "ClickUp", body: "Still saving, close again in a moment" });
    return false;
  }
  closeOverlay(props().overlay);
  return true;
}

function frame(view, t, id, title, body, foot) {
  const root = v_flex().id(id).relative().size_full().min_h(0).rounded(16).bg(ground(t)).border_1().border_color(t.border)
    .text_color(t.foreground).text_size(13)
    .on_key_down((e, cx) => {
      if (e.key !== "escape") return;
      cx.stop_propagation();
      if (view.menu) { view.menu = null; cx.notify(); } else if (!view.saving) close();
    })
    .child(h_flex().h(44).flex_none().px(16).gap(8).items_center()
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(title))
      .child(iconButton(t, `${id}-close`, svg("mods/pane/close.svg").size(13), "Close (Esc)", () => close())))
    .child(body)
    .child(foot);
  return withMenu(view, t, measured(view, root));
}

const label = (t, text) => div().text_size(11).text_color(t.dim).child(text);

function textarea(t, state, height) {
  return div().h(height).flex_none().px(10).py(6).rounded(8).bg(t.raised)
    .child(Textarea.new(state).w_full().h_full().text_size(12.5).text_color(t.foreground));
}

export class TaskDialog {
  init(cx) {
    this.id = props().id;
    this.comments = null;
    this.editing = false;
    this.problem = null;
    this.comment = textState("", "Write a comment, Enter to send", (cx) => this.send(cx));
    const task = store.taskById(this.id);
    this.dueText = textState(dateInput(task?.due), "YYYY-MM-DD, tomorrow, +3", (cx) => this.saveDue(cx));
    if (checking()) return;
    act(cx, async (cx) => {
      try {
        const { task, comments } = await store.detail(this.id);
        this.loaded = task;
        this.comments = comments;
        this.dueText.set_value(dateInput(task.due));
      } catch (e) {
        this.problem = String(e?.message ?? e);
      }
    });
  }

  task() {
    return store.taskById(this.id) ?? this.loaded;
  }

  saveDue(cx) {
    const task = this.task(), due = parseDue(this.dueText.value());
    if (due === undefined) return notify({ title: "ClickUp", body: "Dates look like 2026-12-20, tomorrow or +3", level: "warning" });
    act(cx, async () => {
      await store.setDue(task, due);
      this.dueText.set_value(dateInput(due));
    });
  }

  send(cx) {
    const text = this.comment.value().trim();
    if (!text || this.saving) return;
    this.saving = true;
    act(cx, async () => {
      try {
        this.comments = await store.addComment(this.id, text);
        this.comment.set_value("");
      } finally {
        this.saving = false;
      }
    });
  }

  edit(cx) {
    const task = this.task();
    this.title = textState(task.name, "Title");
    this.text = TextareaState.new({ value: task.description, rows: 12 });
    this.editing = true;
    cx.notify();
  }

  saveText(cx) {
    const task = this.task(), name = this.title.value().trim(), description = this.text.value();
    const patch = {}, fields = {};
    if (name && name !== task.name) patch.name = fields.name = name;
    // Only a changed description is sent: saving Markdown back can lose ClickUp's own formatting.
    if (description !== task.description) { patch.description = description; fields.markdown_content = description || " "; }
    if (!Object.keys(fields).length) { this.editing = false; return cx.notify(); }
    this.saving = true;
    act(cx, async () => {
      try {
        await store.update(task.id, patch, fields);
        this.loaded = { ...task, ...patch };
        this.editing = false;
      } finally {
        this.saving = false;
      }
    });
  }

  render(cx) {
    const t = theme(), task = this.task();
    if (!task) {
      return frame(this, t, "cu-task", "Task", v_flex().flex_1().px(16).text_color(this.problem ? t.blocked : t.dim).child(this.problem ?? "Loading…"), div().h(8));
    }
    const statuses = store.state.statuses[task.list.id] ?? [];
    const found = taskTab(task);
    const review = found?.tab.status === "done" && !isDone(task.status) ? reviewStatus(statuses) : null;
    const pill = (id, child, action) => h_flex().id(id).h(28).px(10).gap(7).items_center().rounded(8).bg(t.raised).text_size(12.5)
      .cursor_pointer().hover((s) => s.opacity(0.85)).on_mouse_down("left", stop).on_click(action).child(child);
    const description = this.editing
      ? [label(t, "Title"), field(t, this.title), label(t, "Description (Markdown)"), textarea(t, this.text, 260),
        h_flex().gap(8).child(button(t, "cu-save", this.saving ? "Saving…" : "Save", (cx) => this.saveText(cx), { primary: true, disabled: this.saving }))
          .child(button(t, "cu-cancel", "Cancel", (cx) => { this.editing = false; cx.notify(); }))]
      : [task.description.trim()
        ? div().w_full().text_size(13).child(TextView.markdown(`cu-desc-${task.id}`, task.description).raw_html(false).selectable(true))
        : div().text_color(t.dim).child("No description")];
    const body = scroller("cu-task-body", [v_flex().px(16).pb(12).gap(12).flex_none()
      .when(!this.editing, (el) => el.child(div().text_size(18).font_semibold().child(task.name)))
      .child(h_flex().gap(8).items_center().flex_wrap()
        .child(pill("cu-d-status", h_flex().gap(7).items_center().child(statusDot(t, task.status)).child(task.status.name), (e, cx) => statusMenu(this, cx, e, task)))
        .child(pill("cu-d-priority", div().text_color(task.priority ? priorityColor(t, task.priority) : t.muted).child(PRIORITIES[task.priority - 1]?.label ?? "No priority"), (e, cx) => priorityMenu(this, cx, e, task)))
        .child(h_flex().w(190).child(div().flex_1().child(field(t, this.dueText, 28))))
        .child(button(t, "cu-d-due", "Set due", (cx) => this.saveDue(cx))))
      .child(div().text_size(11.5).text_color(t.dim)
        .child(`Assigned to ${task.assignees.map((a) => a.name).join(", ") || "nobody"}`))
      .when(Boolean(review), (el) => el.child(h_flex().gap(10).p(10).rounded(9).bg(t.raised).items_center()
        .child(div().flex_1().child("The agent on this task is done."))
        .child(button(t, "cu-review", `Move to ${review?.name}`, (cx) => act(cx, () => store.setStatus(task, review)), { primary: true }))))
      .child(v_flex().gap(8).children(description))
      .child(div().h(1).bg(t.border))
      .child(label(t, "Comments"))
      .child(v_flex().gap(8).children((this.comments ?? []).map((c) => v_flex().gap(2).p(9).rounded(9).bg(t.raised)
        .child(div().text_size(11).text_color(t.dim).child(`${c.user} · ${new Date(c.date).toLocaleString()}`))
        .child(div().text_size(12.5).child(c.text)))))
      .when(this.comments !== null && !this.comments.length, (el) => el.child(div().text_size(12).text_color(t.dim).child("No comments yet")))
      .when(this.comments === null, (el) => el.child(div().text_size(12).text_color(this.problem ? t.blocked : t.dim).child(this.problem ?? "Loading…")))
      .child(field(t, this.comment))]);
    const foot = h_flex().h(52).flex_none().px(16).gap(8).items_center()
      .child(button(t, "cu-start", "Start work", () => { const id = task.id; if (close()) openStart(id); }, { primary: true }))
      .when(Boolean(found), (el) => el.child(button(t, "cu-show", "Show its tab", () => { if (close()) showTab(found); })))
      .when(!this.editing, (el) => el.child(button(t, "cu-edit", "Edit", (cx) => this.edit(cx))))
      .child(div().flex_1())
      .child(button(t, "cu-copy", "Copy ID", () => { exec("sh", ["-c", `printf %s "$1" | pbcopy`, "sh", taskKey(task)]); notify({ title: "ClickUp", body: `Copied ${taskKey(task)}` }); }))
      .child(button(t, "cu-web", "Open in ClickUp", () => { if (/^https:\/\//.test(task.url)) exec("open", [task.url]); }));
    return frame(this, t, "cu-task", `${task.list.name} · ${taskKey(task)}`, body, foot);
  }
}

export class NewDialog {
  init(cx) {
    this.list = props().list ?? store.state.prefs.lastList ?? null;
    this.priority = null;
    this.status = null;
    this.saving = false;
    this.problem = null;
    this.title = textState("", "Title", (cx) => this.submit(cx));
    this.due = textState("", "YYYY-MM-DD, tomorrow, +3");
    this.text = TextareaState.new({ placeholder: "Description (Markdown)", rows: 8 });
    if (checking()) return;
    this.title.focus();
    act(cx, async () => {
      await store.lists();
      if (this.list) await store.statusesOf(this.list);
    });
  }

  submit(cx) {
    const name = this.title.value().trim(), due = parseDue(this.due.value());
    this.problem = !name ? "A title is needed" : !this.list ? "Choose a list" : due === undefined ? "Dates look like 2026-12-20, tomorrow or +3" : null;
    if (this.problem || this.saving) return cx.notify();
    this.saving = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await store.create(this.list, {
          name, markdown_content: this.text.value(),
          ...(this.status ? { status: this.status } : {}),
          ...(this.priority ? { priority: this.priority } : {}),
          ...(due ? { due_date: due, due_date_time: false } : {}),
        });
        close();
      } catch (e) {
        this.problem = `${e?.message ?? e}. Check ClickUp before trying again, so it isn't made twice.`;
        this.saving = false;
        cx.notify();
      }
    });
  }

  render(cx) {
    const t = theme(), list = store.state.lists.find((l) => l.id === this.list);
    const statuses = store.state.statuses[this.list] ?? [];
    const pill = (id, text, action) => h_flex().id(id).h(28).px(10).gap(6).items_center().rounded(8).bg(t.raised).text_size(12.5)
      .cursor_pointer().hover((s) => s.opacity(0.85)).on_mouse_down("left", stop).on_click(action)
      .child(text).child(svg("mods/files-grip/chevron-down.svg").size(11));
    const body = scroller("cu-new-body", [v_flex().px(16).pb(10).gap(10).flex_none()
      .child(pill("cu-n-list", list ? `${list.name}  ·  ${list.path}` : "Choose a list", (e, cx) => openMenu(this, cx, e, "List",
        store.state.lists.filter((l) => !store.state.tasks.some((task) => task.list.id === l.id && task.readOnly)).map((l) => ({ label: `${l.name}  ·  ${l.path}`, on: l.id === this.list, pick: (cx) => { this.list = l.id; this.status = null; act(cx, () => store.statusesOf(l.id)); } })))))
      .child(field(t, this.title))
      .child(textarea(t, this.text, 170))
      .child(h_flex().gap(8).items_center().flex_wrap()
        .child(pill("cu-n-status", this.status ?? "Default status", (e, cx) => openMenu(this, cx, e, "Status",
          statuses.map((s) => ({ label: s.name, color: s.color, on: this.status === s.name, pick: (cx) => { this.status = s.name; cx.notify(); } })))))
        .child(pill("cu-n-priority", PRIORITIES[this.priority - 1]?.label ?? "No priority", (e, cx) => openMenu(this, cx, e, "Priority",
          [...PRIORITIES, { value: null, label: "No priority" }].map((p) => ({ label: p.label, color: priorityColor(t, p.value), on: this.priority === p.value, pick: (cx) => { this.priority = p.value; cx.notify(); } })))))
        .child(h_flex().w(200).child(div().flex_1().child(field(t, this.due, 28)))))
      .when(Boolean(this.problem), (el) => el.child(div().text_size(12).text_color(t.blocked).child(this.problem)))]);
    const foot = h_flex().h(52).flex_none().px(16).gap(8).items_center().justify_end()
      .child(div().flex_1().text_size(11.5).text_color(t.dim).child("Assigned to you"))
      .child(button(t, "cu-n-cancel", "Cancel", () => close()))
      .child(button(t, "cu-n-create", this.saving ? "Creating…" : "Create", (cx) => this.submit(cx), { primary: true, disabled: this.saving }));
    return frame(this, t, "cu-new-dialog", "New task", body, foot);
  }
}

export class StartDialog {
  init(cx) {
    const task = store.taskById(props().id);
    this.task = task;
    if (!task) return;
    this.space = spaces().find((s) => s.active)?.id ?? spaces()[0]?.id;
    this.worktree = false;
    this.move = true;
    this.agents = [{ name: "Claude Code", run: ["claude"] }];
    this.agent = this.agents[0];
    this.saving = false;
    this.problem = null;
    this.branch = textState(branchName(task), "Branch");
    this.message = TextareaState.new({ value: startMessage(task, branchName(task)), rows: 14 });
    if (checking()) return;
    act(cx, async () => {
      await store.statusesOf(task.list.id);
      const known = (await knownAgents()).filter((a) => a.installed);
      if (!known.length) return;
      this.agents = known;
      this.agent = known.find((a) => a.run[0] === "claude") ?? known[0];
    });
  }

  folder() {
    return spaces().find((s) => s.id === this.space)?.folder ?? null;
  }

  // A worktree is a second checkout in its own folder, so agents already working in the first are left alone.
  async makeWorktree(folder, branch) {
    const git = (...args) => exec("git", args, { cwd: folder });
    const top = await git("rev-parse", "--show-toplevel");
    if (top.code !== 0) throw new Error(`${folder} is not a git repository`);
    const repo = top.stdout.trim().split("/").pop();
    const path = `${home()}/.herdr/worktrees/${repo}/${branch}`;
    const exists = (await git("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`)).code === 0;
    const r = await git("worktree", "add", ...(exists ? [path, branch] : ["-b", branch, path]));
    if (r.code !== 0) throw new Error(r.stderr.trim() || "git worktree add failed");
    return path;
  }

  start(cx) {
    if (this.saving) return;
    const task = this.task, branch = this.branch.value().trim(), folder = this.folder();
    let message = this.message.value().trim();
    this.problem = !folder ? "Choose a space" : !message ? "The message is empty"
      : this.worktree && !/^[A-Za-z0-9][A-Za-z0-9._\/-]*$/.test(branch) ? "That branch name won't work" : null;
    if (this.problem) return cx.notify();
    this.saving = true;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const at = this.worktree ? await this.makeWorktree(folder, branch) : folder;
        const progress = this.move && !isDone(task.status) ? progressStatus(store.state.statuses[task.list.id]) : null;
        if (progress && key(progress.name) !== key(task.status.name)) await store.setStatus(task, progress);
        run("tab.new", { space: this.space, folder: at, argv: this.agent.run, task: message, name: tabName(task) });
        close();
      } catch (e) {
        this.problem = String(e?.message ?? e);
        this.saving = false;
        cx.notify();
      }
    });
  }

  render(cx) {
    const t = theme(), task = this.task;
    if (!task) return frame(this, t, "cu-start-dialog", "Start work", v_flex().flex_1().px(16).child("This task is no longer in your list"), div().h(8));
    const space = spaces().find((s) => s.id === this.space);
    const progress = progressStatus(store.state.statuses[task.list.id] ?? []);
    const pill = (id, text, action) => h_flex().id(id).h(28).px(10).gap(6).items_center().rounded(8).bg(t.raised).text_size(12.5)
      .cursor_pointer().hover((s) => s.opacity(0.85)).on_mouse_down("left", stop).on_click(action)
      .child(text).child(svg("mods/files-grip/chevron-down.svg").size(11));
    const body = scroller("cu-start-body", [v_flex().px(16).pb(10).gap(10).flex_none()
      .child(div().text_size(15).font_semibold().child(task.name))
      .child(h_flex().gap(8).items_center().flex_wrap()
        .child(pill("cu-s-space", space?.name ?? "Space", (e, cx) => openMenu(this, cx, e, "Space",
          spaces().filter((s) => !s.machine).map((s) => ({ label: s.name, on: s.id === this.space, pick: (cx) => { this.space = s.id; cx.notify(); } })))))
        .child(pill("cu-s-agent", this.agent.name, (e, cx) => openMenu(this, cx, e, "Agent",
          this.agents.map((a) => ({ label: a.name, on: a === this.agent, pick: (cx) => { this.agent = a; cx.notify(); } }))))))
      .child(div().text_size(11.5).text_color(t.dim).child(this.folder() ?? ""))
      .child(h_flex().gap(6)
        .child(chip(t, "cu-s-here", "This folder", !this.worktree, (cx) => { this.worktree = false; cx.notify(); }))
        .child(chip(t, "cu-s-tree", "New worktree", this.worktree, (cx) => { this.worktree = true; cx.notify(); })))
      .child(label(t, this.worktree ? "Branch of the new worktree" : "Branch (only named in the message; git is not touched)"))
      .child(field(t, this.branch))
      .child(label(t, "First message to the agent. Read it: it is sent as soon as you start."))
      .child(textarea(t, this.message, 240))
      .when(Boolean(progress), (el) => el.child(h_flex().child(chip(t, "cu-s-move", `${this.move ? "✓" : "○"}  Move the task to “${progress?.name}”`, this.move, (cx) => { this.move = !this.move; cx.notify(); }))))
      .when(Boolean(this.problem), (el) => el.child(div().text_size(12).text_color(t.blocked).child(this.problem)))]);
    const foot = h_flex().h(52).flex_none().px(16).gap(8).items_center().justify_end()
      .child(button(t, "cu-s-cancel", "Cancel", () => close()))
      .child(button(t, "cu-s-go", this.saving ? "Starting…" : "Start", (cx) => this.start(cx), { primary: true, disabled: this.saving }));
    return frame(this, t, "cu-start-dialog", `Start work · ${taskKey(task)}`, body, foot);
  }
}
