import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file, mocks = {}) {
  const source = readFileSync("src/" + file + ".ts", "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, Response, require(name) {
    assert.ok(Object.hasOwn(mocks, name), name);
    return mocks[name];
  } });
  return exports;
}

test("login and signup preserve only an internal product or checkout destination", () => {
  const { productReturn, accountLink } = load("lib/productReturn");
  for (const path of ["/products/nigajun-44", "/purchase/nigajun-44"]) {
    assert.equal(productReturn(path), path);
    for (const route of ["/login", "/signup"])
      assert.equal(accountLink(route, path), route + "?returnTo=" + encodeURIComponent(path));
  }
  for (const value of ["https://invalid.test", "//invalid.test", "/admin", "javascript:void(0)",
    "/products/../a", "/purchase/x?redirect=1", "/products/x#foo", "/products/x%2fabc",
    "/products/x\\evil", "/purchase/x\n", ["/products/item"], undefined, {}]) {
    assert.equal(productReturn(value), "/");
    assert.equal(accountLink("/login", value), "/login");
  }
});

function fixture({ member = true, verified = "auth-id", result = { data: "saved" } } = {}) {
  const operations = [];
  const user = { id: "auth-id", email: "u_6162@example.com" };
  const db = { auth: { getUser: async () => ({ data: { user } }) } };
  const verifier = { auth: {
    async signInWithPassword({ email, password }) {
      assert.equal(email, user.email);
      operations.push("verify");
      if (password !== "password") return { error: true };
      return { data: { session: {}, user: { id: verified } } };
    },
    async signOut({ scope }) { operations.push(scope); return {}; },
  } };
  const rpc = async (name, args) => {
    assert.equal(name, "save_verified_profile_v1");
    operations.push({ ...args });
    return result;
  };
  const { POST } = load("app/api/mypage/profile/route", {
    "@/lib/phoneProof": { consume: async () => false },
    "@supabase/supabase-js": { createClient: () => verifier },
    "@/lib/memberSession": { getMemberSession: () => ({ authenticated: member, userId: 7 }) },
    "@/lib/supabase/admin": { getSupabaseAdminClient: () => ({ rpc }) },
    "@/lib/supabase/server-readonly": { getSupabaseServerReadonlyClient: () => db },
    "@/lib/supabase/target": { requireDatabaseTarget: () => ({ url: "loopback", anonKey: "anon" }) },
  });
  const post = (extra = {}, site = "same-origin") => POST(new Request("https://shop.invalid", {
    method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": site },
    body: JSON.stringify({ revision: "22222222-2222-4222-8222-222222222222", realName: "Member",
      phone: "010-1234-5678", password: "password", contactEmail: "contact@shop.invalid",
      zipcode: "12345", address1: "Address", address2: "", ...extra }),
  }));
  return { post, operations };
}

test("profile writes are bound to active session and independent password proof", async () => {
  const { post, operations } = fixture();
  assert.equal((await post()).status, 200);
  assert.deepEqual(operations, ["verify", "local", {
    p_verified: false, p_member: "7", p_auth: "auth-id", p_revision: "22222222-2222-4222-8222-222222222222",
    p_name: "Member", p_phone: "01012345678", p_contact: "contact@shop.invalid",
    p_zip: "12345", p_address1: "Address", p_address2: null,
  }]);
  const wrong = fixture({ verified: "another" });
  assert.equal((await wrong.post()).status, 403);
  assert.deepEqual(wrong.operations, ["verify", "local"]);
  assert.equal((await fixture({ member: false }).post()).status, 401);
});

test("profile rejects untrusted owner, internal email, invalid delivery and cross-site requests", async () => {
  const { post, operations } = fixture();
  for (const bad of [{ id: 7 }, { email: "a@example.invalid" }, { contactEmail: "u_123@EXAMPLE.COM" },
    { realName: "" }, { address1: "" }, { zipcode: "abc" }, { phone: "0100000" }, { revision: null }])
    assert.equal((await post(bad)).status, 400);
  assert.equal((await post({}, "cross-site")).status, 403);
  assert.deepEqual(operations, []);
  assert.equal((await post({ password: "bad" })).status, 403);
  assert.deepEqual(operations, ["verify"]);
});

test("profile rejects stale or duplicate writes and suppresses DB details", async () => {
  for (const [result, status] of [[{ data: "stale" }, 409], [{ error: { code: "23505" } }, 409],
    [{ data: "denied" }, 403], [{ error: { message: "sensitive" } }, 503]]) {
    const response = await fixture({ result }).post();
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /sensitive/);
  }
});

test("parallel profile reads remain scoped to the member and fail closed for address edits", async () => {
  for (const failed of [false, true]) {
    const queried = [];
    const db = { from(table) {
      return {
        select() { return this; },
        eq(field, id) {
          assert.equal(field, table === "users" ? "id" : "user_id");
          assert.equal(id, 7);
          return this;
        },
        limit() {
          queried.push(table);
          return Promise.resolve().then(() => {
            assert.equal(queried.length, 2);
            if (table === "users") return { data: [{ id: 7, login_id: "buyer", profile_revision: 5 }] };
            return failed ? { data: null, error: Error("unavailable") } : { data: [{ address1: "example" }] };
          });
        },
      };
    }};
    const { getMyPageSummary } = load("app/mypage/_server/getMyPageSummary", {
      "@/lib/memberSession": { getMemberSession: () => ({ authenticated: true, loginId: "buyer", userId: 7 }) },
      "@/lib/supabase/server-readonly": { getSupabaseServerReadonlyClient: () => db },
    });
    const summary = await getMyPageSummary();
    assert.equal(summary.revision, failed ? null : 5);
    assert.equal(summary.address1, failed ? null : "example");
  }
});
