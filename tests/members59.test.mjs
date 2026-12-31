import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";

const read = name => readFileSync(name,"utf8").replaceAll("\r","");
const site = "https://example.test";
function route(name,admin,consume) {
  const imports = {
    "next/server":{NextResponse:Response},
    "@/lib/supabase/admin":{getSupabaseAdminClient:()=>admin},
    "@/lib/supabase/server":{getSupabaseServerClient:async()=>({})},
    "@/lib/phoneProof":{consume},
    "@/lib/customerRecovery":{recoverySubject:async()=>({binding:"test",identity:{auth:"user",stamp:"before",login:"member"}})},
  };
  const api={};
  const js=ts.transpileModule(read("src/app/api/auth/"+name+"/route.ts"),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
  }).outputText;
  new Function("exports","require",js)(api,id=>imports[id]??{});
  return async (body={})=>api.POST(new Request(site+"/api/auth/"+name,{
    method:"POST",headers:{origin:site,"content-type":"application/json"},
    body:JSON.stringify({purpose:"reset",loginId:"member",login_id:"member",phone:"01000000000",
      password:"test password",otp:"001234",...body})
  }));
}

test("signup consumes proof before duplicate checks and distinguishes rejected codes",async()=>{
  const calls=[];
  const post=route("signup",{rpc:async name=>{
    calls.push(name);
    return {data:{login_id_exists:true,phone_exists:false}};
  }},async(_purpose,_login,_phone,code)=>{calls.push("consume");return code==="001234";});
  assert.equal((await (await post({otp:"000000"})).json()).otpRejected,true);
  const duplicate=await post();
  assert.equal(duplicate.status,409);
  assert.equal((await duplicate.json()).otpRejected,undefined);
  assert.deepEqual(calls,["consume","consume","check_signup_duplicates"]);
});

test("signup link lookup failure does not claim that registration failed",async()=>{
  const query={select:()=>query,eq:()=>query,single:async()=>({error:true})};
  const post=route("signup",{
    rpc:async name=>({data:name==="check_signup_duplicates"?{login_id_exists:false,phone_exists:false}:"ticket"}),
    auth:{admin:{createUser:async()=>({data:{user:{id:"user"}}})}},from:()=>query
  },async()=>true);
  assert.equal((await (await post()).json()).signupUnconfirmed,true);
});

for(const mode of ["denied","timeout","stale","read-failed","ok"]){
  test("password outcome: "+mode,async()=>{
    let writes=0;
    const post=route("recover",{
      rpc:async(_name,args)=>args.p_stamp
        ?{data:{auth:"user",ticket:"ticket"}}
        :{error:mode==="read-failed",data:{auth:"user",stamp:mode==="stale"?"before":"after"}},
      auth:{admin:{updateUserById:async()=>{
        writes++;
        if(mode==="timeout")throw Error("no response");
        return {data:{user:{id:"user"}}};
      }}}
    },async()=>mode!=="denied");
    const res=await post();
    assert.equal(writes,mode==="denied"?0:1);
    assert.equal(res.status,mode==="denied"?400:mode==="ok"?200:503);
    assert.equal((await res.json()).changeUnconfirmed,res.status===503?true:undefined);
    assert.match(res.headers.get("cache-control"),/no-store/);
  });
}

test("member summary matches historical function exactly and uses the console filter",()=>{
  const source=read("docs/database-history/applied/20261229102406_scoped_admin_records.sql");
  const patch=read("docs/stage59/members.sql");
  const old=patch.split("$before$")[1];
  assert.equal(source.split(old).length,2);
  const revised=old.replace("from public.users;",patch.split("$after$")[1]);
  assert.match(revised,/from public.users where user_status<>'withdrawn';$/);
  assert.match(read("docs/stage52/members.sql"),/where x.user_status<>'withdrawn'/);
});
