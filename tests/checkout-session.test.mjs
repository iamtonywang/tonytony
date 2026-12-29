import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import ts from "typescript";

const compile = fileName => ts.transpileModule(readFileSync(fileName,"utf8"), {
  fileName, compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX }
}).outputText;
const helper = compile("src/lib/checkoutSession.ts");
const component = compile("src/app/purchase/[slug]/_components/UnavailablePurchase.tsx");
const receipt = {ok:true,state:"committed",orderNumber:"ORD-1700000000000-ABCD12"};

async function check(result, action, status=200) {
  const slot="checkout.v1:nigajun-44";
  const data = new Map([[slot,"first"],["other","untouched"]]);
  const sessionStorage = {getItem:k=>data.get(k),removeItem:k=>{
    if(action==="disabled") throw Error("disabled");
    data.delete(k);
  }};
  const lib={}, exports={};
  let button, message;
  const jsx=(_,props)=>{ if(props.onClick) button=props.onClick; };
  const require=id=>({
    "@/lib/checkoutSession":lib,"@/lib/language":{useLanguage:()=>"en"},
    "react/jsx-runtime":{jsx,jsxs:jsx},react:{useState:()=>["",x=>message=x]},
  })[id]??{default:{}};
  vm.runInNewContext(helper,{exports:lib,sessionStorage});
  const fetch=async()=>{
    if(action==="replace")data.set(slot,"next");
    if(action==="timeout")throw Error("timeout");
    return Response.json(result,{status});
  };
  vm.runInNewContext(component,{exports,require,sessionStorage,fetch,AbortSignal});
  exports.default({slug:"nigajun-44"});
  await button();
  assert.equal(data.get("other"),"untouched");
  return [data.get(slot),message];
}
test("closed checkout clears only the matching confirmed request",async()=>{
  assert.equal((await check(receipt))[0],undefined);
  assert.equal((await check(receipt,"replace"))[0],"next");
  assert.match((await check(receipt,"disabled"))[1],/Order received/);
});
test("closed checkout keeps unresolved requests and rejects malformed receipts",async()=>{
  for(const r of [{...receipt,ok:false},{...receipt,state:"missing"},{...receipt,orderNumber:"bad"},null]){
    const [key,message]=await check(r);
    assert.equal(key,"first");assert.doesNotMatch(message,/Order received/);
  }
  assert.equal((await check(receipt,"timeout"))[0],"first");
  assert.equal((await check(receipt,null,401))[0],"first");
});
