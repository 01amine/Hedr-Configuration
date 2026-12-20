// The full tab: the same tasks as a list or a board.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Input } from "gpui-base";
import { theme, checking, settings, notify } from "herdr";
import * as store from "./store.js";
import { PRIORITIES, GROUPS, key, filterTasks, groupTasks, columns, statusFor, isDone, taskKey } from "./model.js";
import { button, chip, iconButton, priorityColor, statusDot, dueLabel, scroller, textState, statusMenu, priorityMenu, openMenu, withMenu, measured, setupBody, act, stop, ground } from "./ui.js";
import { openTask, openNew, taskTab, showTab } from "./open.js";

const DRAG_AT = 5, COLUMN_W = 250;

export class Tab {
  init(cx) {
    this.selected = null;
    this.drag = null;
    this.over = null;
    this.visible = [];
    this.search = textState("", "Search  ( / )");
    this.query = "";
    this.typing = false;
    this.search.on("change", (_e, cx) => { this.query = this.search.value(); cx.notify(); });
    this.search.on("focus", () => { this.typing = true; });
    this.search.on("blur", () => { this.typing = false; });
    this.focus = cx.focus_handle();
    if (!checking()) {
      this.focus.focus();
      act(cx, () => store.sync());
    }
  }

  keys(e, cx) {
    if (e.key === "escape") {
      if (this.menu) this.menu = null;
      else if (this.typing) { this.search.blur(); this.focus.focus(); }
      else return;
    } else if (this.typing) return;
    else if (e.key === "/") this.search.focus();
    else if (e.key === "c") openNew(store.state.prefs.list);
    else if (e.key === "r") act(cx, () => store.sync({ force: true }));
    else if (e.key === "v") store.setPref("view", store.state.prefs.view === "board" ? "list" : "board");
    else if ((e.key === "up" || e.key === "down") && this.visible.length) {
      const at = this.visible.indexOf(this.selected);
      this.selected = this.visible[Math.max(0, Math.min(this.visible.length - 1, at < 0 ? 0 : at + (e.key === "down" ? 1 : -1)))];
    } else {
      const task = store.taskById(this.selected);
      if (!task) return;
      if (e.key === "enter") openTask(task.id);
      else if (e.key === "s") statusMenu(this, cx, null, task);
      else if (e.key === "p") priorityMenu(this, cx, null, task);
      else return;
    }
    cx.stop_propagation();
    cx.notify();
  }

