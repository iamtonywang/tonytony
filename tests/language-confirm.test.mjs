import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import vm from "node:vm";

test("payment confirmation is shared across effect replay and language changes", async () => {
  const source = ts.transpileModule(readFileSync("src/app/payments/success/SuccessClient.tsx","utf8"), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}
  }).outputText;
  let lang = "en", count = 0, state, run;
  const ref = {current:null};
  const react = {
    useRef:()=>ref,
    useState:initial=>[state ?? initial, value=>{ state=value; }],
    useEffect:(fn,deps)=>{assert.equal(deps.length,0);run=fn;}
  };
  const jsx = (type,props)=>props.children;
  const exports={};
  vm.runInNewContext(source, {
    exports, URLSearchParams, AbortSignal,
    window:{location:{search:"?orderId=test&amount=100&paymentKey=fixture"}},
    require:id=>id==="react"?react:id==="@/lib/language"?{useLanguage:()=>lang}:{default:{},jsx,jsxs:jsx},
    fetch:async url=>{
      assert.equal(url,"/api/payments/confirm");
      count++;
      return {ok:true,json:async()=>({ok:true,orderId:"test"})};
    }
  });
  exports.default();
  run()();
  run();
  await ref.current;
  assert.equal(exports.default()[1],"Your payment is complete.");
  lang="ko";
  assert.equal(exports.default()[1],"결제가 완료되었습니다.");
  assert.equal(count,1);
});
