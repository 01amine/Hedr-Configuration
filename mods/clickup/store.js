// The data every copy of the mod shares (panel, tab, dialogs): one module, one cache. A change bumps shared
// "clickup.rev", which redraws them all. The token stays in the Keychain and in memory, never on disk.
import { appHome, checking, exec, setShared } from "herdr";
import * as fs from "fs/promises";
import { createApi } from "./api.js";
import { createDemoApi } from "./demo.js";
import { flattenLists, withTaskLists } from "./model.js";

export const KEYCHAIN = "herdr-clickup";
const HIERARCHY_MS = 60 * 60_000;
// A copy that closes cancels its calls, so no lock or pending write may be held for longer than this.
const STUCK_MS = 45_000;
// The sync lock is renewed at every step, so a cancelled sync frees it soon.
const QUIET_MS = 15_000;
const REFRESH_MS = 90_000;
const dir = () => `${appHome()}/mods/clickup`;

export const state = {
  tasks: [], statuses: {}, lists: [], me: null, team: null, teams: [], prefs: {},
  error: null, setup: false, syncedAt: 0, hierarchyAt: 0,
};
let api = null, demo = false, cacheRead = false, syncing = 0, failedAt = 0, rev = 0;
const pending = new Map();

export function bump() {
  if (!checking()) setShared("clickup.rev", `${Date.now()}.${rev++}`);
}

export const busy = () => Date.now() - syncing < QUIET_MS;
// Time for another sync: none has finished or failed lately. A cancelled one counts as neither.
export const due = () => !busy() && Date.now() - Math.max(state.syncedAt, failedAt) > REFRESH_MS;
// A write is on its way: the view that sent it must stay open.
export const writing = () => [...pending.values()].some((p) => Date.now() - p.at < STUCK_MS);

async function readCache() {
  if (cacheRead) return;
  cacheRead = true;
  try {
    const saved = JSON.parse(await fs.readFile(`${dir()}/.cache.json`, "utf8"));
    for (const k of ["tasks", "statuses", "lists", "me", "team", "teams", "prefs", "hierarchyAt"]) if (saved[k] !== undefined) state[k] = saved[k];
    bump();
  } catch {}
}

async function save() {
  const { tasks, statuses, lists, me, team, teams, prefs, hierarchyAt } = state;
  if (checking() || demo) return;
  await fs.writeFile(`${dir()}/.cache.json`, JSON.stringify({ tasks, statuses, lists, me, team, teams, prefs, hierarchyAt }));
}

export function setPref(name, value) {
  state.prefs = { ...state.prefs, [name]: value };
  bump();
  save().catch(() => {});
}

async function connect() {
  if (api) return api;
  if (await fs.exists(`${dir()}/.demo`)) {
    demo = true;
    return (api = createDemoApi());
  }
  const r = await exec("security", ["find-generic-password", "-s", KEYCHAIN, "-w"]);
  const token = r.code === 0 ? r.stdout.trim() : "";
  if (!token) return null;
  if (!token.startsWith("pk_")) {
    state.error = "The Keychain item holds something else than a ClickUp token (they start with pk_)";
    return null;
  }
  state.error = null;
  return (api = createApi({ fetch, token }));
}

