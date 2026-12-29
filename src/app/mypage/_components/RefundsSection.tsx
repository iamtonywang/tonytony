"use client";
import { useLanguage } from "@/lib/language";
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
	const lang = useLanguage();
	const ko = lang === "ko";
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
				setErrorMessage(response.status === 401 ? "session" : "load");
			} catch {
				setItems([]);
				setErrorMessage("load");
			} finally {
				setLoading(false);
			}
		};

		void fetchRefunds();
	}, []);

	if (loading) {
		return (
			<section>
				<h2 style={{ marginBottom: 8 }}>{ko ? "환불" : "Refunds"}</h2>
				<p style={{ margin: 0 }}>{ko ? "환불 목록을 불러오는 중..." : "Loading refunds…"}</p>
			</section>
		);
	}

	if (errorMessage) {
		return (
			<section>
				<h2 style={{ marginBottom: 8 }}>{ko ? "환불" : "Refunds"}</h2>
				<p style={{ margin: 0 }}>{errorMessage === "session" ? ko ? "다시 로그인해 주세요." : "Please sign in again." : ko ? "환불 목록을 불러오지 못했습니다." : "Unable to load your refunds."}</p>
			</section>
		);
	}

	if (items.length === 0) {
		return (
			<section>
				<h2 style={{ marginBottom: 8 }}>{ko ? "환불" : "Refunds"}</h2>
				<p style={{ margin: 0 }}>{ko ? "환불 내역이 없습니다." : "No refunds yet."}</p>
			</section>
		);
	}

	return (
		<section>
			<h2 style={{ marginBottom: 8 }}>{ko ? "환불" : "Refunds"}</h2>
			<div className={styles.receipts}>
				{items.map((item, index) => (
					<article key={`${item.orderNumber ?? "refund"}-${index}`}>
						<header>
							<strong>{ko ? "환불" : "Refund"} {statusText(item.refundStatus, lang)}</strong>
							<span>{item.refundAmount == null ? "-" : Number(item.refundAmount).toLocaleString(ko ? "ko-KR" : "en-US")+(ko ? "원" : " KRW")}</span>
						</header>
						<dl>
							<dt>{ko ? "주문번호" : "Order number"}</dt><dd>{item.orderNumber ?? "-"}</dd>
							<dt>{ko ? "주문" : "Order"}</dt><dd>{statusText(item.orderStatus, lang)}</dd>
							<dt>{ko ? "결제" : "Payment"}</dt><dd>{statusText(item.paymentStatus, lang)}</dd>
							<dt>{ko ? "신청 사유" : "Reason"}</dt><dd>{item.refundReason || "-"}</dd>
						</dl>
						<ol aria-label={ko ? "환불 진행 기록" : "Refund history"}>
							{[[ko ? "신청" : "Requested",item.requestedAt],[ko ? "승인" : "Approved",item.approvedAt],[ko ? "거절" : "Declined",item.rejectedAt],[ko ? "환불 완료" : "Refunded",item.completedAt]]
								.map(([label,at])=>at && <li key={label}>{label} · <time dateTime={at}>{new Date(at).toLocaleString(ko ? "ko-KR" : "en-US", {timeZone:"Asia/Seoul"})}</time></li>)}
						</ol>
						{item.refundStatus==="approved" && <p>{ko ? "승인된 요청입니다. 결제사 환불 결과를 기다려 주세요." : "Your request was approved. We are waiting for confirmation from the payment provider."}</p>}
					</article>
				))}
			</div>
		</section>
	);
}

