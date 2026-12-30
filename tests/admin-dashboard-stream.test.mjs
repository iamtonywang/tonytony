import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import vm from "node:vm";
import { renderToPipeableStream } from "react-dom/server";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import ts from "typescript";

function dashboard(owner) {
  const calls = [];
  let finishVisits;
  const visits = new Promise(resolve => { finishVisits = resolve; });
  const modules = {
    react: React, "react/jsx-runtime": jsx, "server-only": {},
    "next/navigation": { redirect: () => { throw Error("redirect"); } },
    "next/link": { default: ({ prefetch, href, children }) => {
      assert.equal(prefetch, false);
      return React.createElement("a", { href }, children);
    } },
    "./NavigationStatus": { default: () => null },
    "./store.module.css": { default: {} },
    "@/lib/languageServer": { getLanguage: async () => "en" },
    "./_server/getAdminSession": { getAdminSession: async () => ({ isAdmin: owner }) },
    "./_server/shop": { shop: async () => {
      calls.push("shop");
      return { items: [], ready: true, approved: "100", refunded: "0" };
    } },
    "./records": { records: async (area, op) => {
      calls.push(area + "." + op);
      if (area === "users") return { state: "denied" };
      return { state: "ok", data: { total: 8, pending: 1, approved: 2 } };
    } },
    "@/lib/supabase/server-readonly": { getSupabaseServerReadonlyClient: async () => ({
      rpc(name) { calls.push(name); return visits; },
    }) },
  };
  function load(path) {
    const exports = {};
    const code = ts.transpileModule(readFileSync("src/app/admin/" + path, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText;
    vm.runInNewContext(code, { exports, require: id => modules[id] });
    return exports;
  }
  modules["./_server/getAdminDashboardSummary"] = load("_server/getAdminDashboardSummary.ts");
  return { page: load("page.tsx").default, calls, finishVisits };
}

test("dashboard denies access before starting any summary reads", async () => {
  const { page, calls } = dashboard(false);
  await assert.rejects(page(), /redirect/);
  assert.deepEqual(calls, []);
});

test("authorized cards stream before delayed visits, once per scope", { timeout: 5000 }, async () => {
  const { page, calls, finishVisits } = dashboard(true);
  const tree = await page();
  const output = new PassThrough();
  let html = "";
  let early = "";
  const stream = renderToPipeableStream(tree);
  try {
    stream.pipe(output);
    for await (const chunk of output) {
      html += chunk;
      if (!early && html.includes("/admin/orders") && html.includes("/admin/cash")) {
        early = html;
        finishVisits({ data: { todayVisitors: 12, last7DaysUniqueVisitors: 24 } });
      }
    }
  } finally {
    stream.abort();
  }
  assert.ok(early);
  assert.doesNotMatch(early, /id="visits"/);
  assert.match(html, /id="visits"/);
  assert.doesNotMatch(html, /\/admin\/users/);
  assert.deepEqual(calls.sort(), [
    "admin_dashboard_site_visit_stats", "orders.summary", "refunds.summary", "shop", "users.summary",
  ]);
});
