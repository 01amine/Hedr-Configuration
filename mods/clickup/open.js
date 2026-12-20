// What opens from what: the dialogs, the full tab, a task's agent tab.
import { openOverlay, run, spaces } from "herdr";
import { findTab } from "./model.js";

const dialog = (props, width, height) => openOverlay({ mod: "clickup", kind: "dialog", frame: "none", modal: true, width, height, props });

export const openTask = (id) => dialog({ view: "task", id }, 720, 0.86);
export const openNew = (list) => dialog({ view: "new", list }, 560, 560);
export const openStart = (id) => dialog({ view: "start", id }, 620, 620);

export function openTab() {
  const have = spaces().find((s) => s.active)?.tabs.find((t) => t.name === "ClickUp");
  if (have) run("tab.select", { id: have.id });
  else run("tab.new", { name: "ClickUp", mod: "clickup", props: { view: "tab" } });
}

export function showTab({ space, tab }) {
  if (!space.active) run("space.select", { id: space.id });
  run("tab.select", { id: tab.id });
}

export const taskTab = (task) => findTab(spaces(), task);
