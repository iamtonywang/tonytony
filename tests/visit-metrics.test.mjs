import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(path, context = {}) {
  const code = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, ...context });
  return exports;
}

const { getKstDateString } = load("src/lib/metrics/kstDate.ts");
test("KST calendar changes at 15:00 UTC", () => {
  assert.equal(getKstDateString(new Date("2026-12-31T14:59:59.999Z")), "2026-12-31");
  assert.equal(getKstDateString(new Date("2026-12-31T15:00:00.000Z")), "2027-01-01");
});

async function run({ path = "/", method = "GET", headers = {}, token = "", member = false, fail = false } = {}) {
  const sent = [], waits = [], warnings = [], cookies = [];
  const response = { cookies: { set: (...a) => cookies.push(a) } };
  const modules = {
    "@/lib/supabase/target": { databaseTarget: () => ({ url: "http://127.0.0.1", anonKey: "fake", serviceRoleKey: "lab" }) },
    "@supabase/ssr": { createServerClient: () => ({ auth: { getClaims: async () =>
      ({ data: { claims: member ? { sub: "member-id" } : {} } }) } }) },
    "next/server": { NextResponse: { next: () => response } },
    "@/lib/metrics/kstDate": { getKstDateString },
  };
  const { proxy } = load("src/proxy.ts", {
    require: k => modules[k], crypto, AbortSignal, process: { env: { NODE_ENV: "production" } },
    console: { warn: (...args) => warnings.push(args) },
    fetch: async (_, options) => {
      sent.push(JSON.parse(options.body));
      if (fail) throw Error("private test payload");
      return { ok: true };
    },
  });
  const requestHeaders = new Headers({ accept: "text/html", referer: "https://example.invalid/?key=secret", ...headers });
  const result = await proxy({ method, nextUrl: { pathname: path }, headers: requestHeaders,
    cookies: { get: () => ({ value: token }), set() {}, getAll: () => [] },
  }, { waitUntil: p => waits.push(p) });
  assert.equal(result, response);
  await Promise.all(waits);
  return { sent, waits, warnings, cookies, requestHeaders };
}

test("background, admin, API and non-document traffic creates neither a visit nor a visitor cookie", async () => {
  for (const args of [{ method: "POST" }, { method: "HEAD" }, { headers: { purpose: "prefetch" } },
    { headers: { "sec-purpose": "prefetch;prerender" } }, { headers: { rsc: "1" } },
    { headers: { "next-router-prefetch": "1" } }, { headers: { "sec-fetch-dest": "empty" } },
    { path: "/admin" }, { path: "/api/orders" }, { path: "/robots.txt" }, { path: "/image.webp" }]) {
    const result = await run(args);
    assert.equal(result.waits.length + result.sent.length + result.cookies.length, 0);
  }
});

test("visitor UUID reuse, invalid cookie rotation and no path or referrer retention", async () => {
  const first = await run({ token: "not-a-token", path: "/products/nigajun-44" });
  assert.equal(first.waits.length, 1);
  const [name, token, options] = first.cookies[0];
  assert.equal(name, "tonytony_visitor_token");
  assert.ok(options.httpOnly && options.secure);
  assert.match(token, /^[a-f0-9-]{36}$/);
  const next = await run({ token });
  assert.equal(next.cookies.length, 0);
  assert.equal(next.sent[0].p_visitor_token, token);
  assert.equal(next.sent[0].p_referrer, null);
  assert.equal(next.sent[0].p_path, null);
  const member = await run({ token, member: true });
  assert.equal(member.sent[0].p_auth_user_id, "member-id");
  assert.equal(member.sent[0].p_visitor_token, null);
});

test("failed visitor write settles without returning private error data", async () => {
  const { warnings, waits } = await run({ fail: true });
  assert.equal(waits.length, 1);
  assert.equal(warnings.length, 1);
  assert.doesNotMatch(JSON.stringify(warnings), /private test payload/);
});

test("admin lists only accompany same-origin navigations, never speculative requests", async () => {
  assert.match(readFileSync("next.config.ts", "utf8"), /skipProxyUrlNormalize:\s*true/);
  const base = { rsc: "1", "sec-fetch-site": "same-origin", "sec-fetch-dest": "empty" };
  const headersFor = async extra => {
    const {requestHeaders} = await run({ path: "/admin/orders", headers: { "x-store-admin-navigation": "1", ...extra } });
    requestHeaders.delete("rsc");
    requestHeaders.delete("next-router-prefetch");
    return requestHeaders;
  };
  let headers = await headersFor(base);
  const { allowInitialList } = load("src/app/admin/_server/initial.ts", {
    require: () => ({ headers: async () => headers }),
  });
  assert.equal(await allowInitialList(), true);
  for (const patch of [{ rsc: "0" }, { "sec-fetch-site": "cross-site" }, { "sec-fetch-dest": "document" },
    { "next-router-prefetch": "1" }, { "next-router-segment-prefetch": "segment" },
    { "x-middleware-prefetch": "1" }, { purpose: "prefetch" }, { "sec-purpose": "prerender" }]) {
    headers = await headersFor({ ...base, ...patch });
    assert.equal(await allowInitialList(), false);
  }
  headers = await headersFor({});
  assert.equal(await allowInitialList(), false);
});
