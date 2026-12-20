// ClickUp API v2. `fetch` is passed in so api.test.mjs can run it in node.
import { normalizeTask, normalizeStatus, isDone } from "./model.js";

const BASE = "https://api.clickup.com/api/v2";
const PAGE = 100, MAX_PAGES = 20, CLOSED_DAYS = 7;

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function createApi({ fetch, token }) {
  async function request(method, path, body) {
    const r = await fetch(`${BASE}${path}`, {
      method,
      headers: { authorization: token, "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await r.json().catch(() => null);
    if (r.ok) return data;
    if (r.status === 401) throw new ApiError(401, "ClickUp did not accept the token");
    if (r.status === 429) throw new ApiError(429, "ClickUp rate limit reached, try again in a minute");
    throw new ApiError(r.status, data?.err ?? `ClickUp answered HTTP ${r.status}`);
  }

  async function pages(team, query) {
    const tasks = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const data = await request("GET", `/team/${team}/task?${query}&page=${page}`);
      tasks.push(...data.tasks);
      if (data.last_page === true || data.tasks.length < PAGE) break;
    }
    return tasks;
  }

  return {
    me: async () => (await request("GET", "/user")).user,
    teams: async () => (await request("GET", "/team")).teams.map((t) => ({ id: String(t.id), name: t.name })),

    // My open tasks, plus the ones finished in the last week.
    async myTasks(team, me, now = Date.now()) {
      const mine = `assignees%5B%5D=${me}&subtasks=true&include_markdown_description=true`;
      const open = await pages(team, mine);
      const recent = await pages(team, `${mine}&include_closed=true&date_updated_gt=${now - CLOSED_DAYS * 86_400_000}`);
      const all = new Map(open.map((t) => [String(t.id), normalizeTask(t)]));
      for (const raw of recent) {
        const t = normalizeTask(raw);
        if (isDone(t.status)) all.set(t.id, t);
      }
      return [...all.values()];
    },

    // Every space, folder and list of the workspace.
    async hierarchy(team) {
      const { spaces } = await request("GET", `/team/${team}/space?archived=false`);
      const out = [];
      for (const space of spaces) {
        const { folders } = await request("GET", `/space/${space.id}/folder?archived=false`);
        const { lists } = await request("GET", `/space/${space.id}/list?archived=false`);
        const withLists = [];
        for (const folder of folders) {
          const inside = folder.lists ?? (await request("GET", `/folder/${folder.id}/list?archived=false`)).lists;
          withLists.push({ name: folder.name, lists: inside });
        }
        out.push({ name: space.name, folders: withLists, lists });
      }
      // A member invited to folders or lists only has no Space: those come from here.
      const { shared } = await request("GET", `/team/${team}/shared`);
      const folders = [];
      for (const folder of shared?.folders ?? []) {
        const inside = folder.lists?.length ? folder.lists
          : (await request("GET", `/folder/${folder.id}/list?archived=false`).catch(() => ({ lists: [] }))).lists;
        folders.push({ name: folder.name, lists: inside });
      }
      out.push({ name: "Shared with me", folders, lists: shared?.lists ?? [] });
      return out;
    },

    statuses: async (list) => ((await request("GET", `/list/${list}`)).statuses ?? []).map(normalizeStatus),
    task: async (id) => normalizeTask(await request("GET", `/task/${id}?include_markdown_description=true`)),
    create: async (list, fields) => normalizeTask(await request("POST", `/list/${list}/task`, fields)),
    update: async (id, fields) => normalizeTask(await request("PUT", `/task/${id}`, fields)),
    comments: async (id) => ((await request("GET", `/task/${id}/comment`)).comments ?? []).map((c) => ({
      id: String(c.id), text: c.comment_text ?? "", user: c.user?.username ?? "Someone", date: Number(c.date),
    })),
    comment: (id, text) => request("POST", `/task/${id}/comment`, { comment_text: text, notify_all: false }),
  };
}
