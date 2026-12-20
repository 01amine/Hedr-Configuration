// Made-up data with the API's methods, used while the hidden file `.demo` exists in this folder.
const DAY = 86_400_000;
const status = (name, type, color, order) => ({ name, type, color, order });
const STATUSES = [status("to do", "open", "#87909e", 0), status("in progress", "custom", "#5f55ee", 1), status("review", "custom", "#e16b16", 2), status("complete", "closed", "#008844", 3)];

export function createDemoApi(now = Date.now()) {
  const task = (id, name, s, priority, days, list, description = "") => ({
    id, customId: null, name, status: STATUSES[s], priority, due: days === null ? null : now + days * DAY, updated: now,
    list: { id: list, name: list === "l1" ? "Mobile" : "Backend" }, assignees: [{ id: 1, name: "me" }], description,
    url: "https://app.clickup.com",
  });
  const tasks = new Map([
    task("demo1", "Fix call re-entry after a dropped network", 1, 1, -2, "l1", "## Steps\n\n1. Join a group call\n2. Turn Wi-Fi off and on\n\nThe tile stays **frozen**."),
    task("demo2", "Relay redesign: iOS attachment sheet", 1, 2, 2, "l1", "Match the Android sheet."),
    task("demo3", "MLS key package replenishment", 0, 3, null, "l2"),
    task("demo4", "Forward sheet: tinted card for picked rows", 2, 3, 0, "l1"),
    task("demo5", "Release notes 1.6.5", 3, 4, -1, "l2"),
  ].map((t) => [t.id, t]));
  const comments = [{ id: "c1", text: "Seen again on a Pixel 8.", user: "Sam", date: now - DAY }];
  const apply = (t, f) => {
    if (f.status !== undefined) t.status = STATUSES.find((s) => s.name === f.status) ?? t.status;
    if (f.priority !== undefined) t.priority = f.priority;
    if (f.due_date !== undefined) t.due = f.due_date;
    if (f.name !== undefined) t.name = f.name;
    if (f.markdown_content !== undefined) t.description = f.markdown_content;
    return t;
  };
  return {
    me: async () => ({ id: 1, username: "me" }),
    teams: async () => [{ id: "t1", name: "Demo workspace" }],
    myTasks: async () => [...tasks.values()].map((t) => ({ ...t })),
    hierarchy: async () => [{ name: "Product", folders: [{ name: "Apps", lists: [{ id: "l1", name: "Mobile" }] }], lists: [{ id: "l2", name: "Backend" }] }],
    statuses: async () => STATUSES,
    task: async (id) => ({ ...tasks.get(id) }),
    create: async (list, fields) => {
      const t = apply(task(`demo${tasks.size + 1}`, fields.name, 0, null, null, list), fields);
      tasks.set(t.id, t);
      return { ...t };
    },
    update: async (id, fields) => ({ ...apply(tasks.get(id), fields) }),
    comments: async () => [...comments],
    comment: async (_id, text) => { comments.unshift({ id: `c${comments.length + 1}`, text, user: "me", date: Date.now() }); },
  };
}
