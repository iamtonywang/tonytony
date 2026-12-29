import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import vm from "node:vm";
const source = readFileSync("src/app/admin/products/[slug]/SalesWorksheet.tsx","utf8");
const exports = {};
vm.runInNewContext(ts.transpileModule(source, {compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX
}}).outputText,{exports,require:()=>({})});
test("all eight product pages retain purchase guards and remove filler",()=>{
  for(const id of ["00","11","22","44","55","77","88","99"]){
    const code=readFileSync(`src/app/products/[slug]/views/nigajun-${id}/Nigajun${id}View.tsx`,"utf8");
    assert.doesNotMatch(code,/released soon|제품 핵심 설명|Closing Brand Message|필수 냉장|아침·저녁|추가 정보가/);
    assert.match(code,/product\?\.canBuy/);
    assert.match(code,id==="44"?/50ML/:/제품 문의/);
  }
});
test("worksheet rejects unknowns, allows explicit zeros and cannot enable offers",()=>{
  const form=new FormData();
  for(const key of ["package","maker","seller","classification","expiry","instructions","delivery","returns","source"]) form.set(key,"fixture");
  for(const key of ["available","shipping","returnFee"]) form.set(key,"0");
  form.set("price","1");
  const draft=()=>exports.salesDraft("nigajun-00",form);
  assert.equal(draft().enabled,false);
  assert.equal(draft().values.available,0);
  assert.equal(exports.salesDraft("nigajun-01",form),null);
  for(const [key,value] of [["source"," "],["price","0"],["available","2147483648"],["shipping",""],["shipping","-1"],["price","1e4"],["returnFee","0.5"]]){
    const old=form.get(key);
    form.set(key,value);
    assert.equal(draft(),null);
    form.set(key,old);
  }
  assert.doesNotMatch(source,/fetch\(|localStorage|sessionStorage|supabase/i);
});
