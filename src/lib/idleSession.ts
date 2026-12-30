import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextResponse } from "next/server";
import { requireDatabaseTarget } from "@/lib/supabase/target";

export const IDLE_COOKIE = "tonytony_idle";
export const IDLE_MS = 30 * 60 * 1000;
const cookieOptions = { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" } as const;

function digest(input: string) {
  const key = requireDatabaseTarget().serviceRoleKey;
  if (!key?.trim()) throw new Error("Missing session signing key");
  return createHmac("sha256", key).update("tonytony:idle:v1:" + input).digest("hex");
}

// Stable across access token rotations, different for every login on every device.
export function sessionTag(sessionId: unknown) {
  return typeof sessionId === "string" && sessionId ? digest("session:" + sessionId).slice(0, 32) : null;
}

export function readIdle(value: string | undefined, now = Date.now()) {
  if (!value || !/^[a-f0-9]{32}\.\d{13}\.[a-f0-9]{64}$/.test(value)) return null;
  const [tag, time, signature] = value.split(".");
  const issued = Number(time);
  if (issued > now + 5000 || !timingSafeEqual(Buffer.from(signature), Buffer.from(digest(tag + "." + time)))) return null;
  return { tag, issued, expires: issued + IDLE_MS, remaining: Math.max(0, issued + IDLE_MS - now) };
}

export function writeIdle(response: NextResponse, tag: string, now = Date.now()) {
  const data = tag + "." + now;
  // Keep the signed timestamp long enough to distinguish expiry from a missing cookie.
  response.cookies.set(IDLE_COOKIE, data + "." + digest(data), cookieOptions);
}

export function clearIdle(response: NextResponse) {
  response.cookies.set(IDLE_COOKIE, "", { ...cookieOptions, maxAge: 0 });
}

// Only called with a token returned directly by successful GoTrue authentication.
export function beginIdle(response: NextResponse, token: string) {
  const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  const tag = sessionTag(payload.session_id);
  if (!tag) throw new Error("Missing session identifier");
  writeIdle(response, tag);
}
