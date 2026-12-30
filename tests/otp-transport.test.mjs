import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {createServer} from "node:https";
import {execFileSync} from "node:child_process";
import {X509Certificate} from "node:crypto";
import ts from "typescript";

const exports={};
const js=ts.transpileModule(readFileSync("src/lib/otpTransport.ts","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
new Function("exports","require",js)(exports,createRequire(import.meta.url));
const url="https://127.0.0.1:8443/v1/otp";

test("OTP rejects direct IP without certificate and non-TLS or redirected routes",async()=>{
  delete process.env.OTP_RELAY_CERT_DER;
  for(const value of [url,url.replace("https","http"),url+"?a=b",url+"/other"])
    await assert.rejects(exports.sendOtp(value,"{}","sample"),/Invalid relay/);
});

test("OTP TLS peer must match both certificate and IPv4 before receiving payload",async()=>{
  const win=process.platform==="win32";
  const openssl=win?"C:/Program Files/Git/usr/bin/openssl.exe":"openssl";
  const generate=ip=>execFileSync(openssl,["req","-x509","-newkey","ec","-pkeyopt","ec_paramgen_curve:prime256v1","-nodes","-days","1","-subj","/CN=otp-test","-addext","subjectAltName=IP:"+ip,"-addext","basicConstraints=critical,CA:FALSE","-keyout","-","-out","-"],{
    encoding:"utf8",stdio:["ignore","pipe","pipe"],env:win?{...process.env,OPENSSL_CONF:"C:/Program Files/Git/usr/ssl/openssl.cnf"}:process.env,
  });
  let calls=0;
  for(const ip of ["127.0.0.1","127.0.0.2"]) {
    const pem=generate(ip);
    const server=createServer({key:pem,cert:pem},(req,res)=>{
      calls++;
      req.resume();
      res.end('{"accepted":true}');
    });
    await new Promise((resolve,reject)=>server.once("error",reject).listen(8443,"127.0.0.1",resolve));
    try {
      process.env.OTP_RELAY_CERT_DER=new X509Certificate(generate(ip)).raw.toString("base64");
      await assert.rejects(exports.sendOtp(url,"{}","test"));
      process.env.OTP_RELAY_CERT_DER=new X509Certificate(pem).raw.toString("base64");
      if(ip==="127.0.0.1")assert.equal(await exports.sendOtp(url,"{}","test"),true);
      else await assert.rejects(exports.sendOtp(url,"{}","test"),{code:"ERR_TLS_CERT_ALTNAME_INVALID"});
    } finally {
      delete process.env.OTP_RELAY_CERT_DER;
      await new Promise(resolve=>server.close(resolve));
    }
  }
  assert.equal(calls,1);
});
