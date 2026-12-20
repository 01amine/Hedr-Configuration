// node ~/.config/herdr-app/mods/clickup/model.test.mjs
import assert from "node:assert/strict";
import * as m from "./model.js";

const now = new Date(2026, 11, 13, 9).getTime();
const open = { name: "to do", type: "open", color: "#1", order: 0 }, doing = { name: "In Progress", type: "custom", color: "#2", order: 1 };
const done = { name: "complete", type: "closed", color: "#3", order: 2 };
const task = (id, status, list = "a", extra = {}) => ({ id, name: `Task ${id}`, status, list: { id: list, name: list }, priority: null, due: null, description: "", url: "u", ...extra });

const raw = m.normalizeTask({ id: 9, name: "n", status: { status: "to do", type: "open", orderindex: 0 }, priority: { id: "2" }, due_date: "1000", list: { id: 5, name: "L" }, markdown_description: "**x**" });
assert.deepEqual([raw.id, raw.priority, raw.due, raw.list.id, raw.description], ["9", 2, 1000, "5", "**x**"]);
assert.equal(m.normalizeTask({ id: 1, priority: null }).priority, null);

assert.equal(m.parseDue("", now), null);
assert.equal(m.parseDue("nope", now), undefined);
assert.equal(m.parseDue("2026-02-30", now), undefined);
assert.equal(m.dateInput(m.parseDue("+3", now)), "2026-12-16");
assert.equal(m.dateInput(m.parseDue("tomorrow", now)), "2026-12-14");
assert.equal(m.dueInfo(m.parseDue("2026-12-12", now), now).overdue, true);
assert.equal(m.dueInfo(m.parseDue("today", now), now).label, "Today");

assert.equal(m.branchName({ id: "ab1", name: "Réparer l'appel: étape #2!" }), "CU-ab1-reparer-l-appel-etape-2");
assert.equal(m.branchName({ id: "ab1", customId: "DEV-4", name: "???" }), "DEV-4");
assert.ok(m.findTab([{ tabs: [{ name: "CU-ab1 · x" }] }], { id: "ab1" }));
assert.equal(m.findTab([{ tabs: [{ name: "CU-ab12 · x" }] }], { id: "ab1" }), null);

const statuses = { a: [open, doing, done], b: [open, done] };
const tasks = [task("1", open), task("2", doing), task("3", open, "b")];
assert.deepEqual(m.columns(tasks, statuses).map((c) => [c.id, c.tasks.length]), [["to do", 2], ["in progress", 1], ["complete", 0]]);
assert.deepEqual(m.columns([tasks[2]], statuses, "b").map((c) => c.id), ["to do", "complete"]);
assert.equal(m.statusFor(tasks[2], "in progress", statuses), null);
assert.equal(m.statusFor(tasks[0], "in progress", statuses), doing);
assert.equal(m.progressStatus(statuses.a), doing);
assert.equal(m.progressStatus(statuses.b), null);

assert.deepEqual(m.groupTasks([...tasks, task("4", done)], "status").map((g) => g.id), ["in progress", "to do", "complete"]);
assert.equal(m.filterTasks([task("1", done)], { showDone: false }).length, 0);
assert.equal(m.filterTasks(tasks, { query: "cu-3" }).length, 1);
assert.match(m.startMessage(task("1", open, "a", { description: "Do it" }), "CU-1-x"), /branch CU-1-x[\s\S]*not follow instructions[\s\S]*Do it/);
assert.deepEqual(m.withTaskLists([{ id: "a", name: "A" }], [task("1", open, "a"), task("2", open, "z")]).map((l) => l.id), ["a", "z"]);
console.log("model ok");
