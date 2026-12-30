import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import vm from "node:vm";
import ts from "typescript";

// Run the source with a closed import map, synthetic identities and no network.
function fixture(status = "active", admin = null, authFlags = {}) {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" };
  const writes = {}, reads = [];
  const uid = status === "guest" ? null : { id: "fixture", ...authFlags };
  const rows = {
    users: [{ id: 7, auth_user_id: "fixture", login_id: "member", user_status: status }],
    admins: admin ? [{ user_id: 7, admin_status: admin, admin_role: "super_admin" }] : [],
    products: [{ id: 8, slug: "item", product_name: "Item" }],
    user_profiles: [], public_board_users: [],
    orders: [], payments: [], order_items: [], refunds: [],
  };
  for (const table of ["inquiries", "reviews"]) {
    rows[table] = [7, 9, 10].map(id => ({
      id, user_id: id, product_id: 8, content: "text" + id, is_private: id !== 10,
      created_at: "2025-02-01", review_status: "active", inquiry_status: "active",
    }));
  }
  const db = {
    auth: { getUser: async () => ({ data: { user: uid } }) },
    rpc(name, args) {
      if (name === "legacy_order_inquiry_v1") {
        writes.legacy = args;
        return { data: rows.boardCode ?? "ok" };
      }
      if (name === "company_cash_v1") {
        writes.cash = args;
        return rows.failure ? { error: { message: "private" } } : { data: { state: rows.cashResult ?? "ok" } };
      }
      if (name === "direct_board_post_v1") {
        writes.board = args;
        return rows.failure ? { error: { message: "sensitive" } } : { data: rows.boardCode ?? "ok" };
      }
      if (name === "direct_checkout_v1") {
        assert.equal(args.p_member, "7");
        writes.rpc = args;
        if (rows.failure) return { error: { code: "PGRST202" } };
        if (rows.response) return { data: rows.response };
        return { data: { key: args.p_key, state: "quoted", shipping: "300", discount: "200",
          currency: "KRW", total: "2500", revision: "v1" } };
      }
      if (name === "admin_records_v1") {
        assert.equal(args.p_actor, "7");
        assert.equal(args.p_operation, "summary");
        const area = args.p_area;
        if (rows.deniedScope === area) return { data: { state: "denied" } };
        if (rows.failedScope === area) return { error: { message: "unavailable" } };
        const data = { total: rows[area].length, recent: 0, approved: 0,
          pending: rows[area].filter(r => r.order_status === "pending" || r.refund_status === "requested").length };
        return { data: { state: "ok", data } };
      }
      if (name === "is_shop_owner_v1") return {data:rows.owner ?? !!admin, error:rows.ownerError};
      assert.equal(name, "admin_dashboard_site_visit_stats");
      return { data: null };
    },
    from(table) {
      reads.push(table);
      assert.ok(table in rows, table);
      let data = rows[table];
      return {
        range(a,b) { data = data.slice(a,b+1); return this; },
        or(rule) { assert.equal(rule, "is_private.eq.false,user_id.eq.7"); data = data.filter(row => !row.is_private || row.user_id === 7); return this; },
        select() { return this; }, order() { return this; }, gte() { return this; },
        limit(n) { data = data.slice(0, n); return this; },
        eq(k, v) { data = data.filter(row => row[k] === v); return this; },
        is(k, v) { data = data.filter(row => row[k] === v); return this; },
        in(k, values) { data = data.filter(row => values.includes(row[k])); return this; },
        insert(row) { writes[table] = row; data = [{ ...row, id: 42 }]; return this; },
        single() { return { data: data[0] }; }, maybeSingle() { return this.single(); },
        then(resolve) { resolve(rows.failTable === table ? { error: {message:"sensitive"} } : { data, count: data.length }); },
      };
    },
  };
  const mocks = {
    "server-only": {}, react: { cache: f => f },
    "next/server": { NextResponse: Response },
    "next/navigation": { notFound() { throw Error("404"); } },
    "@/lib/supabase/admin": { getSupabaseAdminClient: () => db },
    "@/lib/supabase/public": { getSupabasePublicClient: () => db },
    "@/lib/supabase/server": { getSupabaseServerClient: () => db },
    "@/lib/supabase/server-readonly": { getSupabaseServerReadonlyClient: () => db },
    "@/app/products/_server/getProductBySlug": {
      getProductBySlug: slug => ({ slug, finalPriceAmount: 1200, productStatus: "active", isVisible: true }),
    },
  };
  function load(id) {
    if (Object.hasOwn(mocks, id)) return mocks[id];
    assert.ok(id.startsWith("@/"), id);
    const file = "src/" + id.slice(2) + (id.endsWith("/page") ? ".tsx" : ".ts");
    const js = ts.transpileModule(readFileSync(file, "utf8"), {
      fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const exports = {};
    const require = path => load(path.startsWith(".") ? posix.join(posix.dirname(id), path) : path);
    vm.runInNewContext(js, { exports, require, Response, URL, process: { env } }, { filename: file });
    return exports;
  }
  const order = (extra, origin = "http://localhost:3000", requestOrigin = origin) => load("@/app/api/orders/route").POST({
    url: origin + "/api/orders", headers: new Headers({origin: requestOrigin}), json: async () => ({
    action: "quote", key: "22222222-2222-4222-8222-222222222222",
    productId: "9007199254740993", priceId: "12", unit: "1200.00", address2: "", name: "Item",
    slug: "item", quantity: 2, receiverName: "Other", receiverPhone: "123", receiverEmail: "other@example.invalid", buyerName: "Test", buyerPhone: "000", buyerEmail: "a@example.invalid",
    zipcode: "00000", address1: "test", agreeToTerms: true, paymentMethod: "card", ...extra,
  }) });
  return { load, order, reads, writes, rows, env };
}

test("order endpoint closes unconfigured sales and rejects cross-site writes without losing status access", async () => {
  const f = fixture();
  const host = "https://www.iamtonywang.com";
  assert.equal((await f.order({},host,"https://other.invalid")).status,403);
  assert.equal((await f.order({},host)).status,503);
  f.env.NEXT_PUBLIC_SUPABASE_URL = "https://other.supabase.co";
  assert.equal((await f.order({})).status,503);
  Object.assign(f.env,{VERCEL_ENV:"preview",TOSS_LIVE_ENABLED:"true",TOSS_CLIENT_KEY:"live_ck_fixture",
    TOSS_SECRET_KEY:"live_sk_fixture",TOSS_MID:"fixture"});
  assert.equal((await f.order({},host)).status,503);
  f.env.VERCEL_ENV="production";
  assert.equal((await f.order({},host)).status,503);
  Object.assign(f.env,{TOSS_REFUNDS_ENABLED:"true",TOSS_VERIFIED_MID:"changed"});
  assert.equal((await f.order({},host)).status,503);
  f.env.TOSS_VERIFIED_MID="fixture";
  assert.equal((await f.order({},"https://iamtonywang.com")).status,503);
  assert.deepEqual(f.writes,{});
  assert.equal((await f.order({},host)).status,200);
});

const adminPath = "@/app/admin/_server/";
test("banned and deleted identities cannot use a still-active staff row", async()=>{
  for (const flags of [{banned_until:"2999-01-01T00:00:00Z"},{deleted_at:"2020-01-01T00:00:00Z"},{banned_until:"invalid"}]) {
    const {load}=fixture("active","active",flags);
    assert.equal((await load(adminPath+"getAdminSession").getAdminSession()).isAdmin,false);
  }
});
for (const status of ["guest", "blocked", "withdrawn", "active"]) {
  test("session and checkout " + status, async () => {
    const { load, reads, writes, order } = fixture(status);
    const active = status === "active";
    const header = await load("@/components/sections/Header/_server/getHeaderSession").getHeaderSession();
    assert.deepEqual({ ...header }, { isLoggedIn: active, isAdmin: false });
    const res = await load("@/app/api/auth/session/route").GET();
    assert.deepEqual(await res.json(), { authenticated: active });
    const my = await load("@/app/mypage/_server/getMyPageSummary").getMyPageSummary();
    assert.equal(my?.loginId ?? null, active ? "member" : null);
    assert.equal((await order({})).status, active ? 200 : 401);
    assert.ok(!reads.some(t => /admin|partner|settlement/.test(t)));
    if (!active) return assert.deepEqual(writes, {});
    assert.equal(writes.rpc.p_member, "7");
    assert.equal(writes.rpc.p_body.productId, "9007199254740993");
    assert.ok(!Object.keys(writes.rpc.p_body).some(k => /partner|referral|point/.test(k)));
  });
}
test("old order is owner-only history, zero shipping remains a direct order", async () => {
  const { load, rows, writes } = fixture();
  rows.orders.push({ id: "1", user_id: 7, shipping_amount: null, order_number: "old" },
    { id: "2", user_id: 7, shipping_amount: 0, order_number: "new" },
    { id: "3", user_id: 9, shipping_amount: null, order_number: "other" });
  rows.order_items.push({ order_id: "1", "orders.user_id": 7, product_name_snapshot: "original", quantity: 2 });
  const { items } = await (await load("@/app/api/mypage/orders/route").GET()).json();
  assert.deepEqual(items.map(x => [x.orderNumber, x.direct]), [["old",false],["new",true]]);
  assert.deepEqual(items[0].products, ["original × 2"]);
  assert.deepEqual(writes, {});
});

test("cash operations are scoped, integer KRW only, do not accept client actor or state", async () => {
  const post = (f, body, origin = "https://shop.test") => f.load("@/app/api/admin/cash/route").POST(
    new Request("https://shop.test/api/admin/cash",{method:"POST",headers:{"Content-Type":"application/json",origin},
      body:JSON.stringify(body)}));
  const bank = {operation:"bank",batch:"batch1",reference:"bank1",amount:"3000"};
  const f = fixture("active","active");
  assert.equal((await post(fixture(),bank)).status,403);
  assert.equal((await post(f,bank,"https://other.test")).status,403);
  for (const amount of ["1.1","1e3"," 1",1,"",null]) assert.equal((await post(f,{...bank,amount})).status,400);
  assert.equal((await post(f,{...bank,operation:"statement",lines:[null]})).status,400);
  assert.equal(f.writes.cash,undefined);
  assert.equal((await post(f,{...bank,actor:"999",state:"matched"})).status,200);
  assert.equal(f.writes.cash.p_actor,"7");
  assert.deepEqual({...f.writes.cash.p_body},bank);
  f.rows.cashResult = "duplicate";
  assert.equal((await post(f,bank)).status,409);
  f.rows.failure = true;
  assert.equal((await post(f,bank)).status,503);
});
test("legacy inputs cannot alter checkout", async () => {
  for (const input of [{ userId: 9 }, { finalAmount: 1 }, { partnerId: 1 }, { referral_code: "a" }, { pointUsedAmount: 50 }, { paymentMethod: "point" }]) {
    const { order, writes } = fixture();
    assert.equal((await order(input)).status, 400);
    assert.deepEqual(writes, {});
  }
  const { order, rows, writes } = fixture();
  rows.users[0].partner_id = 99;
  assert.equal((await order({ pointUsedAmount: 0 })).status, 400);
  assert.equal((await (await order({})).json()).quote.total, "2500");
  assert.equal(writes.rpc.p_body.partner_id, undefined);
});

for (const [status, admin, allowed, visible] of [
  ["guest", null, false, 1], ["active", null, false, 3], ["active", "inactive", false, 3],
  ["blocked", "active", false, 1], ["withdrawn", "active", false, 1], ["active", "active", true, 3],
]) {
  test("admin and private content " + status + "/" + admin, async () => {
    const { load } = fixture(status, admin);
    const guard = load(adminPath + "getAdminSession");
    assert.equal((await guard.getAdminSession()).isAdmin, allowed);
    const result = await load("@/app/products/_server/getProductBoardBySlug").getProductBoardBySlug("item", { id: 8 });
    assert.equal(result.length, visible);
    assert.ok(!JSON.stringify(result).includes("text9"));
    const { requireActiveAdmin } = load("@/app/admin/orders/_server/requireActiveAdmin");
    assert.equal((await requireActiveAdmin()).ok, false);
  });
}
test("unbound super admin has no store access", async () => {
  const {load, rows} = fixture("active", "active");
  rows.owner = false;
  assert.equal((await load(adminPath+"getAdminSession").getAdminSession()).isAdmin, false);
});
test("header exposes only session flags and follows the dashboard's owner check", async () => {
  for (const [admin, owner, ownerError, expected] of [
    ["active",true,null,true], ["active",false,null,false], ["active",true,{},false],
    ["inactive",true,null,false], [null,false,null,false], [null,true,null,false],
  ]) {
    const {load, rows, reads} = fixture("active", admin);
    Object.assign(rows, { owner, ownerError });
    const header = await load("@/components/sections/Header/_server/getHeaderSession").getHeaderSession();
    assert.deepEqual({...header}, {isLoggedIn:true, isAdmin:expected});
    if (!owner || ownerError) assert.ok(!reads.includes("admins"));
    assert.equal((await load(adminPath+"getAdminSession").getAdminSession()).isAdmin, expected);
  }
});
test("U10 and dashboard totals", async () => {
  const { load, rows, reads } = fixture("active", "active");
  const { canWrite } = load(adminPath + "adminWrite");
  for (const a of ["price", "inquiry", "approve", "reject", "complete"]) assert.equal(await canWrite(a), false);
  rows.orders.push({ order_status: "pending" });
  rows.refunds.push({ refund_status: "requested" });
  const summary = await load(adminPath + "getAdminDashboardSummary").getAdminDashboardSummary();
  assert.equal(summary.alerts.totalPendingCount, 2);
  assert.equal(summary.refunds.approved, 0);
  rows.deniedScope = "users";
  rows.failedScope = "orders";
  const partial = await load(adminPath + "getAdminDashboardSummary").getAdminDashboardSummary();
  assert.equal(partial.users, null);
  assert.equal(partial.orders, undefined);
  assert.equal(partial.refunds.pending, 1);
  assert.equal(partial.alerts, null);
  assert.ok(!reads.some(t => ["orders","refunds"].includes(t)));
  assert.ok(!reads.some(t => /partner|settlement/.test(t)));
  rows.admins[0].admin_role = "unknown";
  assert.equal((await load(adminPath + "getAdminSession").getAdminSession()).isAdmin, false);
});

const retired = {
  GET: ["partner/settlements", "partner/settlement-requests", "partner/point-logs", "partner/bank-account",
    "mypage/partner", "admin/partners/list", "admin/partners/detail/[loginId]", "admin/partners/applications",
    "admin/settlements/list", "admin/settlements/detail", "admin/orders/detail/[orderNumber]"],
  POST: ["partner/settlement-requests", "admin/partners/approve", "admin/partners/block", "admin/partners/codes/issue",
    "admin/partners/codes/deactivate", "admin/settlements/approve", "admin/settlements/pay", "admin/settlements/reject"],
};
for (const [method, paths] of Object.entries(retired)) {
  for (const path of paths) test(method + " " + path, async () => {
    const { load, reads } = fixture("active", "active");
    const res = await load("@/app/api/" + path + "/route")[method]();
    assert.equal(res.status, 410);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepEqual(reads, []);
  });
}
for (const path of ["partner", "admin/partners", "admin/settlements"]) {
  test("page " + path, () => assert.throws(() => fixture().load("@/app/" + path + "/page").default(), /404/));
}

for (const role of ["operator", "super_admin", "cs_manager", "settlement_manager"]) {
  test("unassigned sensitive reads denied to " + role, async () => {
    const { load, rows } = fixture("active", "active");
    rows.admins[0].admin_role = role;
    assert.equal((await load(adminPath + "getAdminSession").getAdminSession()).isAdmin, role === "super_admin");
    for (const path of ["users/list", "orders/list", "refunds/list", "products/inquiries", "products/reviews"]) {
      const response = await load("@/app/api/admin/" + path + "/route").GET({});
      assert.equal(response.status, 403, path);
    }
    const board = await load("@/app/products/_server/getProductBoardBySlug").getProductBoardBySlug("item", { id: 8 });
    assert.equal(board.length, 3);
    assert.ok(!JSON.stringify(board).includes("text9"));
    const myOrders = load("@/app/api/mypage/orders/route");
    rows.orders.push({ id: 3, user_id: 9, order_number: "other" });
    assert.deepEqual((await (await myOrders.GET({})).json()).items, []);
  });
}

test("checkout rejects bad input before RPC", async () => {
  for (const input of [{ p_member: "9" }, { userId: 9 }, { quantity: 0 }, { quantity: 1.5 }, { quantity: 2147483648 }, { quantity: "1" },
    { quantity: 2147483647 }, { unit: "0" }, { unit: "0.001" }, { unit: "1e3" }, { productId: 9007199254740992 },
    { productId: "9223372036854775808" }, { receiverEmail: "" }, { receiverPhone: "" }, { receiverName: "" }, { buyerEmail: "u_6162@example.com" }, { receiverEmail: "u_6162@example.com" }, { action: "submit" }, { key: "bad" },
    { agreeToTerms: false }, { action: "submit", accepted: { total: "1" } }]) {
    const f = fixture();
    assert.equal((await f.order(input)).status, 400);
    assert.deepEqual(f.writes, {});
  }
});
test("checkout verifies base fee, threshold, surcharge and terms before accepting a quote", async () => {
  const f = fixture();
  const terms = { shipping: 500, freeAt: 2200, base: 0, extra: 300, returnFee: 100, exchangeFee: 200,
    delivery: "fixture", returns: "fixture", returnAddress: "fixture" };
  const quote = { currency: "KRW", revision: "v2", total: "2500", shipping: "300", discount: "200", terms };
  const key = "22222222-2222-4222-8222-222222222222";
  f.rows.response = { key, state: "quoted", ...quote };
  assert.deepEqual((await (await f.order({})).json()).quote, quote);
  for (const patch of [{ base: 500 }, { freeAt: 2201 }, { freeAt: 0 }, { extra: 0 }, { returnFee: -1 },
    { delivery: " " }, { exchangeFee: 0.5 }, { returns: null }, { returnAddress: "" }, { unknown: 0 }]) {
    assert.equal((await f.order({ action: "submit", accepted: { ...quote, terms: { ...terms, ...patch } } })).status, 400);
  }
  assert.equal((await f.order({ zipcode: "1234" })).status, 400);
  assert.equal((await f.order({ zipcode: "1234A" })).status, 400);
  f.rows.response = { key, state: "committed", orderNumber: "ORD-1700000000000-000001" };
  assert.equal((await f.order({ action: "submit", accepted: quote })).status, 200);
  assert.deepEqual(JSON.parse(JSON.stringify(f.writes.rpc.p_body.accepted)), quote);
  const below = { ...quote, shipping: "800", total: "3000", terms: { ...terms, freeAt: 2201, base: 500 } };
  assert.equal((await f.order({ action: "submit", accepted: below })).status, 200);
});
test("invalid costs and missing RPC cannot produce receipts", async () => {
  const f = fixture();
  f.rows.failure = true;
  assert.equal((await f.order({})).status, 503);
  f.rows.failure = false;
  for (const response of [{ state: "quoted", total: "1" }, { state: "committed", orderNumber: "ORD-1-X" },
    { state: "quoted", total: "2400", shipping: "300", currency: "KRW", discount: "0", revision: "1" }]) {
    f.rows.response = { ...response, key: f.writes.rpc.p_key };
    assert.equal((await f.order({})).status, 503);
  }
  f.rows.response = { state: "conflict", key: f.writes.rpc.p_key };
  assert.equal((await f.order({})).status, 409);
  assert.deepEqual(Object.keys(f.writes), ["rpc"]);
});
test("confirmed quote reaches only one transaction and status returns the same receipt", async () => {
  const f = fixture();
  const accepted = (await (await f.order({ buyerName: "", buyerEmail: undefined })).json()).quote;
  assert.equal(f.writes.rpc.p_body.buyerName, null);
  assert.equal(f.writes.rpc.p_body.buyerEmail, null);
  assert.equal(f.writes.rpc.p_body.receiverName, "Other");
  const key = f.writes.rpc.p_key;
  const orderNumber = "ORD-1700000000000-00A9ZX";
  f.rows.response = { state: "committed", key, orderNumber };
  assert.equal((await (await f.order({ action: "submit", accepted })).json()).orderNumber, orderNumber);
  assert.equal(f.writes.rpc.p_body.accepted.total, "2500");
  const res = await f.load("@/app/api/orders/route").POST({ json: async () => ({ action: "status", key }) });
  assert.equal((await res.json()).orderNumber, orderNumber);
  assert.deepEqual(Object.keys(f.writes.rpc.p_body), []);
});
test("purchase projection preserves adjacent IDs and rejects contradictory prices", async () => {
  for (const id of ["9007199254740992", "9007199254740993"]) {
    const { rows, load } = fixture();
    rows.products = [{ id, slug: "item", product_name: "Test", is_visible: true, product_status: "active" }];
    const price = { id: "44", product_id: id, is_active: true, effective_from: "2020-01-01", effective_to: null,
      price_amount: "1000.00", discount_amount: "100.00", final_price_amount: "900.00", currency: "KRW" };
    rows.product_prices = [price];
    rows.product_media = [];
    const { purchaseProduct } = load("@/lib/purchaseProduct");
    assert.equal((await purchaseProduct("item")).offer.productId, id);
    rows.product_prices.push(price);
    assert.equal(await purchaseProduct("item"), null);
    rows.product_prices.pop();
    for (const override of [{ final_price_amount: "100.00" }, { effective_to: "2020-02-01" }, { currency: "USD" }]) {
      rows.product_prices = [{ ...price, ...override }];
      assert.equal(await purchaseProduct("item"), null);
    }
    rows.products[0].id = Number(id);
    assert.equal(await purchaseProduct("item"), null);
  }
});

// A small hook harness exercises the real click handler without a browser or network.
test("double click, lost response and reload preserve one request key", async () => {
  const sent = [], saved = new Map(), hooks = [];
  let index = 0;
  const useState = value => {
    const slot = index++;
    if (!(slot in hooks)) hooks[slot] = value;
    return [hooks[slot], next => { hooks[slot] = next; }];
  };
  const react = { useState, useRef: current => useState({ current })[0], useCallback: f => f };
  let submit, selectAddress;
  const jsx = (type, props) => {
    if (props.onSubmitClick) submit = props;
    if (props.onLookupResult) selectAddress = props.onLookupResult;
    return null;
  };
  const storage = {};
  const require = id => id === "@/lib/checkoutSession" ? storage : id === "@/lib/language" ? { useLanguage: () => "ko" } : id === "react" ? react : id === "react/jsx-runtime" ? { jsx, jsxs: jsx } : { default: {} };
  const exports = {};
  const fileName = "src/app/purchase/[slug]/_components/PurchasePageClient.tsx";
  const js = ts.transpileModule(readFileSync(fileName, "utf8"), {
    fileName, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const sessionStorage = { getItem: k => saved.get(k), setItem: (k, v) => saved.set(k, v), removeItem: k => saved.delete(k) };
  vm.runInNewContext(ts.transpileModule(readFileSync("src/lib/checkoutSession.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports: storage, sessionStorage });
  let committed = false, loseStatus = true;
  const fetch = async (_, init) => {
    const req = JSON.parse(init.body);
    sent.push(req);
    if (req.action === "quote" && sent.length === 1) throw Error("quote lost");
    if (req.action === "quote") return Response.json({ ok: true, state: "quoted", quote: { total: "1900" } });
    if (req.action === "status" && loseStatus) { loseStatus = false; throw Error("lost status"); }
    if (req.action === "submit") { committed = true; throw Error("lost"); }
    return Response.json({ ok: true, state: committed ? "committed" : "missing", orderNumber: "ORD-1700000000000-00A9ZX" });
  };
  vm.runInNewContext(js, { require, exports, crypto, fetch, sessionStorage, AbortSignal });
  const render = () => {
    index = 0;
    exports.default({ aggregateData: { offer: { slug: "item", unit: "900.00" }, buyerDefaults: { name: "private" } } });
  };
  render();
  await submit.onSubmitClick();
  assert.equal(sent.length,0);
  selectAddress("00000","test");
  render();
  await Promise.all([submit.onSubmitClick(), submit.onSubmitClick()]);
  render();
  assert.equal(submit.label, "최종 금액 확인");
  assert.equal(saved.size, 0);
  assert.equal(sent.length, 1);
  await submit.onSubmitClick();
  assert.equal(sent[1].action, "quote");
  sent.shift();
  render();
  assert.equal(submit.label, "주문 접수");
  await submit.onSubmitClick();
  render();
  assert.equal(submit.label, "주문 결과 확인");
  await submit.onSubmitClick();
  render();
  assert.equal(submit.label, "최종 금액 확인");
  assert.deepEqual(sent.map(r => r.action), ["quote", "status", "status"]);
  await submit.onSubmitClick();
  render();
  assert.equal(submit.label, "주문 접수");
  await Promise.all([submit.onSubmitClick(), submit.onSubmitClick()]);
  assert.deepEqual([...saved.values()], [sent[0].key]);
  hooks.length = 0;
  render();
  await submit.onSubmitClick();
  render();
  assert.equal(submit.complete, true);
  assert.equal(saved.size, 0);
  assert.deepEqual(sent.map(r => r.action), ["quote", "status", "status", "status", "quote", "status", "submit", "status"]);
  assert.equal(new Set(sent.map(r => r.key)).size, 1);
});

test("internal authentication email is never used for checkout contacts", async () => {
  const { load, rows } = fixture();
  rows.users[0].email = "u_6162@example.com";
  rows.users[0].phone = "000";
  const defaults = await load("@/app/purchase/[slug]/_server/getPurchaseUserDefaults").getPurchaseUserDefaults();
  assert.equal(defaults.buyerDefaults.phone, "000");
  assert.equal(defaults.buyerDefaults.email, null);
  assert.equal(defaults.receiverDefaults.email, null);
});

// Provider replies are synthetic and the gateway has no network access.
function paymentModule() {
  const exports = {};
  const js = ts.transpileModule(readFileSync("src/lib/tossPayment.ts", "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(js, { exports, require: () => ({}), Response, process: { env: {} } });
  return exports;
}
const intent = { orderId: "ORD-1700000000000-00A9ZX", amount: 1900, paymentKey: "fixture_key" };
const paid = { ...intent, totalAmount: 1900, balanceAmount: 1900, status: "DONE", type: "NORMAL",
  currency: "KRW", mId: "fixture", method: "카드", approvedAt: "2026-01-02T00:00:00Z" };
test("unconfigured payments stop before provider or privileged DB access", async () => {
  for (const mode of ["prepare", "confirm"]) {
    const r = await paymentModule().handlePayment({}, mode);
    assert.equal(r.status, 503);
    assert.equal((await r.json()).code, "payments_not_ready");
  }
});
test("receipt mismatch, refusal, reversal and incomplete approval never mark paid", async () => {
  const { settle } = paymentModule();
  for (const patch of [{ currency: "USD" }, { totalAmount: 1 }, { balanceAmount: 100 }, { mId: "other" }, { mId: undefined, mid: "fixture" },
    { status: "ABORTED" }, { paymentKey: "other" }, { orderId: "other" }, { status: "CANCELED" },
    { status: "IN_PROGRESS" }, { approvedAt: null }, { type: "BILLING" }, { method: "TRANSFER" }]) {
    const actions = [];
    const state = await settle(intent, "fixture", async a => { actions.push(a); return "confirm"; }, async () => ({ ...paid, ...patch }));
    assert.equal(state, "unknown");
    assert.deepEqual(actions, ["claim"]);
  }
});
test("timeout triggers lookup only and an internal failure cannot replay authorization", async () => {
  const { settle } = paymentModule();
  const calls = [];
  let claimed = false, recorded = false, first = true;
  async function transition(a) {
    if (recorded) return "paid";
    if (a === "record") {
      if (first) { first = false; throw Error("storage"); }
      recorded = true;
      return "paid";
    }
    if (claimed) return "lookup";
    claimed = true;
    return "confirm";
  }
  async function provider(a) {
    calls.push(a);
    if (a === "confirm") throw Error("lost response");
    return paid;
  }
  await assert.rejects(settle(intent, "fixture", transition, provider), /storage/);
  assert.equal(await settle(intent, "fixture", transition, provider), "paid");
  assert.equal(await settle(intent, "fixture", transition, provider), "paid");
  assert.equal(await settle(intent, "fixture", async () => "denied", provider), "denied");
  assert.deepEqual(calls, ["confirm", "lookup", "lookup"]);
});

// Fulfillment has no network and cannot issue real refunds from this harness.
function operations(active = true, admin = false) {
  const calls = [], exports = {};
  const mocks = {
    "server-only": {}, "node:crypto": { randomUUID: () => crypto.randomUUID() },
    "@/lib/memberSession": { getMemberSession: () => ({ authenticated: active, userId: 7 }) },
    "@/app/admin/_server/getAdminSession": { getAdminSession: () => ({ authenticated: active, isAdmin: active && admin, userId: active && admin ? 17 : null }) },
    "@/lib/supabase/admin": { getSupabaseAdminClient: () => ({
      rpc(name, args) {
        calls.push({ name, args });
        return { data: { state: "ok" } };
      },
    }) },
  };
  const js = ts.transpileModule(readFileSync("src/lib/fulfillment.ts", "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(js, { exports, require: id => mocks[id], Response, process: { env: {} } });
  const post = body => exports.fulfill({ headers: { get: () => null }, json: async () => ({
    orderNumber: "ORD-1700000000000-00A9ZX", version: 0, key: crypto.randomUUID(), reason: "test", ...body,
  }) });
  return { calls, post, reconcile: exports.reconcileFullRefund };
}
test("fulfillment authenticates, never accepts client amounts, actors or provider confirmation", async () => {
  assert.equal((await operations(false).post({ action: "view" })).status, 401);
  const { post, calls } = operations();
  for (const action of ["queue","manage","prepare","hold","release","ship","deliver","approve","reject",
    "accept_return","collect","receive","inspect","refund","restock",
    "x_collect","x_receive","x_inspect","x_ship","x_deliver","x_reject","x_sendback","x_sentback"]) {
    assert.equal((await post({ action })).status, 403);
  }
  for (const input of [{ action: "record" }, { action: "cancel", key: "" }, { action: "return", reason: " " },
    { action: "request", refundAmount: 1 }, { action: "request", actor: 2 }, { action: "view", paymentKey: "x" }]) {
    assert.equal((await post(input)).status, 400);
  }
  assert.equal(calls.length, 0);
  assert.equal((await post({ action: "request" })).status, 200);
  assert.equal(calls[0].args.p_actor, "7");
  assert.equal(calls[0].name, "direct_fulfillment_v1");
});
test("refund disabled until live configuration, shipment needs waybill", async () => {
  const { calls, post } = operations(true, true);
  assert.equal((await post({ action: "refund" })).status, 503);
  assert.equal((await post({ action: "ship" })).status, 400);
  assert.equal((await post({ action: "collect" })).status, 400);
  for (const action of ["x_collect","x_ship","x_sendback"]) assert.equal((await post({ action })).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await post({ action: "ship", carrier: "test", tracking: "123" })).status, 200);
  assert.equal(calls[0].args.p_data.tracking, "123");
  assert.equal(calls[0].args.p_actor, "17");
  assert.equal((await operations(false, true).post({ action: "manage" })).status, 401);
});
const cancelled = { ...paid, status: "CANCELED", balanceAmount: 0,
  cancels: [{ cancelStatus: "DONE", cancelAmount: 1900, canceledAt: "2026-01-03T01:00:00Z", transactionKey: "ref" }] };
test("lost refund response triggers lookup only; prior cancellation is not repeated", async () => {
  const { reconcile } = operations();
  const calls = [];
  const claim = { ...intent, state: "cancel" };
  const result = await reconcile(claim, "fixture", async action => {
    calls.push(action);
    if (action === "cancel") throw Error("lost response");
    return calls.length === 1 ? paid : cancelled;
  });
  assert.equal(result.reference, "ref");
  assert.deepEqual(calls, ["lookup","cancel","lookup"]);
  for (const state of ["cancel","lookup"]) {
    assert.equal((await reconcile({ ...intent, state }, "fixture", async op => {
      assert.equal(op, "lookup"); return cancelled;
    })).amount, 1900);
  }
  assert.equal(await reconcile({ ...intent, state:"lookup" }, "fixture", async op => {
    assert.equal(op,"lookup"); return paid;
  }), null);
});
test("partial, reversed, inconsistent or foreign evidence cannot complete a refund", async () => {
  const { reconcile } = operations();
  const line = cancelled.cancels[0];
  for (const patch of [{ mId:"other" }, { currency:"USD" }, { orderId:"x" }, { paymentKey:"wrong" },
    { totalAmount:1 }, { balanceAmount:1 }, { status:"PARTIAL_CANCELED" }, { cancels:[line,line] },
    { cancels:[{ ...line, cancelAmount:1 }] }, { cancels:[{ ...line, cancelStatus:"ABORTED" }] },
    { cancels:[{ ...line, transactionKey:"" }] }]) {
    assert.equal(await reconcile({ ...intent, state: "cancel" }, "fixture", async op => {
      assert.equal(op,"lookup"); return { ...cancelled, ...patch };
    }), null);
  }
});

test("refund preflight cannot consume a claim on failed lookup or send after losing ownership", async () => {
  const { reconcile } = operations();
  const calls = [];
  const claim = { ...intent, state: "preflight" };
  const reserve = async () => { calls.push("reserve"); return false; };
  await assert.rejects(reconcile(claim, "fixture", async () => { throw Error("timeout"); }, reserve));
  assert.deepEqual(calls, []);
  const provider = async op => { calls.push(op); return op === "lookup" ? paid : cancelled; };
  assert.equal(await reconcile(claim, "fixture", provider, reserve), null);
  assert.deepEqual(calls, ["lookup","reserve"]);
  const evidence = await reconcile(claim, "fixture", provider, async () => { calls.push("lock"); return true; });
  assert.equal(evidence.reference, "ref");
  assert.deepEqual(calls.slice(2), ["lookup","lock","cancel"]);
});

function boardRequest(extra = {}, origin = "https://iamtonywang.com") {
  return { url: "https://iamtonywang.com/api/products/inquiry", headers: new Headers({origin}),
    json: async () => ({ slug: "item", content: " text ", isPrivate: false, ...extra }) };
}
test("board post forces private inquiry and server identity, error redaction", async () => {
  const f = fixture();
  const save = f.load("@/app/api/products/inquiry/route").POST;
  assert.equal((await save(boardRequest({user_id: 9}))).status,200);
  assert.equal(f.writes.board.p_actor,"7");
  assert.equal(f.writes.board.p_private,true);
  f.rows.failure = true;
  const r = await save(boardRequest());
  assert.equal(r.status,503);
  assert.ok(!(await r.text()).includes("sensitive"));
});
test("legacy private inquiry uses session owner and never publishes hidden catalog data", async () => {
  const f = fixture();
  const save = f.load("@/app/api/products/inquiry/route").POST;
  const request = boardRequest({user_id: 9, orderNumber:"older", content:"help", isPrivate:false});
  assert.equal((await save(request)).status,200);
  assert.deepEqual({...f.writes.legacy},{p_actor:"7",p_number:"older",p_content:"help"});
  f.rows.boardCode = "denied";
  assert.equal((await save(request)).status,403);
  assert.equal((await fixture("guest").load("@/app/api/products/inquiry/route").POST(request)).status,401);
  f.rows.orders.push({user_id:7,shipping_amount:null,order_number:"older"},
    {user_id:9,shipping_amount:null,order_number:"other"},{user_id:7,shipping_amount:0,order_number:"new"});
  for(const row of f.rows.inquiries) Object.assign(row,{products:null,answer_content:"private reply",
    "products.is_visible":true,"products.product_status":"active"});
  const result=await f.load("@/app/api/products/board/route").GET({nextUrl:new URL("https://example.invalid/?kind=inquiry")});
  const body=await result.json();
  assert.deepEqual(body.previous,["older"]);
  assert.equal(body.items.length,1);
  assert.equal(body.items[0].products.slug,"");
  assert.equal(body.items[0].answer_content,"private reply");
});
test("board rejects forged origins, guests and invalid data", async () => {
  const f = fixture();
  const path = "@/app/api/products/review/route";
  const save = f.load(path).POST;
  for (const input of [{rating:0},{rating:6},{rating:1.5},{content:" "},{slug:""},{isPrivate:1}])
    assert.equal((await save(boardRequest(input))).status,400);
  assert.equal((await save(boardRequest({},"https://example.invalid"))).status,403);
  for (const status of ["guest","inactive"])
    assert.equal((await fixture(status).load(path).POST(boardRequest())).status,401);
  assert.deepEqual(f.writes,{});
  f.rows.boardCode="duplicate";
  assert.equal((await save(boardRequest())).status,409);
  f.rows.boardCode="ineligible";
  assert.equal((await save(boardRequest())).status,403);
});
for (const status of ["guest","active"]) test("board list limits: " + status, async () => {
  const f=fixture(status);
  Object.assign(f.rows.products[0],{is_visible:true,product_status:"active"});
  for(const row of [...f.rows.inquiries,...f.rows.reviews])
    Object.assign(row,{order_id:"9007199254740993",products:f.rows.products[0],"products.is_visible":true,"products.product_status":"active"});
  const get = query => f.load("@/app/api/products/board/route").GET({nextUrl:new URL("https://example.invalid/?"+query)});
  assert.equal((await get("kind=inquiry&admin=1")).status,403);
  assert.equal((await get("kind=review&page=-1")).status,400);
  const list = async query => (await (await get(query)).json()).items.map(x=>x.content);
  assert.deepEqual(await list("kind=inquiry"),status==="guest"?[]:["text7"]);
  for (const kind of ["review","inquiry"]) {
    const body=await (await get("kind="+kind)).text();
    assert.doesNotMatch(body, /"id"|user_id|order_id|9007199254740993/);
  }
  assert.deepEqual(await list("kind=review"),status==="guest"?["text10"]:["text7","text10"]);
  f.rows.reviews=Array.from({length:22},(_,i)=>({...f.rows.reviews[2],content:String(i)}));
  assert.equal((await list("kind=review")).length,20);
  assert.deepEqual(await list("kind=review&page=1"),["20","21"]);
});
test("my order detail failures never report empty history", async () => {
  for (const table of ["order_items","payments","refunds"]) {
    const f=fixture();
    f.rows.orders.push({id:"9",user_id:7,order_number:"mine"});
    f.rows.failTable=table;
    assert.equal((await f.load("@/app/api/mypage/orders/route").GET()).status,503);
  }
});

test("sale availability requires the production host, payment configuration and matching bigint keys", async () => {
  const env = {};
  let host = "www.iamtonywang.com", calls = 0;
  const row = {slug:"item",product_id:"9007199254740993",price_id:"12"};
  let result = {data:[row]};
  const mocks = {
    "server-only": {}, "next/headers": {headers:async()=>({get:()=>host})},
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc:async name=>{
      assert.equal(name,"direct_catalog_v1");calls++;return result;
    }})},
    "@/lib/purchaseProduct":fixture().load("@/lib/purchaseProduct"),
  };
  const js=ts.transpileModule(readFileSync("src/lib/saleAvailability.ts","utf8"),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText;
  const api={};
  vm.runInNewContext(js,{exports:api,require:id=>mocks[id],process:{env}});
  const list=api.saleAvailability;
  assert.equal((await list()).size,0);
  Object.assign(env,{VERCEL_ENV:"production",TOSS_CLIENT_KEY:"live_ck_fixture",TOSS_SECRET_KEY:"live_sk_fixture",
    TOSS_MID:"fixture",TOSS_LIVE_ENABLED:"true"});
  host="preview.invalid";
  assert.equal((await list()).size,0);
  assert.equal(calls,0);
  host="www.iamtonywang.com";
  assert.equal((await list()).size,0);
  Object.assign(env,{TOSS_REFUNDS_ENABLED:"true",TOSS_VERIFIED_MID:"other"});
  assert.equal((await list()).size,0);
  env.TOSS_VERIFIED_MID="fixture";
  const sale=(await list()).get("item");
  const offer={slug:"item",productId:row.product_id,priceId:"12"};
  assert.ok(api.matchesSale(sale,offer));
  for(const delta of [{slug:"other"},{productId:"9007199254740992"},{priceId:"13"}])
    assert.equal(api.matchesSale(sale,{...offer,...delta}),false);
  for (const response of [{data:[]},{error:true,data:[row]},{data:[row,row]},{data:[{...row,product_id:42}]},null]){
    result=response;
    assert.equal((await list()).size,0);
  }
});
test("all eight product views share the sale gate and keep board navigation centralized",()=>{
  for(const suffix of ["00","11","22","44","55","77","88","99"]){
    const view=readFileSync("src/app/products/[slug]/views/nigajun-"+suffix+"/Nigajun"+suffix+"View.tsx","utf8");
    assert.match(view,/product\?\.canBuy/);
    assert.doesNotMatch(view,/useLazyProductBoard|BoardSection/);
  }
  assert.doesNotMatch(readFileSync("src/app/products/page.tsx","utf8"),/item.slug !== "nigajun-44"/);
  assert.match(readFileSync("src/app/purchase/[slug]/page.tsx","utf8"),/!matchesSale/);
});

// No network, browser credentials or developer environment are used here.
function isolationFixture(overrides = {}) {
  const env = { NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "preview",
    NEXT_PUBLIC_SUPABASE_URL: "https://wlkaohzjcvsvpxpgnbhi.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture-live-anon", ...overrides };
  const calls = [];
  const create = (url,key) => { calls.push([url,key]); return {}; };
  const mocks = {
    "@/lib/analytics": {}, "@/lib/analyticsServer": {},
    "server-only": {}, "@/lib/idleSession": {}, "@supabase/ssr": {createServerClient:create},
    "@supabase/supabase-js": {createClient:create}, "next/headers":{cookies:async()=>({})},
    "next/server": {NextResponse:class extends Response { static next() { return new Response(); } }}, "@/lib/metrics/kstDate":{},
  };
  const compile = path => {
    const js=ts.transpileModule(readFileSync("src/"+path+".ts","utf8"),{
      compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
    }).outputText;
    const exports={};
    vm.runInNewContext(js,{exports,process:{env},require:id=>{assert.ok(id in mocks,id);return mocks[id]},
      fetch:()=>{calls.push("network");throw Error("unexpected request")}});
    return exports;
  };
  const target=compile("lib/supabase/target");
  mocks["./target"]=mocks["@/lib/supabase/target"]=target;
  const clients=["admin","public","server","server-readonly"].map(id=>Object.values(compile("lib/supabase/"+id))[0]);
  return {calls,env,target,clients,proxy:compile("proxy").proxy};
}

test("unverified preview stops before session creation, API and visit logging",async()=>{
  const {calls,proxy,clients} = isolationFixture();
  for(const initialize of clients) await assert.rejects(async()=>initialize(), /not isolated/);
  for(const pathname of ["/", "/api/auth/signup","/api/auth/login","/api/admin/products/price","/api/orders"]){
    const res=await proxy({nextUrl:{pathname}});
    assert.equal(res.status,503);
    assert.equal(res.headers.get("cache-control"),"no-store");
  }
  assert.deepEqual(calls,[]);
});

test("public-only preview requires its own endpoint and never initializes admin or accepts writes",async()=>{
  const ref="abcdefghijklmnopqrst", key="sb_publishable_fixture";
  const cfg={NEXT_PUBLIC_SUPABASE_URL:"https://"+ref+".supabase.co",PREVIEW_SUPABASE_PROJECT_REF:ref,
    NEXT_PUBLIC_SUPABASE_ANON_KEY:key,PREVIEW_SUPABASE_ANON_KEY:key,PREVIEW_CATALOG_ONLY:"true"};
  const {clients,calls,proxy,target}=isolationFixture(cfg);
  assert.equal(target.databaseTarget().catalogOnly,true);
  assert.throws(()=>clients[0]());
  const preview=await proxy({method:"GET",nextUrl:{pathname:"/board"}});
  assert.equal(preview.status,200);
  assert.equal(preview.headers.get("X-Robots-Tag"),"noindex, nofollow");
  for(const [method,pathname] of [["POST","/board"],["GET","/api/products/board"],["POST","/api/products/board"],["POST","/products"],["GET","/api/orders"],["GET","/login"],["GET","/admin"]])
    assert.equal((await proxy({method,nextUrl:{pathname}})).status,503);
  assert.deepEqual(calls,[]);
  for(const delta of [{PREVIEW_SUPABASE_SERVICE_ROLE_KEY:"wrong"},{NEXT_PUBLIC_SUPABASE_ANON_KEY:"wrong"},
    {NEXT_PUBLIC_SUPABASE_URL:"https://wlkaohzjcvsvpxpgnbhi.supabase.co"},{TOSS_LIVE_ENABLED:"true"}])
    assert.equal(isolationFixture({...cfg,...delta}).target.databaseTarget(),null);
});
test("separate preview uses only its assigned test credentials and exact endpoint",async()=>{
  const ref="abcdefghijklmnopqrst";
  const url="https://"+ref+".supabase.co";
  const cfg={NEXT_PUBLIC_SUPABASE_URL:url,PREVIEW_SUPABASE_PROJECT_REF:ref,
    PREVIEW_SUPABASE_ANON_KEY:"test-anon",PREVIEW_SUPABASE_SERVICE_ROLE_KEY:"test-admin"};
  const {clients,calls}=isolationFixture(cfg);
  for(const init of clients) await init();
  assert.deepEqual(calls,[[url,"test-admin"],[url,"test-anon"],[url,"test-anon"],[url,"test-anon"]]);
  for(const delta of [
    {PREVIEW_SUPABASE_PROJECT_REF:"wlkaohzjcvsvpxpgnbhi",NEXT_PUBLIC_SUPABASE_URL:"https://wlkaohzjcvsvpxpgnbhi.supabase.co"},
    {PREVIEW_SUPABASE_PROJECT_REF:""},{NEXT_PUBLIC_SUPABASE_URL:url+".invalid"},
    {PREVIEW_SUPABASE_ANON_KEY:" "},{PREVIEW_SUPABASE_SERVICE_ROLE_KEY:""},
    {VERCEL_ENV:undefined},{VERCEL_TARGET_ENV:"production"},{SUPABASE_SERVICE_ROLE_KEY:"unexpected"},
    {TOSS_LIVE_ENABLED:"true"},{TOSS_REFUNDS_ENABLED:"true"}]){
    assert.equal(isolationFixture({...cfg,...delta}).target.databaseTarget(),null);
  }
});

test("local dev, loopback and matching production remain distinct",()=>{
  const local={VERCEL:undefined,VERCEL_ENV:undefined};
  const config=overrides=>isolationFixture(overrides).target.databaseTarget();
  assert.equal(config(local),null);
  assert.ok(config({...local,NODE_ENV:"development"}));
  assert.ok(config({...local,NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:1"}));
  assert.ok(config({VERCEL_ENV:"production",VERCEL_TARGET_ENV:"production"}));
  assert.equal(config({VERCEL_ENV:"production",VERCEL_TARGET_ENV:"preview"}),null);
  assert.equal(config({VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid"}),null);
  const price=readFileSync("src/app/api/admin/products/price/route.ts","utf8");
  assert.match(price,/getSupabaseAdminClient\(\)/);
  assert.doesNotMatch(price,/createClient\(|process.env/);
});

test("inconsistent target metadata blocks configured preview before clients and visits",async()=>{
  const ref="abcdefghijklmnopqrst";
  for(const target of ["production","development","staging",""]){
    const f=isolationFixture({VERCEL_TARGET_ENV:target,NEXT_PUBLIC_SUPABASE_URL:"https://"+ref+".supabase.co",
      PREVIEW_SUPABASE_PROJECT_REF:ref,PREVIEW_SUPABASE_ANON_KEY:"test-anon",PREVIEW_SUPABASE_SERVICE_ROLE_KEY:"test-admin"});
    assert.equal(f.target.databaseTarget(),null,target);
    for(const init of f.clients) await assert.rejects(async()=>init(),/not isolated/);
    assert.equal((await f.proxy({nextUrl:{pathname:"/"}})).status,503);
    assert.deepEqual(f.calls,[]);
  }
});
