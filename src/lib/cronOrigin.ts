// Vercel can dispatch a scheduled GET to the production deployment itself.
export function cronOrigin(req: Request) {
  const { VERCEL_ENV, VERCEL_URL } = process.env;
  if (VERCEL_ENV !== "production" || req.method !== "GET") return false;
  const origin = new URL(req.url).origin;
  return origin === "https://www.iamtonywang.com" ||
    (!!VERCEL_URL && /^[a-z0-9-]+\.vercel\.app$/.test(VERCEL_URL) && origin === `https://${VERCEL_URL}`);
}
