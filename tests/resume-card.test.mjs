import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = ts.transpileModule(readFileSync("src/app/purchase/[slug]/_components/CardPayment.tsx","utf8"), {
  fileName: "CardPayment.tsx",
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const orderId = "ORD-1700000000000-ABC123";
const ready = { ok:true, orderId, amount:1900, clientKey:"fixture", customerKey:"user" };
function fixture(result) {
  const exports={}, states=[], calls=[];
  let index=0, effect;
  const hooks = {
    useState(initial) {
      const slot=index++;
      if (!(slot in states)) states[slot]=initial;
      return [states[slot], value => { states[slot]=value; }];
    },
    useEffect(run) { effect=run; },
  };
  const jsx=(type,props)=>({type,props});
  const fetch=async (url,options)=>{
    calls.push([url,options.method,JSON.parse(options.body)]);
    return calls.length === 1 ? result : Response.json({ok:false},{status:409});
  };
  vm.runInNewContext(source,{exports,require:id=>id==="react"?hooks:id==="@/lib/language"?{useLanguage:()=>"ko"}:{jsx,jsxs:jsx},fetch,AbortSignal});
  const render=()=>{ index=0; return exports.default({orderId,resume:true}); };
  return {render,calls, async mount() {
    assert.equal(render().type,"p");
    effect();
    await new Promise(resolve=>setImmediate(resolve));
    return render();
  }};
}
test("claimed, mismatched or unconfirmed order never exposes a resume button",async()=>{
  for (const result of [Response.json({ok:false},{status:409}), Response.json({...ready,orderId:"other"}),
    Response.json({...ready,amount:0}), Response.json({},{status:503})]) {
    const f=fixture(result);
    assert.match((await f.mount()).props.children,/다시 결제하지/);
    assert.deepEqual(f.calls,[["/api/payments/prepare","POST",{orderId}]]);
  }
});
test("unclaimed owner order rechecks before opening SDK and hides payment if a claim raced",async()=>{
  const f=fixture(Response.json(ready));
  const button=(await f.mount()).props.children[0];
  assert.equal(button.type,"button");
  await button.props.onClick();
  assert.match(f.render().props.children,/다시 결제하지/);
  assert.deepEqual(f.calls,Array(2).fill(["/api/payments/prepare","POST",{orderId}]));
});
