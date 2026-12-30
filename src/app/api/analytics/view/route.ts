import { analyticsLive, viewData } from "@/lib/analytics";
import { noteView } from "@/lib/analyticsServer";
import { skuPattern } from "@/lib/catalogFields";

// Client-side route transitions have no document request. Only count internal views.
export async function POST(request: Request) {
  const origin = "https://www.iamtonywang.com";
  const h = request.headers;
  if (!analyticsLive() || new URL(request.url).origin !== origin || h.get("origin") !== origin ||
      h.get("sec-fetch-site") !== "same-origin" || h.has("cookie")) return new Response(null, { status: 403 });
  const slug = h.get("x-store-view");
  if (!slug || (slug !== "page" && !skuPattern.test(slug))) return new Response(null, { status: 400 });
  await noteView(viewData(h, slug === "page" ? "/" : "/products/" + slug, { channel:"internal", medium:"none" }));
  return new Response(null, { status: 204 });
}
