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
test("manual assignment endpoint is closed in single operator mode", async () => {
  const {POST}=load("src/app/api/admin/access/route.ts");
  assert.equal((await POST()).status,404);
  const source=readFileSync("docs/stage20/operations.sql","utf8");
  assert.match(source,/revoke execute on function public.admin_scope_v1/);
  assert.match(source,/direct_store.operable\(\)/);
  assert.match(source,/shop_admin_change/);
  assert.match(source,/shop_user_change/);
});
