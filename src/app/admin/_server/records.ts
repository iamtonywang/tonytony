import "server-only";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { getAdminSession } from "./getAdminSession";

export type Area = "users" | "orders" | "refunds";
type Row = { id: string; label: string; at: string; status: string; amount: string | null; currency: string | null };
export type Listing = { items: Row[]; more: boolean; details: boolean };
export async function records(area: Area, operation: "access" | "summary" | "list" | "detail", param = "") {
  const member = await getAdminSession();
  if (!member.isAdmin) return { state: "denied" };
  try {
    const { data, error } = await getSupabaseAdminClient().rpc("admin_records_v1", {
      p_actor: String(member.userId), p_area: area, p_operation: operation, p_param: param,
    });
    if (!error && data && ["ok", "denied", "missing"].includes(data.state)) return data;
  } catch { /* Do not use a member-scoped fallback for staff totals. */ }
  return { state: "unavailable" };
}

// The list RPC checks the same area grant as access and audits the read atomically.
// Never serialize a raw service response or preload details with the first page.
export async function initialRecords(area: Area, allowList: boolean) {
  const result = allowList ? await records(area, "list", "0") : await records(area, "access");
  if (result.state !== "ok" || !allowList) return { state: result.state, initial: null };
  const data = result.data as Listing | undefined;
  if (!Array.isArray(data?.items) || data.items.length > 20 ||
      typeof data.more !== "boolean" || typeof data.details !== "boolean") {
    return { state: "unavailable", initial: null };
  }
  const items: Row[] = [];
  for (const row of data.items) {
    if (!row || typeof row.id !== "string" || typeof row.label !== "string" ||
        typeof row.at !== "string" || typeof row.status !== "string" ||
        (row.amount !== null && typeof row.amount !== "string") ||
        (row.currency !== null && typeof row.currency !== "string")) {
      return { state: "unavailable", initial: null };
    }
    const { id, label, at, status, amount, currency } = row;
    items.push({ id, label, at, status, amount, currency });
  }
  return { state: "ok", initial: { items, more: data.more, details: data.details } };
}
