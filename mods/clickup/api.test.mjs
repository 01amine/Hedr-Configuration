// node ~/.config/herdr-app/mods/clickup/api.test.mjs
import assert from "node:assert/strict";
import { createApi } from "./api.js";

const calls = [];
const reply = (status, body) => ({ status, ok: status < 300, json: async () => body });
const raw = (id, type = "open") => ({ id, name: id, status: { status: type, type }, list: { id: "l" } });
let handler;
const api = createApi({ token: "pk_test", fetch: async (url, o) => { calls.push({ url, ...o }); return handler(url, o); } });

// Two pages of open tasks, then the finished ones; an open task in the second query is not duplicated.
handler = (url) => {
  const page = Number(/page=(\d+)/.exec(url)[1]);
  if (url.includes("include_closed")) return reply(200, { tasks: [raw("c", "closed"), raw("t0")] });
  return reply(200, { tasks: page === 0 ? Array.from({ length: 100 }, (_, i) => raw(`t${i}`)) : [raw("last")] });
};
const tasks = await api.myTasks("7", 42);
assert.equal(tasks.length, 102);
assert.equal(calls.length, 3);
assert.match(calls[0].url, /\/team\/7\/task\?assignees%5B%5D=42&subtasks=true/);
assert.equal(calls[0].headers.authorization, "pk_test");

handler = () => reply(200, raw("x"));
calls.length = 0;
await api.update("x", { priority: null });
assert.deepEqual([calls[0].method, calls[0].url.endsWith("/task/x"), calls[0].body], ["PUT", true, '{"priority":null}']);

handler = () => reply(401, {});
await assert.rejects(api.me(), (e) => e.status === 401);
handler = () => reply(400, { err: "Status not found" });
await assert.rejects(api.update("x", {}), /Status not found/);
console.log("api ok");
