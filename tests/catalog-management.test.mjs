import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function load(file, mocks={}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS
  }}).outputText,{exports,require:id=>mocks[id],Response,URL,process:{env:{TOSS_REFUNDS_ENABLED:"true"}}});
  return exports;
}
const fields = load("src/lib/catalogFields.ts");
test("fees and regions distinguish unconfirmed values, explicit zeros and duplicated postal codes",()=>{
  const f = new FormData();
  assert.equal(fields.readTerms(f).regions,undefined);
  assert.equal(fields.readTerms(f).shipping,undefined);
  f.set("shipping","0"); f.set("noRegions","on");
  assert.equal(fields.readTerms(f).shipping,0);
  assert.equal(Object.keys(fields.readTerms(f).regions).length,0);
  f.set("regions","01234 100");
  assert.throws(()=>fields.readTerms(f));
  f.delete("noRegions");
  assert.equal(fields.readTerms(f).regions["01234"],100);
  for (const value of ["01234 1\n01234 2","12 2","12345 -1","33333 1.1"]) {
    f.set("regions",value);
    assert.throws(()=>fields.readTerms(f));
  }
  for (const value of ["//site/a.jpg","/../a.jpg","https://site/a.png","/a.svg"]) assert.equal(fields.imagePattern.test(value),false);
});
test("catalog server binds identity and payment status, refuses cross origin and unavailable activation",async()=>{
  const calls=[];
  let allowed=true;
  const {POST}=load("src/app/api/admin/catalog/route.ts",{
    "@/lib/catalogFields":fields,
    "@/lib/memberSession":{getMemberSession:async()=>({authenticated:true,userId:"29"})},
    "@/app/admin/_server/getAdminSession":{getAdminSession:async()=>({isAdmin:allowed})},
    "@/lib/checkoutAccess":{liveCardsEnabled:()=>false},
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>({rpc:async(name,args)=>{
      calls.push(args);return {data:{state:"saved"}};
    }})}
  });
  const request=(op, origin="https://shop.example")=>POST(new Request("https://shop.example/api/admin/catalog",{
    method:"POST",headers:{origin},body:JSON.stringify({op,sku:"nigajun-44",actor:"1",pg_ready:true})
  }));
  assert.equal((await request("save","https://other.example")).status,403);
  assert.equal((await request("start")).status,409);
  assert.equal((await request("create")).status,400);
  const content = new Request("https://shop.example/api/admin/catalog",{
    method:"POST", headers:{origin:"https://shop.example"},
    body:JSON.stringify({op:"save",sku:"nigajun-44",arg:{maker:"unverified"}})
  });
  assert.equal((await POST(content)).status,400);
  allowed=false;assert.equal((await request("in")).status,403);
  assert.equal(calls.length,0);
  allowed=true;assert.equal((await request("save")).status,200);
  assert.equal(calls[0].actor,"29");assert.equal(calls[0].pg_ready,false);
  assert.equal(calls[0].arg.package,"50mL");
  assert.equal(calls[0].arg.maker,undefined);
});
