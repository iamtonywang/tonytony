import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const revision = "22222222-2222-4222-8222-222222222222";
const source = readFileSync("src/app/api/mypage/withdraw/route.ts", "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

async function run({ result = "withdrawn", extra, site = "same-origin", rotated = true, ack = true } = {}) {
  const events = [];
  const user = { id: "member", email: "member@example.invalid" };
  const signOut = ({ scope }) => { events.push(scope); return Promise.resolve({}); };
  const verifier = { auth: { signOut, signInWithPassword({ password }) {
    events.push("proof");
    return password === "secret" ? { data: { session: {}, user } } : { error: true };
  } } };
  const admin = {
    rpc(name, args) {
      if (name === "cleanup_withdrawn_v1") {
        assert.equal(args.p_auth, user.id);
        assert.match(args.p_email, /^withdrawn-/);
        events.push("ack");
        return { data: ack };
      }
      assert.equal(name, "withdraw_member_v1");
      assert.deepEqual({ ...args }, { p_member: "7", p_auth: user.id, p_revision: revision });
      events.push("rpc");
      return { data: result };
    },
    auth: { admin: { async updateUserById(id, attrs) {
      assert.equal(id, user.id);
      assert.match(attrs.email, /^withdrawn-/);
      assert.notEqual(attrs.password, "secret");
      events.push("rotate");
      return rotated ? { data: { user: { id, email: attrs.email } } } : { error: true };
    } } },
  };
  const expired = [];
  const mocks = {
    "next/headers": { cookies: async () => ({ delete: name => expired.push(name) }) },
    "@supabase/supabase-js": { createClient: () => verifier },
    "@/lib/memberSession": { getMemberSession: () => ({ authenticated: true, userId: 7 }) },
    "@/lib/supabase/server": { getSupabaseServerClient: () => ({ auth: { signOut, getUser: () => ({ data: { user } }) } }) },
    "@/lib/supabase/admin": { getSupabaseAdminClient: () => admin },
    "@/lib/supabase/target": { requireDatabaseTarget: () => ({ url: "loopback", anonKey: "anon" }) },
  };
  const exports = {}, cleanup = {};
  const context = { Response, crypto, require: name => mocks[name] };
  vm.runInNewContext(ts.transpileModule(readFileSync("src/lib/withdrawCleanup.ts", "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, { ...context, exports: cleanup });
  mocks["@/lib/withdrawCleanup"] = cleanup;
  vm.runInNewContext(js, { ...context, exports });
  const res = await exports.POST(new Request("https://shop.invalid", {
    method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": site },
    body: JSON.stringify({ revision, confirm: "탈퇴", password: "secret", ...extra }),
  }));
  return { events, expired, status: res.status, body: await res.json() };
}

test("withdrawal rejects cross-origin, forged ID, missing confirmation, invalid password", async () => {
  for (const opts of [{ site: "cross-site" }, { extra: { user_id: 9 } }, { extra: { confirm: "" } }])
    assert.deepEqual((await run(opts)).events, []);
  assert.deepEqual((await run({ extra: { password: "bad" } })).events, ["proof"]);
});

test("withdrawal never rotates credentials for admin, stale, denied or unsettled members", async () => {
  for (const result of ["admin", "stale", "denied", "pending"]) {
    const r = await run({ result });
    assert.deepEqual(r.events, ["proof", "local", "rpc"]);
    assert.equal(r.body.ok, false);
  }
});

test("withdrawal revokes sessions after commit and reports partial auth cleanup separately", async () => {
  for (const rotated of [true, false]) {
    const r = await run({ rotated });
    assert.deepEqual(r.events, ["proof", "local", "rpc", "global", "rotate", ...(rotated ? ["ack"] : [])]);
    assert.equal(r.body.ok, true);
    assert.equal(Boolean(r.body.message), !rotated);
  }
  assert.ok((await run({ ack: false })).body.message);
});

test("visitor identifier expires only after committed membership closure", async () => {
  for (const result of ["admin", "pending", "denied", "stale", "unknown"])
    assert.deepEqual((await run({ result })).expired, []);
  for (const rotated of [true, false])
    assert.deepEqual((await run({ rotated })).expired, ["tonytony_visitor_token"]);
});
