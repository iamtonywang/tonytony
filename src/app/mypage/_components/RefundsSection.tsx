"use client";
import { statusText } from "@/components/Fulfillment";

import { useEffect, useRef, useState } from "react";
import styles from "./MyPage.module.css";

type RefundItem = {
	orderNumber: string | null;
	refundStatus: string | null;
	refundAmount: number | string | null;
	refundReason: string | null;
	requestedAt: string | null;
	approvedAt: string | null;
	rejectedAt: string | null;
	completedAt: string | null;
	paymentStatus: string | null;
	orderStatus: string | null;
};

export default function RefundsSection() {
	const [loading, setLoading] = useState(true);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [items, setItems] = useState<RefundItem[]>([]);
	// Refunds 탭 진입 마운트 기준에서 StrictMode 중복 호출을 방지한다.
	const hasFetchedRef = useRef(false);

	useEffect(() => {
		// 최초 1회만 fetch
		if (hasFetchedRef.current) return;
		hasFetchedRef.current = true;

		const fetchRefunds = async () => {
			try {
				const response = await fetch("/api/mypage/refunds", {
					method: "GET",
					headers: { "Content-Type": "application/json" },
					cache: "no-store",
				});
				const payload = (await response.json()) as {
					ok?: boolean;
					items?: RefundItem[];
					message?: string | null;
				};

				if (response.ok && payload?.ok) {
					setItems(Array.isArray(payload.items) ? payload.items : []);
					setErrorMessage(null);
					return;
				}

				setItems([]);
				setErrorMessage(response.status === 401 ? "다시 로그인해 주세요." : "환불 목록을 불러오지 못했습니다.");
			} catch {
				setItems([]);
				setErrorMessage("환불 목록 요청 중 오류가 발생했습니다.");
			} finally {
				setLoading(false);
			}
		};

		void fetchRefunds();
	}, []);

	if (loading) {
		return (
			<section>
				<h2 style={{ marginBottom: 8 }}>환불</h2>
				<p style={{ margin: 0 }}>환불 목록을 불러오는 중...</p>
			</section>
		);
	}

	if (errorMessage) {
		return (
			<section>
				<h2 style={{ marginBottom: 8 }}>환불</h2>
				<p style={{ margin: 0 }}>{errorMessage}</p>
			</section>
		);
	}

	if (items.length === 0) {
		return (
			<section>
				<h2 style={{ marginBottom: 8 }}>환불</h2>
				<p style={{ margin: 0 }}>환불 내역이 없습니다.</p>
			</section>
		);
	}

	return (
		<section>
			<h2 style={{ marginBottom: 8 }}>환불</h2>
			<div className={styles.receipts}>
				{items.map((item, index) => (
					<article key={`${item.orderNumber ?? "refund"}-${index}`}>
						<header>
							<strong>환불 {statusText(item.refundStatus)}</strong>
							<span>{item.refundAmount == null ? "-" : Number(item.refundAmount).toLocaleString("ko-KR")+"원"}</span>
						</header>
						<dl>
							<dt>주문번호</dt><dd>{item.orderNumber ?? "-"}</dd>
							<dt>주문</dt><dd>{statusText(item.orderStatus)}</dd>
							<dt>결제</dt><dd>{statusText(item.paymentStatus)}</dd>
							<dt>신청 사유</dt><dd>{item.refundReason || "-"}</dd>
						</dl>
						<ol aria-label="환불 진행 기록">
							{[["신청",item.requestedAt],["승인",item.approvedAt],["거절",item.rejectedAt],["환불 완료",item.completedAt]]
								.map(([label,at])=>at && <li key={label}>{label} · <time dateTime={at}>{new Date(at).toLocaleString("ko-KR")}</time></li>)}
						</ol>
						{item.refundStatus==="approved" && <p>승인된 요청입니다. 결제사 환불 결과를 기다려 주세요.</p>}
					</article>
				))}
			</div>
		</section>
	);
}

