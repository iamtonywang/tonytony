import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import crypto from "node:crypto";
import vm from "node:vm";
import ts from "typescript";
import next from "next/server.js";

function load(path, modules, extra = {}) {
  const exports = {};
  const js = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(js, { exports, Buffer, process, crypto, AbortSignal, ...extra,
    require: key => { assert.ok(key in modules, key); return modules[key]; } });
  return exports;
}

const target = () => ({ url: "http://localhost", anonKey: "anon", serviceRoleKey: "mock-secret" });
const idle = load("src/lib/idleSession.ts", {
  "node:crypto": crypto, "server-only": {}, "@/lib/supabase/target": { requireDatabaseTarget: target },
});
const tag = idle.sessionTag("sid");
const now = 1800000000000;
const cookie = "sb-localhost-auth-token";
const activity = "/api/auth/activity";
function stamp(issued) {
  const response = next.NextResponse.next();
  idle.writeIdle(response, tag, issued);
  return response.cookies.get(idle.IDLE_COOKIE).value;
}

async function request({ path = activity, value = stamp(now - 1000), sid = "sid", session = tag,
  action = "check", site = "same-origin", age = "0", refresh = false } = {}) {
  let revoked = false;
  const { proxy } = load("src/proxy.ts", {
    "@/lib/analytics": {}, "@/lib/analyticsServer": {},
    "next/server": next, "@/lib/idleSession": idle, "@/lib/metrics/kstDate": {},
    "@/lib/supabase/target": { databaseTarget: target },
    "@supabase/ssr": { createServerClient: (_, __, { cookies }) => ({ auth: {
      signOut: async ({ scope }) => { revoked = scope === "local"; },
      getClaims: async () => {
        if (!cookies.getAll().some(c => c.name === cookie)) return { data: null };
        if (refresh) cookies.setAll([{ name: cookie, value: "renewed", options: { path: "/" } }]);
        return { data: { claims: { sub: "member", session_id: sid } } };
      },
    } }) },
  }, { Date: class extends Date { static now() { return now; } } });
  const req = new next.NextRequest("https://example.org" + path, {
    method: path === activity ? "POST" : "GET",
    headers: { cookie: cookie + "=token; " + cookie + ".0=chunk; " + idle.IDLE_COOKIE + "=" + value,
      "sec-fetch-site": site, "x-idle-action": action, "x-idle-session": session, "x-idle-age": age },
  });
  const res = await proxy(req, { waitUntil() {} });
  return { req, res, revoked };
}

test("30-minute boundary strips chunked credentials before admin, customer and API handlers", async () => {
  for (const path of ["/admin", "/mypage", "/api/orders", "/api/payments/webhook", "/"]) {
    const { req, res, revoked } = await request({ path, value: stamp(now - 1800000) });
    assert.equal(revoked, true);
    assert.equal(req.cookies.has(cookie), false);
    assert.equal(req.cookies.has(cookie + ".0"), false);
    assert.equal(res.cookies.get(cookie).maxAge, 0);
    assert.equal(res.headers.get("x-middleware-next"), "1");
    assert.doesNotMatch(res.headers.get("x-middleware-request-cookie") ?? "", /auth-token/);
  }
  assert.equal((await request({ action: "touch", value: stamp(now - 1800000) })).res.status, 401);
  assert.equal((await request({ value: stamp(now - 1799999) })).res.status, 200);
});

test("missing, forged and swapped session cookies cannot refresh authentication", async () => {
  for (const opts of [{ value: "" }, { value: stamp(now).replace(String(now), String(now + 1)) }, { sid: "other" }]) {
    const { req, res } = await request(opts);
    assert.equal(req.cookies.has(cookie), false);
    assert.equal(res.status, 401);
  }
  assert.equal((await request({ site: "cross-site", action: "touch" })).res.status, 403);
  const stale = await request({ session: idle.sessionTag("other"), action: "touch" });
  assert.equal(stale.res.status, 401);
  assert.equal(stale.res.cookies.getAll().length, 0);
});

test("token refresh, passive checks and suspended timers never extend idle time", async () => {
  const { res } = await request({ refresh: true });
  assert.equal(res.cookies.get(cookie).value, "renewed");
  assert.equal(res.cookies.has(idle.IDLE_COOKIE), false);
  assert.equal((await res.json()).remaining, 1799000);
  const late = await request({ action: "touch", age: "90000" });
  assert.equal(late.res.cookies.has(idle.IDLE_COOKIE), false);
  const touch = await request({ action: "touch", age: "300" });
  const stamp2 = touch.res.cookies.get(idle.IDLE_COOKIE);
  assert.ok(stamp2.httpOnly);
  assert.equal(idle.readIdle(stamp2.value, now).issued, now - 300);
  const otherTab = await request({ value: stamp2.value });
  assert.equal((await otherTab.res.json()).remaining, 1799700);
});

test("visible trusted input renews, passive tab resume checks, expired tab redirects", async () => {
  const events = {}, actions = [], timers = new Map();
  let destination, cleanup, status = 200;
  const window = { addEventListener: (n, f) => { events[n] = f; }, removeEventListener: n => delete events[n],
    setTimeout: (f, ms) => { timers.set(f, ms); return f; }, clearTimeout: f => timers.delete(f),
    location: { replace: href => { destination = href; } } };
  const { default: component } = load("src/components/IdleSession.tsx", {
    react: { useEffect: f => { cleanup = f(); } },
  }, { window, document: window, Date: { now: () => now }, fetch: async (_, { headers }) => {
    actions.push(headers["x-idle-action"]);
    return Response.json({ remaining: 1800000 }, { status });
  } });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  component({ tag, remaining: 1000 });
  assert.equal([...timers.values()][0], 1000);
  events.pointerdown({ isTrusted: false });
  window.hidden = true;
  events.keydown({ isTrusted: true });
  window.hidden = false;
  events.visibilitychange();
  await flush();
  events.keydown({ isTrusted: true });
  await flush();
  status = 401;
  [...timers.keys()][0]();
  await flush();
  assert.deepEqual(actions, ["check", "touch", "check"]);
  assert.equal(destination, "/login");
  cleanup();
  assert.equal(Object.keys(events).length, 0);
});
