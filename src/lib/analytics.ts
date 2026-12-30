// Only bounded categories leave the request. Never persist a URL, IP, click ID or user agent.
export const sourceCookie = "tonytony_source_v1";
export const channels = ["direct", "google", "naver", "daum", "instagram", "facebook", "youtube",
  "kakao", "tiktok", "x", "bing", "other", "internal"] as const;
export const mediums = ["none", "organic", "social", "paid", "email", "referral"] as const;
type Channel = typeof channels[number];
type Medium = typeof mediums[number];
const networks: [Channel, string[]][] = [
  ["google", ["google.com", "google.co.kr"]], ["naver", ["naver.com", "naver.me"]],
  ["daum", ["daum.net"]], ["instagram", ["instagram.com"]], ["facebook", ["facebook.com","fb.com"]],
  ["youtube", ["youtube.com","youtu.be"]], ["kakao", ["kakao.com","kakao.co.kr"]],
  ["tiktok", ["tiktok.com"]], ["x", ["x.com","twitter.com","t.co"]], ["bing", ["bing.com"]],
];

export function classifySource(query: URLSearchParams, referrer: string | null) {
  const one = (name: string) => {
    const values = query.getAll(name);
    return values.length === 1 ? values[0].toLowerCase() : "";
  };
  let host = "";
  try { if (referrer) host = new URL(referrer).hostname.toLowerCase(); } catch { /* Unknown referral */ }
  const matches = (domain: string) => host === domain || host.endsWith("." + domain);
  const source = one("utm_source");
  const tagged = networks.find(([channel]) => channel === source)?.[0] ??
    (source === "ig" ? "instagram" : source === "fb" ? "facebook" : source === "twitter" ? "x" : null);
  const channel: Channel = tagged ?? networks.find(([,domains]) => domains.some(matches))?.[0] ??
    (matches("iamtonywang.com") ? "internal" : host || source ? "other" : "direct");
  const medium = one("utm_medium");
  const method: Medium = /^(cpc|ppc|paid|paid_social|display|cpm)$/.test(medium) ? "paid"
    : mediums.find(m => m === medium) ?? (["naver","google","daum","bing"].includes(channel)
      ? "organic" : ["internal","direct"].includes(channel) ? "none" : channel === "other" ? "referral" : "social");
  return { channel, medium: method };
}

export function consentSource(cookie: string) {
  const value = cookie.split(";").map(v => v.trim()).find(v => v.startsWith(sourceCookie + "="))?.slice(sourceCookie.length + 1);
  return channels.find(c => c !== "internal" && value === c) ?? null;
}

export function analyticsLive() {
  return process.env.VERCEL_ENV === "production" &&
    (!process.env.VERCEL_TARGET_ENV || process.env.VERCEL_TARGET_ENV === "production");
}

export function viewData(headers: Headers, path: string, source: ReturnType<typeof classifySource>) {
  const product = /^\/products\/(nigajun-(?:00|11|22|44|55|77|88|99)|item-[a-z0-9][a-z0-9-]{0,47})\/?$/.exec(path)?.[1];
  const country = headers.get("x-vercel-ip-country") ?? "";
  const agent = headers.get("user-agent") ?? "";
  const device = /ipad|tablet|android(?!.*mobile)/i.test(agent) ? "tablet" :
    /mobile|iphone|android/i.test(agent) ? "mobile" : agent ? "desktop" : "other";
  return { p_channel:source.channel, p_medium:source.medium, p_product:product ?? "", p_device:device,
    p_country:/^[A-Z]{2}$/.test(country) ? country : "ZZ" };
}
