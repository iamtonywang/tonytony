import { requireDatabaseTarget } from "./src/lib/supabase/target";
import type { NextConfig } from "next";

requireDatabaseTarget();

const nextConfig: NextConfig = {
  /* config options here */
};

export default nextConfig;
