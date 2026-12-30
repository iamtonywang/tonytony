import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

function load(file, extra={}) {
  const mocks = { "react/jsx-runtime":jsx, "next/link":"a", "../policy.module.css":{}, "./Footer.module.css":{}, ...extra };
  const code = ts.transpileModule(readFileSync("src/"+file,"utf8"),{compilerOptions:{
    module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX, esModuleInterop:true
  }}).outputText;
  const exports = {};
  vm.runInNewContext(code,{exports,require:name=>mocks[name]});
  return exports;
}
const path = "components/sections/Footer/";
const merchant = load(path+"merchant.ts");
async function render(file, lang="ko") {
  const page = load(file, {"@/lib/languageServer":{getLanguage:async()=>lang}, ["@/"+path+"merchant"]:merchant, "./merchant":merchant});
  return renderToStaticMarkup(await page.default());
}
test("public notices link to a real withdrawal section and private inbox",async()=>{
  const footer=await render(path+"Footer.tsx");
  const terms=await render("app/terms/page.tsx");
  assert.match(footer,/href="\/terms#returns"/);
  assert.match(footer,/href="\/privacy"/);
  assert.match(terms,/id="returns"/);
  assert.match(terms,/href="\/board\?tab=inquiry"/);
  assert.match(terms,/3영업일/);
  assert.match(terms,/7일/);
  assert.ok(footer.includes(merchant.merchant.businessNumber));
  assert.ok(footer.includes(merchant.merchant.salesRegistration));
  assert.ok(terms.includes(merchant.merchant.support));
});
test("registered business address is distinct from return instructions",async()=>{
  const footer=await render(path+"Footer.tsx");
  assert.ok(footer.includes("(주)토니왕") && footer.includes("윤세은"));
  assert.ok(footer.includes("사업장 소재지 서울시 성동구 성수1가 광나루로 196, 12층"));
  const english=await render(path+"Footer.tsx","en");
  assert.ok(english.includes("12F, 196 Gwangnaru-ro, Seongsu 1-ga, Seongdong-gu, Seoul"));
  assert.doesNotMatch(footer+english,/삼성현로 738|Room 302/);
  assert.ok(!footer.includes("반품지 "+merchant.merchant.businessAddress));
});
test("privacy notice matches visitor cookie duration and existing contact",async()=>{
  const policy=await render("app/privacy/page.tsx");
  const proxy=readFileSync("src/proxy.ts","utf8");
  assert.match(proxy,/maxAge: 60 \* 60 \* 24 \* 400/);
  assert.match(policy,/400일/);
  assert.ok(policy.includes(merchant.merchant.privacyEmail));
  assert.match(policy,/Supabase/);
  assert.match(policy,/Vercel/);
});
test("order terms match the two-step purchase and recovery flow",async()=>{
  const terms=await render("app/terms/page.tsx");
  assert.match(terms,/판매 준비 중/);
  assert.match(terms,/href="\/mypage\?tab=orders"/);
  assert.match(terms,/결제 확인 중에는 다시 결제하지 마세요/);
  assert.match(terms,/사업장 주소나 연구소로 임의 발송하지/);
  assert.match(terms,/이전 주문/);
  const checkout=readFileSync("src/app/purchase/[slug]/_components/PurchasePageClient.tsx","utf8");
  assert.match(checkout,/주문 접수/);
  assert.match(checkout,/최종 금액 확인/);
});
test("privacy separates the browser lifetime from server records and documents checkout processing",async()=>{
  const policy=await render("app/privacy/page.tsx");
  assert.match(policy,/tonytony_visitor_token/);
  assert.match(policy,/세션 저장소/);
  assert.match(policy,/내부 인증용 식별자/);
  assert.match(policy,/다음 우편번호/);
  assert.match(policy,/토스페이먼츠/);
  assert.match(policy,/서버 보관기간은 확인 중/);
  assert.ok(!policy.includes("example.com"));
  for(const link of policy.matchAll(/href="#([^"]+)"/g)) assert.ok(policy.includes('id="'+link[1]+'"'));
});

test("English notices preserve every legal link, deadline and contact",async()=>{
  for (const file of [path+"Footer.tsx","app/privacy/page.tsx","app/terms/page.tsx"]) {
    const english=await render(file,"en");
    const korean=await render(file,"ko");
    assert.match(english,/lang="en"/);
    assert.match(korean,/lang="ko"/);
    const links=html=>Array.from(html.matchAll(/href="([^"]+)"/g),m=>m[1]).sort();
    assert.deepEqual(links(english),links(korean));
    assert.deepEqual([...new Set(links(english).filter(link=>link.startsWith("mailto:")))],["mailto:heytonywang@gmail.com"]);
    for(const link of english.matchAll(/href="#([^"]+)"/g)) assert.ok(english.includes('id="'+link[1]+'"'));
  }
  const terms=await render("app/terms/page.tsx","en");
  for(const deadline of ["3 business days","7 days","3 months","30 days"]) assert.ok(terms.includes(deadline));
  const privacy=await render("app/privacy/page.tsx","en");
  for(const term of ["400 days","5 years","3 years","6 months","store_language"]) assert.ok(privacy.includes(term));
});

test("both storefront languages disclose exchange and closure limits",async()=>{
  for (const lang of ["ko","en"]) {
    const terms=await render("app/terms/page.tsx",lang);
    const privacy=await render("app/privacy/page.tsx",lang);
    for (const term of lang==="en" ? ["private exchange inquiry","Regional surcharges","does not automatically request a refund"] : ["비공개 교환 문의","지역 추가비","비용이 자동 청구되지는"]) assert.ok(terms.includes(term));
    for (const term of lang==="en" ? ["internal account reference","does not automatically delete","retry"] : ["내부 계정 식별값","자동 삭제되지는","재처리"]) assert.ok(privacy.includes(term));
  }
});
