import { boardKinds } from "./_server/boardAccess";
import { cash } from "./_server/cash";

import type { CSSProperties } from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "./_server/getAdminSession";
import Link from "next/link";

import { getAdminDashboardSummary } from "./_server/getAdminDashboardSummary";

export default async function Page() {
	if (!(await getAdminSession()).isAdmin) redirect("/");
	const summary = await getAdminDashboardSummary();

	const moduleLinkStyle = {
		display: "inline-flex",
		alignItems: "center",
		justifyContent: "center",
		padding: "10px 14px",
		border: "1px solid rgba(255,255,255,0.1)",
		borderRadius: 10,
		fontSize: 14,
		cursor: "pointer",
		transition: "all 0.2s ease",
		textDecoration: "none",
		color: "rgba(255,255,255,0.92)",
	};

	const statCardStyle: CSSProperties = {
		border: "1px solid rgba(255,255,255,0.2)",
		padding: "8px 12px",
		borderRadius: 6,
		textAlign: "center" as const,
		boxSizing: "border-box",
		width: "100%",
	};

	const statTitleStyle = {
		fontSize: 13,
		display: "block",
		marginBottom: 4,
		color: "rgba(255,255,255,0.95)",
	};

	const statPrimaryStyle = {
		fontSize: 22,
		fontWeight: 600 as const,
		lineHeight: 1.15,
		color: "#ffffff",
	};

	const statSecondaryStyle = {
		fontSize: 11,
		lineHeight: 1.35,
		marginTop: 4,
		color: "rgba(255,255,255,0.78)",
	};

	return (
		<div style={{ textAlign: "center" }}>
			<h1 style={{ margin: "10px 0 12px" }}>Admin Dashboard</h1>

			<style
				dangerouslySetInnerHTML={{
					__html: `
.admin-module-link:hover {
  background: rgba(255,255,255,0.05);
  border-color: rgba(255,255,255,0.2);
}
`,
				}}
			/>

			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
					gap: 10,
					maxWidth: 520,
					margin: "0 auto",
				}}
			>
				{summary.users && (
					<Link href="/admin/users" className="admin-module-link" style={moduleLinkStyle}> 회원 조회
					</Link>
				)}
				{(await boardKinds()).length > 0 && <Link href="/admin/boards" className="admin-module-link" style={moduleLinkStyle}>통합 게시판</Link>}
				<Link href="/admin/fulfillment" className="admin-module-link" style={moduleLinkStyle}>
					배송 · 취소 · 반품
				</Link>
				<Link href="/admin/access" className="admin-module-link" style={moduleLinkStyle}>업무 권한</Link>
				<Link href="/admin/products" className="admin-module-link" style={moduleLinkStyle}>
					products
				</Link>
				{(await cash({ operation: "access" })).state === "ok" &&
					<Link href="/admin/cash" className="admin-module-link" style={moduleLinkStyle}>회사 입금 대조</Link>}
				{summary.orders && (
					<Link href="/admin/orders" className="admin-module-link" style={moduleLinkStyle}> 주문 조회
					</Link>
				)}
				{summary.refunds && (
					<Link href="/admin/refunds" className="admin-module-link" style={moduleLinkStyle}> 환불 조회
					</Link>
				)}
			</div>

			<div
				style={{
					marginTop: 16,
					display: "grid",
					gridTemplateColumns: "1fr",
					gap: 10,
					maxWidth: 440,
					width: "100%",
					marginLeft: "auto",
					marginRight: "auto",
					padding: "0 4px",
				}}
			>
				<div id="visits" style={statCardStyle}>
					<strong style={statTitleStyle}>오늘의 고유 방문 식별자 (KST)</strong>
					<div style={statPrimaryStyle}>{summary.visits.totalLabel}</div>
					<div style={statSecondaryStyle}>{summary.visits.subLabel}</div>
          <div style={statSecondaryStyle}>회원 계정과 비회원 브라우저를 각각 집계합니다.</div>
				</div>

				{summary.users && <div style={statCardStyle}>
          <strong style={statTitleStyle}>회원가입 통계</strong>
          <div style={statPrimaryStyle}>{summary.users.total}명</div>
          <div style={statSecondaryStyle}>최근 7일 가입 {summary.users.recent}명</div>
        </div>}
        {summary.orders && <div style={statCardStyle}>
          <strong style={statTitleStyle}>주문 요약</strong>
          <div style={statPrimaryStyle}>{summary.orders.total}건</div>
          <div style={statSecondaryStyle}>결제 대기 {summary.orders.pending}건</div>
        </div>}
        {summary.refunds && <div style={statCardStyle}>
          <strong style={statTitleStyle}>환불 요약</strong>
          <div style={statPrimaryStyle}>{summary.refunds.total}건</div>
          <div style={statSecondaryStyle}>요청 {summary.refunds.pending}건 · 승인 {summary.refunds.approved}건</div>
        </div>}
        {summary.alerts && <div style={statCardStyle}>
          <strong style={statTitleStyle}>처리 대기</strong>
          <div style={statPrimaryStyle}>{summary.alerts.totalPendingCount}건</div>
          <div style={statSecondaryStyle}>{summary.alerts.breakdownLabel}</div>
        </div>}
        <p>권한이 있는 업무의 통계와 조회 메뉴만 표시합니다.</p>
        {[summary.users, summary.orders, summary.refunds].includes(undefined) &&
          <p role="alert">일부 통계를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>}
      </div>
    </div>
  );
}
