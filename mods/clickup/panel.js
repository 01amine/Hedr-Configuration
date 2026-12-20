// The side panel: my open tasks, grouped by status.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, checking } from "herdr";
import { panelGrip, panelTitle, isCollapsed, collapsedPanel, panelFade } from "./grip.js";
import * as store from "./store.js";
import { filterTasks, groupTasks } from "./model.js";
import { iconButton, priorityColor, dueLabel, scroller, statusMenu, withMenu, measured, setupBody, act, stop } from "./ui.js";
import { openTask, openNew, openTab, taskTab } from "./open.js";

export class Panel {
  init(cx) {
    this.folded = new Set();
    if (!checking()) act(cx, () => store.sync());
  }

  render(cx) {
    return panelFade(this, "clickup", this.body(cx), cx);
  }

  row(t, task) {
    const live = taskTab(task)?.tab.status;
    return h_flex().id(`cu-row-${task.id}`).h(30).flex_none().mx(6).px(8).gap(8).items_center().rounded(7).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => openTask(task.id))
      .child(div().id(`cu-status-${task.id}`).size(16).flex_none().flex().items_center().justify_center().rounded(5)
        .hover((s) => s.bg(t.selected)).tooltip(`${task.status.name}: change`).on_mouse_down("left", stop)
        .on_click((e, cx) => { cx.stop_propagation(); statusMenu(this, cx, e, task); })
        .child(div().size(9).rounded(5).border_1().border_color(task.status.color ?? t.muted).bg(task.status.color ?? t.muted)))
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(task.name))
      .when(live === "working", (el) => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
      .when(live === "blocked" || live === "done", (el) => el.child(div().size(6).rounded(3).flex_none().bg(t[live])))
      .when(task.priority === 1 || task.priority === 2, (el) => el.child(div().size(6).rounded(3).flex_none().bg(priorityColor(t, task.priority))))
      .child(dueLabel(t, task, false));
  }

  body(cx) {
    const t = theme();
    if (isCollapsed("clickup")) return collapsedPanel(this, "clickup", "Tasks", t);
    const groups = groupTasks(filterTasks(store.state.tasks, { showDone: false }), "status");
    const content = store.state.setup ? [setupBody(t, (cx) => act(cx, () => store.sync({ force: true })))]
      : groups.length ? groups.flatMap((g) => [
        h_flex().id(`cu-group-${g.id}`).h(26).flex_none().px(14).gap(6).items_center().cursor_pointer()
          .text_size(11).text_color(t.dim).hover((s) => s.text_color(t.foreground))
          .on_click((_e, cx) => { this.folded.has(g.id) ? this.folded.delete(g.id) : this.folded.add(g.id); cx.notify(); })
          .child(`${g.title.toUpperCase()} · ${g.tasks.length}`),
        ...(this.folded.has(g.id) ? [] : g.tasks.map((task) => this.row(t, task))),
      ])
      : [div().px(14).pt(6).text_size(12).text_color(t.dim).child(store.busy() ? "Loading…" : "Nothing assigned to you")];
    const root = v_flex().id("clickup-panel").relative().size_full().min_h(0).overflow_hidden().text_color(t.foreground).text_size(13)
      .child(h_flex().h(32).flex_none().px(14).gap(2).items_center().text_size(12.5)
        .child(panelTitle("clickup", "Tasks", t))
        .child(div().flex_1())
        .child(iconButton(t, "cu-reload", store.busy() ? svg("mods/workspace-chrome/spinner.svg").size(12).spin(900) : svg("mods/files-grip/i/refresh-cw.svg").size(13), "Refresh", (cx) => act(cx, () => store.sync({ force: true }))))
        .child(iconButton(t, "cu-open", svg("mods/clickup/clickup.svg").size(14), "Open list and board", () => openTab()))
        .child(iconButton(t, "cu-new", svg("mods/workspace-chrome/plus.svg").size(14), "New task", () => openNew())))
      .when(Boolean(store.state.error) && !store.state.setup, (el) => el.child(div().px(14).pb(6).text_size(12).text_color(t.blocked).child(store.state.error)))
      .child(scroller("clickup-rows", content))
      .child(panelGrip(this, "clickup", t));
    return withMenu(this, t, measured(this, root));
  }
}
