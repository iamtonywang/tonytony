import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";

function load(path, deps = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { exports, require: key => deps[key], Response, URL });
  return exports;
}
const scopes = load("src/app/admin/access/scopes.ts");
test("every visible staff capability has explicit SQL support and prerequisites", () => {
  const sql = readFileSync("docs/stage19/access.sql", "utf8");
  assert.equal(Object.keys(scopes.labels).length, 31);
  for (const key of Object.keys(scopes.labels)) {
    assert.ok(sql.includes("'" + key + "'"));
    const required = scopes.prerequisite(key);
    if (required) assert.ok(scopes.labels[required]);
  }
});
test("scope assignment binds session identity, enforces origin and distinguishes stale changes", async () => {
  let role = "operator", state = "saved";
  const calls = [];
  const { POST } = load("src/app/api/admin/access/route.ts", {
    "@/app/admin/access/scopes": scopes,
    "@/app/admin/_server/getAdminSession": { getAdminSession: () => ({ isAdmin: true, adminRole: role }) },
    "@/lib/memberSession": { getMemberSession: () => ({ authenticated: true, userId: 17 }) },
    "@/lib/supabase/admin": { getSupabaseAdminClient: () => ({
      rpc: (name, args) => { calls.push([name,args]); return { data: { state } }; },
    }) },
  });
  const origin = "https://example.invalid";
  const send = (patch = {}, source = origin) => POST(new Request(origin + "/api/admin/access", {
    method: "POST", headers: { origin: source, "content-type": "application/json" },
    body: JSON.stringify({ actor: "51", target: "12", scope: "price", expected: "a".repeat(64),
      change: "grant", reason: " test ", ...patch }),
  }));
  assert.equal((await send()).status, 403);
  role = "super_admin";
  assert.equal((await send({}, "https://other.invalid")).status, 403);
  for (const patch of [{ expected: "" }, { scope: "super_admin" }, { scope: "constructor" },
    { change: "list" }, { reason: " " }, { target: 12 }]) assert.equal((await send(patch)).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await send()).status, 200);
  assert.equal(calls[0][0], "admin_scope_v1");
  assert.equal(calls[0][1].p_actor, "17");
  assert.equal(calls[0][1].p_reason, "test");
  state = "conflict";
  assert.equal((await send({ change: "revoke" })).status, 409);
  state = "unknown";
  assert.equal((await send()).status, 503);
});
