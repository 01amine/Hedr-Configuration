// ClickUp tasks assigned to me: a side panel, a list and board tab, and their dialogs, chosen by props.view.
// `.demo` in this folder switches to made-up data. Token: Keychain item "herdr-clickup" (see store.js).
import { View } from "gpui-kit";
import { props, window, checking, nextCommand } from "herdr";
import * as store from "./store.js";
import { Panel } from "./panel.js";
import { Tab } from "./tab.js";
import { TaskDialog, NewDialog, StartDialog } from "./dialogs.js";
import { openNew, openTab } from "./open.js";

const VIEWS = { panel: Panel, tab: Tab, task: TaskDialog, new: NewDialog, start: StartDialog };
const TICK_MS = 5_000;

export default class ClickUp extends View {
  init(_props, cx) {
    const name = props()?.view ?? "panel";
    this.view = new (VIEWS[name] ?? Panel)();
    this.view.init(cx);
    if (checking() || (name !== "panel" && name !== "tab")) return;
    cx.timer.every(TICK_MS, (cx) => {
      if (window()?.visible !== false && store.due()) cx.spawn(async () => { await store.sync(); });
    });
    cx.spawn(async () => {
      for (;;) {
        const command = await nextCommand();
        if (command === "new") openNew();
        if (command === "open") openTab();
      }
    });
  }

  render(cx) {
    return this.view.render(cx);
  }
}
