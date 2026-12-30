// Standalone Node 24 process. Do not install on the storefront.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { createServer } from "node:https";
import { DatabaseSync } from "node:sqlite";

export function initialize(db) {
  db.exec("CREATE TABLE claims(id TEXT PRIMARY KEY, at INTEGER NOT NULL, test INTEGER NOT NULL) STRICT; CREATE INDEX recent ON claims(at)");
}

export function createRelay(db, env, post) {
  const { SMS_RELAY_TOKEN: token, SOLAPI_API_KEY: key, SOLAPI_API_SECRET: secret,
    SOLAPI_SENDER: sender, ALERT_PHONE: phone } = env;
  const from = sender?.replace(/^\+82(?=[1-9])/, "0");
  if (!token || !/^[a-f0-9]{64}$/.test(token) || !key || !/^[A-Za-z0-9_-]{1,128}$/.test(key) ||
      !secret || !/^[!-~]{1,256}$/.test(secret) || !from || !/^(?:0\d{8,10}|1[568]\d{6})$/.test(from) ||
      !phone || !/^\+8210\d{8}$/.test(phone)) throw new Error("Missing or invalid relay settings");
  const to = phone.replace(/^\+82/, "0");
  db.exec("PRAGMA synchronous=FULL");
  // Commit the one-time claim BEFORE contacting SOLAPI. Keep ambiguous attempts consumed.
  const claim = db.prepare(`INSERT INTO claims(id,at,test)
    SELECT ?,?,? WHERE (SELECT count(*) FROM claims WHERE at>?)<60
      AND (?=0 OR NOT EXISTS(SELECT 1 FROM claims WHERE at>? AND test=1))
    ON CONFLICT(id) DO NOTHING`);
  return async (body, mac) => {
    if (typeof mac !== "string" || !/^[0-9a-f]{64}$/.test(mac) ||
        !timingSafeEqual(Buffer.from(mac, "hex"), createHmac("sha256", token).update(body).digest())) return 403;
    let input;
    try { input = JSON.parse(body); } catch { return 400; }
    const { jobId, at, test } = input ?? {};
    if (typeof jobId !== "string" || !/^[1-9]\d{0,18}$/.test(jobId) || typeof test !== "boolean" ||
        !Number.isSafeInteger(at) || Object.keys(input).length !== 3) return 400;
    const now = Date.now();
    if (Math.abs(now - at) > 60_000) return 403;
    if (!claim.run(jobId, now, +test, now - 3_600_000, +test, now - 300_000).changes) return 409;
    const text = test ? "[토니왕] 문자 알림 테스트입니다. 실제 주문이 아닙니다."
      : "[토니왕] 새 구매 요청이 있습니다. 관리자에서 확인하세요.";
    try {
      const date = new Date().toISOString();
      const salt = randomBytes(16).toString("hex");
      const signature = createHmac("sha256", secret).update(date + salt).digest("hex");
      const res = await post("https://api.solapi.com/messages/v4/send-many/detail", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(5000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `HMAC-SHA256 apiKey=${key}, date=${date}, salt=${salt}, signature=${signature}`,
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
    } catch { return 502; }
  };
}

if (import.meta.main) {
  process.umask(0o077);
  const path = process.env.SMS_RELAY_DB;
  if (!path?.startsWith("/")) throw new Error("Set an absolute persistent database path");
  if (process.argv[2] === "--init") {
    const db = new DatabaseSync(path);
    initialize(db);
    db.close();
  } else {
    if (!statSync(path).isFile()) throw new Error("Claims database required");
    const relay = createRelay(new DatabaseSync(path), process.env, fetch);
    const server = createServer({
      cert: readFileSync(process.env.SMS_RELAY_CERT), key: readFileSync(process.env.SMS_RELAY_KEY),
      minVersion: "TLSv1.2", requestTimeout: 10000, headersTimeout: 5000, maxHeaderSize: 4096,
    }, async (req, res) => {
      const reply = code => {
        res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store", Connection: "close" });
        res.end(JSON.stringify({ accepted: code === 200 }));
      };
      if (req.method !== "POST" || req.url !== "/v1/sms") return reply(404);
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
