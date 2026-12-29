// Server and next.config only. Never pass this object to a client component.
const productionRef = "wlkaohzjcvsvpxpgnbhi";
const projectUrl = (ref: string) => "https://" + ref + ".supabase.co";

export function databaseTarget() {
  const env = process.env;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const stage = env.VERCEL_ENV;
  const target = env.VERCEL_TARGET_ENV;
  const hosted = [env.VERCEL, env.VERCEL_URL, stage, target].some(value => value !== undefined);
  const production = stage === "production" && (target === undefined || target === "production");
  if (hosted && !production) {
    const ref = env.PREVIEW_SUPABASE_PROJECT_REF;
    const anonKey = env.PREVIEW_SUPABASE_ANON_KEY;
    const serviceRoleKey = env.PREVIEW_SUPABASE_SERVICE_ROLE_KEY;
    if (stage !== "preview" || (target !== undefined && target !== "preview") ||
        !ref || !/^[a-z]{20}$/.test(ref) || ref === productionRef ||
        url !== projectUrl(ref) || !anonKey?.trim() ||
        anonKey === serviceRoleKey || env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
        env.TOSS_LIVE_ENABLED === "true" || env.TOSS_REFUNDS_ENABLED === "true") return null;
    // A separate public-only catalogue needs no administrative credential.
    if (env.PREVIEW_CATALOG_ONLY === "true") {
      if (serviceRoleKey || !anonKey.startsWith("sb_publishable_") ||
          anonKey !== env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
      return { url, anonKey, serviceRoleKey: undefined, catalogOnly: true };
    }
    if (!serviceRoleKey?.trim()) return null;
    return { url, anonKey, serviceRoleKey };
  }
  if (production && url !== projectUrl(productionRef)) return null;
  // A production-mode build without Vercel metadata may use only loopback fixtures.
  if (!hosted && env.NODE_ENV === "production" &&
      !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:[0-9]{1,5})?$/.test(url ?? "")) return null;
  return { url, anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY };
}

export function requireDatabaseTarget() {
  const config = databaseTarget();
  if (!config) throw new Error("Database environment is not isolated. Check deployment scope.");
  return config;
}
