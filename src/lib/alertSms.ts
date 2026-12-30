import "server-only";
import { createHmac, randomBytes } from "node:crypto";

const endpoint = "https://api.solapi.com/messages/v4/send-many/detail";

function smsConfig() {
  const {
    SOLAPI_API_KEY: key, SOLAPI_API_SECRET: secret, SOLAPI_SENDER: sender, ALERT_PHONE: phone,
  } = process.env;
  if (!key || !/^[A-Za-z0-9_-]{1,128}$/.test(key) || !secret || !/^[!-~]{1,256}$/.test(secret) ||
      !sender || !phone || !/^\+8210\d{8}$/.test(phone)) return null;
  const from = sender.replace(/^\+82(?=[1-9])/, "0");
  if (!/^(?:0\d{8,10}|1[568]\d{6})$/.test(from)) return null;
  return { key, secret, from, to: phone.replace(/^\+82/, "0") };
}

export function smsReady(): boolean {
  return !!smsConfig();
}

// The caller must durably claim the event once. Never repeat an ambiguous paid request.
// "sent" means accepted by SOLAPI, not confirmed handset delivery.
export async function sendSms(test: boolean): Promise<"sent" | "failed" | "unconfigured"> {
  const config = smsConfig();
  if (!config) return "unconfigured";
  if (typeof test !== "boolean") return "failed";
  const { key, secret, from, to } = config;
  const text = test ? "[토니왕] 문자 알림 테스트입니다. 실제 주문이 아닙니다."
    : "[토니왕] 새 구매 요청이 있습니다. 관리자에서 확인하세요.";
  try {
    const date = new Date().toISOString();
    const salt = randomBytes(16).toString("hex");
    const signature = createHmac("sha256", secret).update(date + salt).digest("hex");
    const response = await fetch(endpoint, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `HMAC-SHA256 apiKey=${key}, date=${date}, salt=${salt}, signature=${signature}`,
      },
      body: JSON.stringify({ messages: [{ from, to, type: "SMS", text }], allowDuplicates: false }),
    });
    if (!response.ok) return "failed";
    const { failedMessageList, groupInfo } = await response.json();
    const count = groupInfo?.count;
    return Array.isArray(failedMessageList) && failedMessageList.length === 0 &&
      typeof groupInfo?.groupId === "string" && groupInfo.groupId.trim() &&
      count?.total === 1 && count.registeredSuccess === 1 && count.registeredFailed === 0 &&
      count.sentFailed === 0 && (groupInfo.status === "SENDING" ||
        (groupInfo.status === "COMPLETE" && count.sentSuccess === 1)) ? "sent" : "failed";
  } catch {
    return "failed";
  }
}