export async function sync({ force = false } = {}) {
  if (checking() || busy()) return;
  syncing = Date.now();
  bump();
  try {
    await readCache();
    const client = await connect();
    state.setup = !client;
    if (!client) {
      failedAt = Date.now();
      return;
    }
    state.me = await client.me();
    syncing = Date.now();
    if (!state.teams.length || force) state.teams = await client.teams();
    if (!state.teams.some((t) => t.id === state.team)) state.team = state.teams[0]?.id ?? null;
    if (!state.team) throw new Error("This token sees no workspace");
    const tasks = await client.myTasks(state.team, state.me.id);
    syncing = Date.now();
    // A write still on its way wins over what was fetched before it landed.
    state.tasks = tasks.map((t) => {
      const p = pending.get(t.id);
      return p && Date.now() - p.at < STUCK_MS ? { ...t, ...p.patch } : t;
    });
    state.error = null;
    state.syncedAt = Date.now();
    bump();
    if (force || !state.lists.length || Date.now() - state.hierarchyAt > HIERARCHY_MS) {
      state.lists = flattenLists(await client.hierarchy(state.team));
      state.hierarchyAt = Date.now();
      state.statuses = {};
    }
    state.lists = withTaskLists(state.lists, state.tasks);
    for (const id of new Set(state.tasks.map((t) => t.list.id))) {
      syncing = Date.now();
      await statusesOf(id);
    }
    await save();
  } catch (e) {
    failedAt = Date.now();
    fail(e);
  } finally {
    syncing = 0;
    bump();
  }
}

function fail(e) {
  state.error = String(e?.message ?? e);
  if (e?.status === 401) {
    api = null;
    state.setup = true;
  }
}

async function client() {
  await readCache();
  const c = await connect();
  if (!c) throw new Error("ClickUp is not set up yet");
  return c;
}

export async function statusesOf(list) {
  if (!state.statuses[list]) {
    state.statuses = { ...state.statuses, [list]: await (await client()).statuses(list) };
    bump();
  }
  return state.statuses[list];
}

export const taskById = (id) => state.tasks.find((t) => t.id === id) ?? null;

function put(task) {
  const at = state.tasks.findIndex((t) => t.id === task.id);
  state.tasks = at < 0 ? [...state.tasks, task] : state.tasks.map((t, i) => (i === at ? task : t));
}

// Shows `patch` at once, sends `fields`, and takes it back if ClickUp refuses.
export async function update(id, patch, fields) {
  const before = taskById(id);
  if (before) put({ ...before, ...patch });
  pending.set(id, { at: Date.now(), patch: { ...pending.get(id)?.patch, ...patch } });
  bump();
  try {
    await (await client()).update(id, fields);
    await save();
  } catch (e) {
    const now = taskById(id);
    if (before && now) put({ ...now, ...Object.fromEntries(Object.keys(patch).map((k) => [k, before[k]])) });
    fail(e);
    throw e;
  } finally {
    pending.delete(id);
    bump();
  }
}

export const setStatus = (task, status) => update(task.id, { status }, { status: status.name });
export const setPriority = (task, priority) => update(task.id, { priority }, { priority });
export const setDue = (task, due) => update(task.id, { due }, due ? { due_date: due, due_date_time: false } : { due_date: null });

// Never retried: a second try could make a second task.
export async function create(list, fields) {
  const c = await client();
  const task = await c.create(list, { ...fields, assignees: [state.me.id] });
  put(task);
  state.prefs = { ...state.prefs, lastList: list };
  await statusesOf(list);
  bump();
  await save();
  return task;
}

export async function detail(id) {
  const c = await client();
  const [task, comments] = [await c.task(id), await c.comments(id)];
  if (taskById(id) && !pending.has(id)) put(task);
  await statusesOf(task.list.id);
  bump();
  return { task, comments };
}

export async function addComment(id, text) {
  const c = await client();
  await c.comment(id, text);
  return c.comments(id);
}

export async function lists() {
  await readCache();
  if (state.lists.length) return state.lists;
  const c = await client();
  if (!state.me) state.me = await c.me();
  if (!state.teams.length) state.teams = await c.teams();
  state.team ??= state.teams[0]?.id ?? null;
  state.lists = withTaskLists(flattenLists(await c.hierarchy(state.team)), state.tasks);
  state.hierarchyAt = Date.now();
  bump();
  return state.lists;
}

export async function switchTeam(id) {
  Object.assign(state, { team: id, tasks: [], lists: [], statuses: {} });
  state.prefs = { ...state.prefs, list: null };
  await sync();
}
