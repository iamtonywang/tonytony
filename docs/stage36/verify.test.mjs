import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

test("Offline relay release, isolated TLS and persistent claims preflight", async t => {
  const tmp=mkdtempSync(join(tmpdir(),"tony-sms-test-"));
  t.after(()=>{
    assert.equal(dirname(tmp),tmpdir());
    assert.match(basename(tmp),/^tony-sms-test-/);
    rmSync(tmp,{recursive:true,force:true});
  });
  const out=join(tmp,"release");
  const opts={cwd:tmp, windowsHide:true, timeout:20000};
  const pack=()=>spawnSync(process.execPath,[fileURLToPath(new URL("prepare.mjs",import.meta.url)),out],opts);
  assert.equal(pack().status,0);
  assert.notEqual(pack().status,0);
  assert.deepEqual(readdirSync(out).sort(),["SHA256SUMS","relay.mjs","runtime.mjs","tony-sms.service"]);
  const hash=name=>createHash("sha256").update(readFileSync(join(out,name))).digest("hex");
  assert.equal(readFileSync(join(out,"SHA256SUMS"),"utf8"),
    ["relay.mjs","runtime.mjs","tony-sms.service"].map(name=>hash(name)+"  "+name+"\n").join(""));
  const unit=readFileSync(join(out,"tony-sms.service"),"utf8");
  for(const line of ["User=tony-sms","NoNewPrivileges=yes","ProtectSystem=strict","SocketBindDeny=any",
    "ExecStartPre=/usr/bin/node /opt/tony-sms/runtime.mjs --check"]) assert.ok(unit.split("\n").includes(line));
  assert.doesNotMatch(unit,/--init|^Environment=/m);
  const tls=process.platform==="win32" ? spawnSync("pwsh",["-NoProfile","-NonInteractive","-Command",`
    $ErrorActionPreference="Stop"
    $rsa=[System.Security.Cryptography.RSA]::Create(2048)
    $req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new("CN=relay.example.org",$rsa,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $san=[System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $san.AddDnsName("relay.example.org")
    $req.CertificateExtensions.Add($san.Build())
    $cert=$req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-2),[DateTimeOffset]::UtcNow.AddHours(1))
    [IO.File]::WriteAllText((Join-Path $PWD "chain.pem"),$cert.ExportCertificatePem())
    [IO.File]::WriteAllText((Join-Path $PWD "key.pem"),$rsa.ExportPkcs8PrivateKeyPem())
  `],opts) : spawnSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-keyout","key.pem",
    "-out","chain.pem","-subj","/CN=relay.example.org","-addext","subjectAltName=DNS:relay.example.org","-days","1"],opts);
  assert.equal(tls.status,0,"Cannot create ephemeral certificate");
  for(const name of ["key.pem","chain.pem"])chmodSync(join(tmp,name),0o600);
  const {init,check}=await import(pathToFileURL(join(out,"runtime.mjs")));
  const config={RELAY_HOST:"relay.example.org",SMS_RELAY_TOKEN:randomBytes(32).toString("hex"),
    SOLAPI_API_KEY:"mock",SOLAPI_API_SECRET:"mock",SOLAPI_SENDER:"01000000000",ALERT_PHONE:"+821000000000"};
  const save=changes=>writeFileSync(join(tmp,"config.json"),JSON.stringify({...config,...changes}),{mode:0o600});
  save({});
  await assert.rejects(check(tmp,tmp),{code:"ENOENT"});
  await init(tmp);
  await assert.rejects(init(tmp),{code:"EEXIST"});
  const db=join(tmp,"claims.sqlite");
  const original=readFileSync(db);
  assert.equal((await check(tmp,tmp)).SMS_RELAY_DB,db);
  for(const invalid of [{RELAY_HOST:"wrong.example.org"},{SMS_RELAY_TOKEN:"bad"},{OTHER:"unexpected"}]){
    save(invalid);
    await assert.rejects(check(tmp,tmp));
  }
  assert.deepEqual(readFileSync(db),original);
  save({});
  writeFileSync(db,"not a database");
  await assert.rejects(check(tmp,tmp));
});
