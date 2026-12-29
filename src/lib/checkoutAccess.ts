import "server-only";

export function liveCardsEnabled(host: string | null) {
  const env = process.env;
  return host === "www.iamtonywang.com" && env.VERCEL_ENV === "production" &&
    env.TOSS_REFUNDS_ENABLED === "true" && env.TOSS_VERIFIED_MID === env.TOSS_MID &&
    env.TOSS_LIVE_ENABLED === "true" && !!env.TOSS_CLIENT_KEY?.startsWith("live_ck_") &&
    !!env.TOSS_SECRET_KEY?.startsWith("live_sk_") && !!env.TOSS_MID?.trim();
}

const loopback = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?\/?$/;
export function orderCreationEnabled(origin: string) {
  if (origin === "https://www.iamtonywang.com") return liveCardsEnabled("www.iamtonywang.com");
  // A local integration fixture must isolate both the web server and the database.
  const env = process.env;
  return ![env.VERCEL, env.VERCEL_URL, env.VERCEL_ENV, env.VERCEL_TARGET_ENV].some(v => v !== undefined)
    && loopback.test(origin) && loopback.test(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
}