  live(t, task) {
    const found = taskTab(task);
    if (!found) return null;
    const s = found.tab.status;
    return h_flex().id(`cu-tab-${task.id}`).h(18).px(6).gap(5).flex_none().items_center().rounded(5).bg(t.raised).cursor_pointer()
      .text_size(10.5).text_color(t.muted).hover((el) => el.text_color(t.foreground)).tooltip("Show its tab")
      .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); showTab(found); })
      .when(s === "working", (el) => el.child(svg("mods/workspace-chrome/spinner.svg").size(10).text_color(t.working).spin(900)))
      .when(s !== "working", (el) => el.child(div().size(6).rounded(3).bg(t[s] ?? t.idle)))
      .child(s === "working" ? "working" : s === "blocked" ? "needs you" : s === "done" ? "done" : "tab");
  }

  listBody(t, tasks) {
    const groups = groupTasks(tasks, store.state.prefs.group ?? "status");
    this.visible = groups.flatMap((g) => g.tasks.map((task) => task.id));
    const cell = (width, child) => div().w(width).flex_none().min_w(0).child(child);
    return scroller("cu-list", groups.flatMap((g) => [
      h_flex().h(30).flex_none().px(16).items_center().text_size(11).text_color(t.dim).child(`${g.title.toUpperCase()} · ${g.tasks.length}`),
      ...g.tasks.map((task) => h_flex().id(`cu-line-${task.id}`).h(32).flex_none().mx(8).px(8).gap(10).items_center().rounded(7)
        .cursor_pointer().when(this.selected === task.id, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { this.selected = task.id; openTask(task.id); cx.notify(); })
        .child(h_flex().flex_1().min_w(0).gap(8).items_center()
          .child(statusDot(t, task.status))
          .child(div().min_w(0).truncate().text_color(isDone(task.status) ? t.dim : t.foreground).child(task.name))
          .when(Boolean(taskTab(task)), (el) => el.child(this.live(t, task))))
        .child(cell(120, h_flex().id(`cu-s-${task.id}`).h(22).px(6).items_center().rounded(5).hover((s) => s.bg(t.selected))
          .text_size(11.5).text_color(t.muted).on_mouse_down("left", stop)
          .on_click((e, cx) => { cx.stop_propagation(); statusMenu(this, cx, e, task); })
          .child(div().min_w(0).truncate().child(task.status.name))))
        .child(cell(80, h_flex().id(`cu-p-${task.id}`).h(22).px(6).items_center().rounded(5).hover((s) => s.bg(t.selected))
          .text_size(11.5).text_color(task.priority ? priorityColor(t, task.priority) : t.dim).on_mouse_down("left", stop)
          .on_click((e, cx) => { cx.stop_propagation(); priorityMenu(this, cx, e, task); })
          .child(PRIORITIES[task.priority - 1]?.label ?? "–")))
        .child(cell(78, dueLabel(t, task, isDone(task.status))))
        .child(cell(130, div().truncate().text_size(11.5).text_color(t.dim).child(task.list.name)))),
    ]));
  }

  card(t, task) {
    const dragging = this.drag?.moved && this.drag.id === task.id;
    return v_flex().id(`cu-card-${task.id}`).flex_none().p(9).gap(6).rounded(9).bg(t.background).border_1()
      .border_color(this.selected === task.id ? t.accent : t.border).cursor_pointer().opacity(dragging ? 0.35 : 1)
      .hover((s) => s.bg(t.raised))
      .on_mouse_down("left", (e, cx) => {
        cx.stop_propagation();
        this.selected = task.id;
        this.drag = { id: task.id, from: e.position, at: e.position, moved: false };
        cx.notify();
      })
      .child(div().text_size(12.5).text_color(t.foreground).child(task.name))
      .child(h_flex().gap(8).items_center()
        .when(Boolean(task.priority), (el) => el.child(div().size(6).rounded(3).flex_none().bg(priorityColor(t, task.priority))))
        .child(dueLabel(t, task, isDone(task.status)))
        .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(task.list.name))
        .when(Boolean(taskTab(task)), (el) => el.child(this.live(t, task))));
  }

  drop(cx) {
    const drag = this.drag, column = this.over;
    this.drag = this.over = null;
    cx.notify();
    if (!drag) return;
    const task = store.taskById(drag.id);
    if (!task) return;
    if (!drag.moved) return openTask(task.id);
    if (!column || column === key(task.status.name)) return;
    const status = statusFor(task, column, store.state.statuses);
    if (!status) return notify({ title: "ClickUp", body: `The list “${task.list.name}” has no such status`, level: "warning" });
    act(cx, () => store.setStatus(task, status));
  }

  boardBody(t, tasks) {
    const cols = columns(tasks, store.state.statuses, store.state.prefs.list);
    this.visible = cols.flatMap((c) => c.tasks.map((task) => task.id));
    const dragged = this.drag?.moved ? store.taskById(this.drag.id) : null;
    return h_flex().id("cu-board").flex_1().min_h(0).px(10).pb(10).gap(8).items_start().overflow_x_scroll()
      .children(cols.map((col) => {
        const refused = dragged && !statusFor(dragged, col.id, store.state.statuses);
        const target = dragged && this.over === col.id && !refused;
        return v_flex().id(`cu-col-${col.id}`).w(COLUMN_W).h_full().flex_none().p(6).gap(6).rounded(11)
          .bg(target ? t.selected : t.chrome).opacity(refused ? 0.4 : 1)
          .on_window_mouse_move((e, cx) => {
            if (!this.drag) return;
            const p = e.local_position, b = e.bounds;
            const inside = p && b && p.x >= 0 && p.y >= 0 && p.x <= b.width && p.y <= b.height;
            const next = inside ? col.id : this.over === col.id ? null : this.over;
            if (next !== this.over) { this.over = next; cx.notify(); }
          })
          .child(h_flex().h(22).flex_none().px(4).gap(7).items_center().text_size(11.5).text_color(t.muted)
            .child(statusDot(t, col))
            .child(div().min_w(0).truncate().child(col.name.toUpperCase()))
            .child(div().text_color(t.dim).child(String(col.tasks.length))))
          .child(scroller(`cu-col-scroll-${col.id}`, col.tasks.map((task) => div().pb(6).flex_none().child(this.card(t, task)))));
      }));
  }

  filters(t) {
    const { state } = store, prefs = state.prefs, board = prefs.view === "board";
    const list = state.lists.find((l) => l.id === prefs.list);
    return h_flex().h(40).flex_none().px(12).gap(6).items_center()
      .child(chip(t, "cu-v-list", "List", !board, () => store.setPref("view", "list")))
      .child(chip(t, "cu-v-board", "Board", board, () => store.setPref("view", "board")))
      .child(div().w(1).h(18).bg(t.border))
      .child(h_flex().id("cu-f-list").h(24).px(9).gap(5).items_center().rounded(7).cursor_pointer().text_size(12).text_color(t.foreground)
        .hover((s) => s.bg(t.hover)).on_click((e, cx) => openMenu(this, cx, e, "List", [
          { label: "All lists", on: !prefs.list, pick: () => store.setPref("list", null) },
          ...state.lists.map((l) => ({ label: `${l.name}  ·  ${l.path}`, on: l.id === prefs.list, pick: (cx) => { store.setPref("list", l.id); act(cx, () => store.statusesOf(l.id)); } })),
        ]))
        .child(list?.name ?? "All lists").child(svg("mods/files-grip/chevron-down.svg").size(11)))
      .when(!board, (el) => el.child(chip(t, "cu-group", `Group: ${GROUPS.find(([id]) => id === (prefs.group ?? "status"))[1]}`, false, () => {
        const at = GROUPS.findIndex(([id]) => id === (prefs.group ?? "status"));
        store.setPref("group", GROUPS[(at + 1) % GROUPS.length][0]);
      })))
      .child(chip(t, "cu-done", "Show done", prefs.showDone ?? board, () => store.setPref("showDone", !(prefs.showDone ?? board))))
      .child(div().flex_1())
      .child(h_flex().w(180).h(28).px(9).items_center().rounded(8).bg(t.raised)
        .child(Input.new(this.search).flex_1().h_full().text_size(12.5).text_color(t.foreground)))
      .when(state.teams.length > 1, (el) => el.child(chip(t, "cu-team", state.teams.find((w) => w.id === state.team)?.name ?? "Workspace", false, () => {
        const at = state.teams.findIndex((w) => w.id === state.team);
        store.switchTeam(state.teams[(at + 1) % state.teams.length].id);
      })))
      .child(iconButton(t, "cu-reload", store.busy() ? svg("mods/workspace-chrome/spinner.svg").size(12).spin(900) : svg("mods/files-grip/i/refresh-cw.svg").size(13), "Refresh (r)", (cx) => act(cx, () => store.sync({ force: true }))))
      .child(button(t, "cu-new", "New task", () => openNew(prefs.list), { primary: true }));
  }

  render(cx) {
    const t = theme(), { state } = store, board = state.prefs.view === "board";
    const tasks = filterTasks(state.tasks, { list: state.prefs.list, query: this.query, showDone: state.prefs.showDone ?? board });
    const drag = this.drag, ghost = drag?.moved ? store.taskById(drag.id) : null;
    const zoom = settings().zoom, origin = this.origin ?? { x: 0, y: 0 };
    const body = state.setup ? setupBody(t, (cx) => act(cx, () => store.sync({ force: true })))
      : !tasks.length ? v_flex().p(20).text_color(t.dim).child(store.busy() ? "Loading…" : "No tasks to show")
      : board ? this.boardBody(t, tasks) : this.listBody(t, tasks);
    const root = v_flex().id("clickup-tab").relative().size_full().min_h(0).overflow_hidden().bg(t.background)
      .text_color(t.foreground).text_size(13).track_focus(this.focus)
      .on_key_down((e, cx) => this.keys(e, cx))
      .on_window_mouse_up("left", (_e, cx) => { if (this.drag) this.drop(cx); })
      .child(this.filters(t))
      .when(Boolean(state.error) && !state.setup, (el) => el.child(div().px(14).pb(6).text_size(12).text_color(t.blocked).child(state.error)))
      .child(body);
    measured(this, root);
    root.on_mouse_move((e, cx) => {
      const d = this.drag;
      if (!d) return;
      // The button came up outside the window: no release will arrive.
      if (e.pressed_button !== "left") { this.drag = this.over = null; return cx.notify(); }
      d.at = e.position;
      d.moved ||= Math.hypot(e.position.x - d.from.x, e.position.y - d.from.y) > DRAG_AT;
      if (d.moved) cx.notify();
    });
    if (ghost) {
      root.child(div().absolute().left(drag.at.x / zoom - origin.x + 8).top(drag.at.y / zoom - origin.y + 8).w(COLUMN_W - 20)
        .p(9).rounded(9).bg(ground(t)).border_1().border_color(t.accent).shadow_lg().text_size(12.5).child(ghost.name));
    }
    return withMenu(this, t, root);
  }
}
