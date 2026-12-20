// Small shared pieces: buttons, dots, scroll areas, the pick menu and the status/priority actions.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Scrollbar, InputState, Input } from "gpui-base";
import { notify, theme, settings } from "herdr";
import * as store from "./store.js";
import { PRIORITIES, key, dueInfo } from "./model.js";

export const stop = (_e, cx) => cx.stop_propagation();

// Glass themes make `popover` see-through; what floats over the window needs a solid ground.
export const ground = (t) => (settings().dark ? "#101012" : "#ffffff");

export function priorityColor(t, p) {
  return p === 1 ? t.blocked : p === 2 ? t.ansi3 : p === 3 ? t.accent : t.dim;
}

export function button(t, id, text, action, { primary = false, disabled = false } = {}) {
  return h_flex().id(id).h(28).px(12).gap(6).flex_none().items_center().justify_center().rounded(8).text_size(12.5)
    .bg(primary ? t.solid : t.raised).text_color(primary ? t.solid_foreground : t.foreground)
    .opacity(disabled ? 0.45 : 1).cursor_pointer().hover((s) => s.opacity(disabled ? 0.45 : 0.85))
    .on_mouse_down("left", stop)
    .on_click((_e, cx) => { if (!disabled) action(cx); })
    .child(text);
}

export function iconButton(t, id, icon, label, action) {
  return div().id(id).size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
    .text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
    .accessibility_label(label).tooltip(label).on_mouse_down("left", stop)
    .on_click((_e, cx) => action(cx)).child(icon);
}

export function chip(t, id, text, on, action) {
  return h_flex().id(id).h(24).px(9).gap(5).flex_none().items_center().rounded(7).text_size(12).cursor_pointer()
    .bg(on ? t.selected : "#00000000").text_color(on ? t.foreground : t.muted)
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .on_mouse_down("left", stop).on_click((_e, cx) => action(cx)).child(text);
}

export const statusDot = (t, status, size = 8) => div().size(size).rounded(size / 2).flex_none().bg(status.color ?? t.muted);

export function dueLabel(t, task, done) {
  const due = dueInfo(task.due);
  return div().flex_none().text_size(11.5)
    .text_color(!due || done ? t.dim : due.overdue ? t.blocked : due.today ? t.foreground : t.muted)
    .child(due?.label ?? "");
}

export function scroller(id, children) {
  return div().flex_1().min_h(0).relative()
    .child(v_flex().id(id).absolute().inset_0().overflow_y_scroll().children(children))
    .child(Scrollbar.vertical(id).absolute().inset_0());
}

export function field(t, state, height = 32) {
  return h_flex().h(height).px(10).items_center().rounded(8).bg(t.raised)
    .child(Input.new(state).flex_1().h_full().text_size(13).text_color(t.foreground));
}

export function textState(value = "", placeholder = "", onSubmit) {
  const state = InputState.new({ value, placeholder });
  if (onSubmit) state.on("submit", (_e, cx) => onSubmit(cx));
  return state;
}

// Runs an async action from a view, says why when it fails, and redraws.
export function act(cx, work) {
  cx.spawn(async (cx) => {
    try {
      await work(cx);
    } catch (e) {
      notify({ title: "ClickUp", body: String(e?.message ?? e), level: "error" });
    }
    cx.notify();
  });
}

// A pick list drawn over the view that owns it: `view.menu` = { title, items: [{ label, color, on, pick }], x, y }.
export function openMenu(view, cx, event, title, items) {
  const zoom = settings().zoom, p = event?.position ?? { x: 40, y: 40 };
  view.menu = { title, items, x: p.x / zoom, y: p.y / zoom };
  cx.notify();
}

export function statusMenu(view, cx, event, task) {
  act(cx, async (cx) => {
    const statuses = await store.statusesOf(task.list.id);
    openMenu(view, cx, event, "Status", statuses.map((s) => ({
      label: s.name, color: s.color, on: key(s.name) === key(task.status.name),
      pick: (cx) => act(cx, () => store.setStatus(task, s)),
    })));
  });
}

export function priorityMenu(view, cx, event, task) {
  openMenu(view, cx, event, "Priority", [...PRIORITIES, { value: null, label: "No priority" }].map((p) => ({
    label: p.label, color: priorityColor(theme(), p.value), on: task.priority === p.value,
    pick: (cx) => act(cx, () => store.setPriority(task, p.value)),
  })));
}

// Put this over a view's root (which must be `.relative()`) to draw its open menu.
export function withMenu(view, t, root) {
  const size = view.size ?? { width: 600, height: 600 }, origin = view.origin ?? { x: 0, y: 0 };
  const m = view.menu;
  if (!m) return root;
  const zoom = settings().zoom, height = Math.min(320, m.items.length * 28 + 34), width = 220;
  const x = Math.max(4, Math.min(m.x - origin.x, size.width / zoom - width - 4));
  const y = Math.max(4, Math.min(m.y - origin.y, size.height / zoom - height - 4));
  const close = (cx) => { view.menu = null; cx.notify(); };
  return root
    .child(div().id("cu-menu-scrim").absolute().inset_0().on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); close(cx); }))
    .child(v_flex().id("cu-menu").absolute().left(x).top(y).w(width).h(height).p(4).rounded(10).bg(ground(t))
      .border_1().border_color(t.border).shadow_lg().on_mouse_down("left", stop)
      .child(div().px(8).h(22).flex_none().text_size(11).text_color(t.dim).child(m.title))
      .child(v_flex().id("cu-menu-items").flex_1().min_h(0).overflow_y_scroll().children(m.items.map((item, i) =>
        h_flex().id(`cu-menu-${i}`).h(28).flex_none().px(8).gap(8).items_center().rounded(7).text_size(12.5).cursor_pointer()
          .text_color(t.foreground).when(item.on, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => { close(cx); item.pick(cx); })
          .when(Boolean(item.color), (el) => el.child(div().size(8).rounded(4).flex_none().bg(item.color)))
          .child(div().flex_1().min_w(0).truncate().child(item.label))))));
}

// Remembers the root's size and place so menus and the drag ghost stay inside it.
export function measured(view, root) {
  return root.on_size_change((size, cx) => { view.size = size; cx.notify(); })
    .on_window_mouse_move((e) => {
      if (e.position && e.local_position) {
        const zoom = settings().zoom;
        view.origin = { x: (e.position.x - e.local_position.x) / zoom, y: (e.position.y - e.local_position.y) / zoom };
      }
    });
}

// No token, or it was refused.
export function setupBody(t, retry) {
  return v_flex().gap(8).p(14).text_size(12.5).text_color(t.muted)
    .child(div().text_color(t.foreground).font_medium().child("Connect ClickUp"))
    .child(div().child("In ClickUp: avatar → Settings → Apps (or ClickUp API) → API Token. Copy it."))
    .child(div().child("Then, with it still on the clipboard, run this in a terminal:"))
    .child(v_flex().p(8).gap(2).rounded(8).bg(t.raised).font_family(settings().font_family ?? "Menlo").text_size(11.5)
      .text_color(t.foreground)
      .child(`security add-generic-password -U -a "$USER" \\`)
      .child(`  -s ${store.KEYCHAIN} -w "$(pbpaste)"`))
    .when(Boolean(store.state.error), (el) => el.child(div().text_color(t.blocked).child(store.state.error)))
    .child(h_flex().child(button(t, "cu-retry", "Check again", retry, { primary: true })));
}
