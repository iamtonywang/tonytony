// systemd ExecStartPre verifies the release. Node --import supplies only the relay's inputs.
import { createPrivateKey, X509Certificate } from "node:crypto";
import { closeSync, lstatSync, openSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createSecureContext } from "node:tls";
import { fileURLToPath } from "node:url";

function requireOk(condition) {
  if (!condition) throw new Error("Invalid relay prerequisites");
}

function privatePath(path, directory=false) {
  const st=lstatSync(path);
  requireOk(directory ? st.isDirectory() : st.isFile() && st.nlink===1);
  if (process.platform==="linux") requireOk(st.uid===process.getuid() && (st.mode & 0o077)===0);
}

export async function init(state) {
  privatePath(state,true);
  const path=join(state,"claims.sqlite");
  // Exclusive creation makes re-initialisation impossible even during concurrent starts.
  closeSync(openSync(path,"wx",0o600));
  const {initialize}=await import("./relay.mjs");
  const db=new DatabaseSync(path);
  try { initialize(db); } finally { db.close(); }
}

export async function check(state, credentials, validate=true) {
  const dbPath=join(state,"claims.sqlite");
  const cert=join(credentials,"chain.pem"), key=join(credentials,"key.pem");
  const config=join(credentials,"config.json");
  privatePath(state,true);
  for(const file of [dbPath,cert,key,config]) privatePath(file);
  const data=JSON.parse(readFileSync(config,"utf8"));
  const names=["SMS_RELAY_TOKEN","SOLAPI_API_KEY","SOLAPI_API_SECRET","SOLAPI_SENDER","ALERT_PHONE"];
  requireOk(Object.keys(data).length===names.length+1 && names.every(k=>typeof data[k]==="string" && !data[k].includes("\0")));
  const host=data.RELAY_HOST;
  requireOk(typeof host==="string" && ("https://"+host+"/v1/sms").length<=280 &&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host));
  const pem=readFileSync(cert), privatePem=readFileSync(key);
  const leaf=new X509Certificate(pem);
  requireOk(leaf.checkHost(host,{subject:"never"}) && leaf.checkPrivateKey(createPrivateKey(privatePem)));
  requireOk(Date.parse(leaf.validFrom)<=Date.now() && Date.parse(leaf.validTo)>Date.now());
  createSecureContext({cert:pem,key:privatePem,minVersion:"TLSv1.2"});
  const env=Object.fromEntries(names.map(k=>[k,data[k]]));
  if(validate){
    // Do not import the main module when running as a preload.
    const {createRelay}=await import("./relay.mjs");
    const db=new DatabaseSync(dbPath,{readOnly:true});
    try {
      requireOk(db.prepare("PRAGMA quick_check").get().quick_check==="ok");
      const columns=db.prepare("PRAGMA table_info(claims)").all();
      requireOk(columns.length===3 && columns[0].name==="id" && columns[0].pk===1 &&
        columns[1].name==="at" && columns[2].name==="test");
      createRelay(db,env,()=>{throw new Error("Offline check");});
    } finally {db.close();}
  }
  return {...env,SMS_RELAY_DB:dbPath,SMS_RELAY_CERT:cert,SMS_RELAY_KEY:key};
}

const preload=process.argv[1]===fileURLToPath(new URL("relay.mjs",import.meta.url));
if(import.meta.main || preload){
  try {
    process.umask(0o077);
    const [major,minor]=process.versions.node.split(".").map(Number);
    requireOk(process.platform==="linux" && process.getuid()!==0 && major===24 && minor>=12);
    const state="/var/lib/tony-sms";
    if(import.meta.main && process.argv[2]==="--init") await init(state);
    else {
      requireOk(preload ? process.argv.length===2 : process.argv[2]==="--check");
      requireOk(process.env.STATE_DIRECTORY===state && process.env.CREDENTIALS_DIRECTORY?.startsWith("/run/credentials/"));
      const env=await check(state,process.env.CREDENTIALS_DIRECTORY,!preload);
      if(preload) Object.assign(process.env,env);
    }
    if(import.meta.main) console.log("Relay prerequisites OK");
  } catch {
    console.error("Relay setup failed. Check Node version, file permissions, TLS, configuration and claims DB.");
    process.exitCode=1;
    if(preload)process.exit(1);
  }
}
