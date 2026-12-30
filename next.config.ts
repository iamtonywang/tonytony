import { requireDatabaseTarget } from "./src/lib/supabase/target";
import type { NextConfig } from "next";

requireDatabaseTarget();

const nextConfig: NextConfig = {
  // Preserve RSC and prefetch headers for the admin navigation check in proxy.ts.
  skipProxyUrlNormalize: true,
};

export default nextConfig;
