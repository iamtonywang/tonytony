import { databaseTarget } from "@/lib/supabase/target";
import { classifySource, viewData } from "@/lib/analytics";
import { noteView } from "@/lib/analyticsServer";
import { clearIdle, IDLE_COOKIE, IDLE_MS, readIdle, sessionTag, writeIdle } from "@/lib/idleSession";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

import { getKstDateString } from "@/lib/metrics/kstDate";

/**
 * 익명 방문자 dedup 전용. Supabase auth / sb- / auth-token / refresh 계열과 이름·역할이 완전히 분리됨.
 * 로그인 인증에 사용하지 않음.
 */
const VISITOR_TOKEN_COOKIE = "tonytony_visitor_token";

function isRefreshTokenNotFoundError(error: unknown): boolean {
	const message =
		error instanceof Error
			? error.message
			: typeof error === "string"
				? error
				: "";

	const lowered = message.toLowerCase();
	return lowered.includes("invalid refresh token") || lowered.includes("refresh token not found");
}

function getSupabaseAuthCookies(request: NextRequest): string[] {
	return request.cookies
		.getAll()
		.filter((cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("auth-token"))
		.map((cookie) => cookie.name);
}

/** 정적·미디어 요청: auth(getClaims)·방문 로그·visitor 쿠키 설정 없이 통과 */
const STATIC_ASSET_EXTENSION =
	/\.(mp4|webm|mov|m4v|jpe?g|png|webp|gif|svg|ico|avif|css|js|map|woff2?|ttf|otf)$/i;

function shouldBypassProxyProcessing(pathname: string): boolean {
	if (pathname.startsWith("/_next/static") || pathname.startsWith("/_next/image")) {
		return true;
	}
	if (pathname === "/favicon.ico") {
		return true;
	}
	if (pathname.startsWith("/landing-assets/")) {
		return true;
	}
	return STATIC_ASSET_EXTENSION.test(pathname);
}

// Count customer-facing document navigations, not speculative requests or admin traffic.
function shouldRecordDocument(request: NextRequest) {
	const { pathname } = request.nextUrl;
	const h = request.headers;
	if (request.method !== "GET" || !/^\/(?:|why|board|terms|ourwork|privacy|mypage|login|signup|products|(?:products|purchase)\/[a-z0-9-]+)\/?$/.test(pathname))
		return false;
	if (h.has("rsc") || h.has("next-router-prefetch") || h.has("next-router-segment-prefetch") ||
		h.has("x-middleware-prefetch") || /prefetch|prerender/i.test([h.get("purpose"), h.get("sec-purpose")].join(" ")))
		return false;
	const dest = h.get("sec-fetch-dest");
	return dest ? dest === "document" : /text\/html/i.test(h.get("accept") ?? "");
}

async function recordSiteVisitSafe(params: {
	supabaseUrl: string;
	serviceRoleKey: string;
	visitDate: string;
	authUserId: string | null;
	visitorToken: string | null;
	isAuthenticated: boolean;

}): Promise<void> {
	const { supabaseUrl, serviceRoleKey } = params;

	if (!serviceRoleKey.trim()) {
		console.warn("[proxy][visit] skipped: missing SUPABASE_SERVICE_ROLE_KEY");
		return;
	}

	try {
		const res = await fetch(`${supabaseUrl}/rest/v1/rpc/record_site_daily_visit`, {
			method: "POST",
			cache: "no-store",
			signal: AbortSignal.timeout(3000),
			headers: {
				"Content-Type": "application/json",
				apikey: serviceRoleKey,
				Authorization: `Bearer ${serviceRoleKey}`,
			},
			body: JSON.stringify({
				p_visit_date: params.visitDate,
				p_auth_user_id: params.authUserId,
				p_visitor_token: params.visitorToken,
				p_is_authenticated: params.isAuthenticated,
				p_path: null,
				p_referrer: null,
			}),
		});

		if (!res.ok) {
			console.warn("[proxy][visit] recording failed", res.status);
		}
		await res.body?.cancel();
	} catch {
		console.warn("[proxy][visit] recording unavailable");
	}
}

export async function proxy(request: NextRequest, event: NextFetchEvent) {
	const pathname = request.nextUrl.pathname;
	const config = databaseTarget();
	if (!config) {
		return NextResponse.json({ ok: false, message: "서비스 준비 중입니다." },
			{ status: 503, headers: { "Cache-Control": "no-store" } });
	}

	if (config.catalogOnly) {
		if (!["GET", "HEAD"].includes(request.method) ||
			!/^\/(?:products(?:\/[a-z0-9-]+)?|purchase\/[a-z0-9-]+|privacy|terms|why|ourwork|board)?\/?$/.test(pathname)) {
			return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
		}
		const response = NextResponse.next();
		response.headers.set("X-Robots-Tag", "noindex, nofollow");
		return response;
	}

	if (shouldBypassProxyProcessing(pathname)) {
		return NextResponse.next({ request });
	}

	// Next strips flight headers before Server Components see them. Forward only
	// the navigation hint, never identity or permission. Replace any supplied hint.
	if (pathname === "/admin" || pathname.startsWith("/admin/")) {
		const h = request.headers;
		const navigation = request.method === "GET" && h.get("rsc") === "1" &&
			h.get("sec-fetch-site") === "same-origin" && h.get("sec-fetch-dest") === "empty" &&
			!h.has("next-router-prefetch") && !h.has("next-router-segment-prefetch") &&
			!h.has("x-middleware-prefetch") &&
			!/prefetch|prerender/i.test([h.get("purpose"), h.get("sec-purpose")].join(" "));
		h.set("x-store-admin-navigation", navigation ? "1" : "0");
	}

	const activity = pathname === "/api/auth/activity";
	const privateHeaders = { "Cache-Control": "private, no-store" };
	if (activity && (request.method !== "POST" || request.headers.get("sec-fetch-site") !== "same-origin" ||
		!["touch", "check"].includes(request.headers.get("x-idle-action") ?? ""))) {
		return NextResponse.json({ ok: false }, { status: 403, headers: privateHeaders });
	}

	const { url, anonKey } = config;
	const authCookies = getSupabaseAuthCookies(request);
	const idle = authCookies.length ? readIdle(request.cookies.get(IDLE_COOKIE)?.value, Date.now()) : null;
	const expired = authCookies.length > 0 && (!idle || idle.expires <= Date.now());
	const discard = () => {
		for (const name of getSupabaseAuthCookies(request)) request.cookies.delete(name);
		request.cookies.delete(IDLE_COOKIE);
	};
	if (expired) {
		// Remove credentials before any refresh, Server Component or route handler.
		// Revocation is best effort and must never log out another device.
		if (idle && url && anonKey) {
			const original = request.cookies.getAll();
			const db = createServerClient(url, anonKey, { cookies: { getAll: () => original, setAll: () => {} } });
			event.waitUntil(db.auth.signOut({ scope: "local" }).catch(() => undefined));
		}
		discard();
	}

	let supabaseResponse = NextResponse.next({
		request,
	});

	const shouldRecordVisit = shouldRecordDocument(request);
	const rawVisitor = request.cookies.get(VISITOR_TOKEN_COOKIE)?.value ?? "";
	const existingVisitor = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(rawVisitor) ? rawVisitor : null;
	let visitorToken = existingVisitor;
	const isNewVisitorToken = shouldRecordVisit && !visitorToken;
	if (isNewVisitorToken) {
		visitorToken = crypto.randomUUID();
		request.cookies.set(VISITOR_TOKEN_COOKIE, visitorToken);
		supabaseResponse.cookies.set(VISITOR_TOKEN_COOKIE, visitorToken, {
			path: "/",
			sameSite: "lax",
			httpOnly: true,
			maxAge: 60 * 60 * 24 * 400,
			secure: process.env.NODE_ENV === "production",
		});
	}

	if (!url || !anonKey) {
		console.warn(
			"[proxy][visit] skipped: missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY",
		);
		return supabaseResponse;
	}

	const supabase = createServerClient(url, anonKey, {
		cookies: {
			getAll() {
				return request.cookies.getAll();
			},
			setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
				for (const { name, value } of cookiesToSet) {
					request.cookies.set(name, value);
				}

				supabaseResponse = NextResponse.next({
					request,
				});

				for (const { name, value, options } of cookiesToSet) {
					supabaseResponse.cookies.set(name, value, options);
				}

				if (isNewVisitorToken) {
					supabaseResponse.cookies.set(VISITOR_TOKEN_COOKIE, visitorToken!, {
						path: "/",
						sameSite: "lax",
						httpOnly: true,
						maxAge: 60 * 60 * 24 * 400,
						secure: process.env.NODE_ENV === "production",
					});
				}
			},
		},
	});

	let authUserId: string | null = null;
	let tag: string | null = null;
	try {
		const { data: claimsData } = await supabase.auth.getClaims();
		const sub = claimsData?.claims?.sub;
		if (typeof sub === "string" && sub.trim().length > 0) {
			authUserId = sub;
			if (idle && !expired) tag = sessionTag(claimsData?.claims?.session_id);
		}
	} catch (error) {
		authUserId = null;
		if (isRefreshTokenNotFoundError(error)) {
			const authCookieNames = getSupabaseAuthCookies(request);

			if (authCookieNames.length > 0) {
				console.warn("[proxy] cleared invalid Supabase auth cookies for refresh token fallback");
			}

			for (const name of authCookieNames) {
				supabaseResponse.cookies.set(name, "", {
					maxAge: 0,
					path: "/",
				});
			}
		}
	}



	const mismatch = idle && !expired && tag !== idle.tag;
	if (mismatch) {
		authUserId = null;
		discard();
		const visitor = supabaseResponse.cookies.get(VISITOR_TOKEN_COOKIE);
		supabaseResponse = NextResponse.next({ request });
		if (visitor) supabaseResponse.cookies.set(visitor);
	}
	if (activity) {
		const now = Date.now();
		const valid = idle && tag === idle.tag && idle.expires > now;
		const same = valid && request.headers.get("x-idle-session") === tag;
		// A suspended tab may deliver a trailing input long after it happened.
		const age = Number(request.headers.get("x-idle-age") ?? 0);
		const touch = same && request.headers.get("x-idle-action") === "touch" &&
			Number.isSafeInteger(age) && age >= 0 && age <= 60_000 && now - age > idle.issued;
		const result = NextResponse.json({ remaining: same ? (touch ? IDLE_MS - age : idle.expires - now) : 0 },
			{ status: same ? 200 : 401, headers: privateHeaders });
		for (const cookie of supabaseResponse.cookies.getAll()) result.cookies.set(cookie);
		if (touch && tag) writeIdle(result, tag, now - age);
		supabaseResponse = result;
	}
	// Do not overwrite new auth cookies set by a successful login on this request.
	if ((expired || (mismatch && tag)) && !/^\/api\/auth\/(login|signup)\/?$/.test(pathname)) {
		for (const name of authCookies) supabaseResponse.cookies.set(name, "", { path: "/", maxAge: 0 });
		clearIdle(supabaseResponse);
	}

	if (shouldRecordVisit) {
		if (process.env.VERCEL_ENV === "production" && request.nextUrl.origin === "https://www.iamtonywang.com") {
			const source = classifySource(request.nextUrl.searchParams, request.headers.get("referer"));
			event.waitUntil(noteView(viewData(request.headers, pathname, source)));
		}
		let visitDateStr: string;
		try {
			visitDateStr = getKstDateString();
		} catch {
			visitDateStr = "";
		}

		if (visitDateStr) {
			const isAuthenticated = Boolean(authUserId);
			const serviceRole = config.serviceRoleKey ?? "";

			event.waitUntil(recordSiteVisitSafe({
				supabaseUrl: url,
				serviceRoleKey: serviceRole,
				visitDate: visitDateStr,
				authUserId: isAuthenticated ? authUserId : null,
				visitorToken: isAuthenticated ? null : visitorToken,
				isAuthenticated,
			}));
		}
	}

	return supabaseResponse;
}

export const config = {
	matcher: [
		"/((?!_next/static|_next/image|favicon.ico|landing-assets/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|avif|mp4|webm|mov|m4v|css|js|map|woff2?|ttf|otf)$).*)",
	],
};
