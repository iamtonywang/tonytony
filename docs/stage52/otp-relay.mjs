// Standalone Node 24 process. Do not install on the storefront.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:https";
import { DatabaseSync } from "node:sqlite";

export function initialize(db) {
  db.exec("CREATE TABLE claims(id TEXT PRIMARY KEY, at INTEGER NOT NULL, test INTEGER NOT NULL) STRICT; CREATE INDEX recent ON claims(at)");
}

export function createRelay(db, env, post) {
  const { OTP_RELAY_TOKEN: token, SOLAPI_API_KEY: key, SOLAPI_API_SECRET: secret,
    SOLAPI_SENDER: sender } = env;
  const pilot=env.OTP_MODE==="pilot";
  const allowed=env.OTP_PILOT_PHONE;
  if(pilot ? !allowed || !/^010\d{8}$/.test(allowed) :
      env.OTP_MODE!=="production" || allowed!==undefined) throw Error("Invalid OTP delivery scope");
  const from = sender?.replace(/^\+82(?=[1-9])/, "0");
  if (!token || !/^[a-f0-9]{64}$/.test(token) || !key || !/^[A-Za-z0-9_-]{1,128}$/.test(key) ||
      !secret || !/^[!-~]{1,256}$/.test(secret) || !from || !/^(?:0\d{8,10}|1[568]\d{6})$/.test(from)) throw new Error("Invalid OTP configuration");
  db.exec("PRAGMA synchronous=FULL");
  // Commit the one-time claim BEFORE contacting SOLAPI. Keep ambiguous attempts consumed.
  const claim = db.prepare("INSERT INTO claims(id,at,test) SELECT ?,?,0 WHERE (SELECT count(*) FROM claims WHERE at>?)<10 ON CONFLICT(id) DO NOTHING");
  function authorization() {
    const date = new Date().toISOString();
    const salt = randomBytes(16).toString("hex");
    const signature = createHmac("sha256",secret).update(date+salt).digest("hex");
    return `HMAC-SHA256 apiKey=${key}, date=${date}, salt=${salt}, signature=${signature}`;
  }
  let busy=false;
  return async (body, mac) => {
    if (typeof mac !== "string" || !/^[0-9a-f]{64}$/.test(mac) ||
        !timingSafeEqual(Buffer.from(mac, "hex"), createHmac("sha256", token).update(body).digest())) return 403;
    let input;
    try { input = JSON.parse(body); } catch { return 400; }
    const {id,at,to,code}=input??{};
    if(typeof id!=="string" || !/^[a-f0-9-]{36}$/.test(id) ||
       typeof to!=="string" || !/^010\d{8}$/.test(to) ||
       typeof code!=="string" || !/^\d{6}$/.test(code) ||
       !Number.isSafeInteger(at) || Object.keys(input).length!==4) return 400;
    if(pilot && to!==allowed) return 403;
    const now=Date.now();
    if(Math.abs(now-at)>60000) return 403;
    if(busy) return 429;
    db.prepare("DELETE FROM claims WHERE at<=?").run(now-86400000);
    if(!claim.run(id,now,now-86400000).changes) return 409;
    const text="[TONYWANG] 인증번호 "+code+" (3분 이내 입력, 타인에게 공유 금지)";
    busy=true;
    try {
      const check=await post("https://api.solapi.com/cash/v1/balance",{
        method:"GET",redirect:"error",signal:AbortSignal.timeout(2000),
        headers:{Authorization:authorization()},
      });
      if(!check.ok) return 503;
      const {balance,point,autoRecharge}=await check.json();
      // Hold back KRW 120 for the existing order flow, with a KRW 30 per-SMS cushion.
      if(!Number.isSafeInteger(balance) || !Number.isSafeInteger(point) || balance<0 ||
         point<0 || autoRecharge!==0 || balance+point<150) return 503;
      const res = await post("https://api.solapi.com/messages/v4/send-many/detail", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
        headers: {
          "Content-Type": "application/json",
          Authorization: authorization(),
        },
        body: JSON.stringify({ messages: [{ from, to, type: "SMS", text }], allowDuplicates: false }),
      });
      if (!res.ok) return 502;
      const { failedMessageList, groupInfo: group } = await res.json();
      const count = group?.count;
      return Array.isArray(failedMessageList) && !failedMessageList.length &&
        typeof group?.groupId === "string" && group.groupId.trim() &&
        count?.total === 1 && count.registeredSuccess === 1 && count.registeredFailed === 0 &&
        count.sentFailed === 0 && (group.status === "SENDING" ||
          (group.status === "COMPLETE" && count.sentSuccess === 1)) ? 200 : 502;
    } catch { return 502; } finally { busy=false; }
  };
}

if (import.meta.main) {
  process.umask(0o077);
  const path = process.env.OTP_RELAY_DB;
  if (!path?.startsWith("/")) throw new Error("Set an absolute persistent database path");
  if (process.argv[2] === "--init") {
    const db = new DatabaseSync(path);
    initialize(db);
    db.close();
  } else {
    if (!statSync(path).isFile()) throw new Error("Claims database required");
    const relay = createRelay(new DatabaseSync(path), process.env, fetch);
    const server = createServer({
      cert: readFileSync(process.env.OTP_RELAY_CERT), key: readFileSync(process.env.OTP_RELAY_KEY),
      minVersion: "TLSv1.2", requestTimeout: 10000, headersTimeout: 5000, maxHeaderSize: 4096,
    }, async (req, res) => {
      const reply = code => {
        res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store", Connection: "close" });
        res.end(JSON.stringify({ accepted: code === 200 }));
      };
      if (req.method !== "POST" || req.url !== "/v1/otp") return reply(404);
      const size = Number(req.headers["content-length"]);
      if (req.headers["content-type"] !== "application/json" ||
          !Number.isInteger(size) || size < 1 || size > 160) return reply(400);
      try {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        reply(await relay(Buffer.concat(chunks), req.headers["x-sms-signature"]));
      } catch { reply(503); }
    });
    server.listen(8443);
  }
}
