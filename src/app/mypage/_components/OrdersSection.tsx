"use client";
import { statusText } from "@/components/Fulfillment";

import Fulfillment from "@/components/Fulfillment";
import CardPayment from "@/app/purchase/[slug]/_components/CardPayment";

import { useEffect, useRef, useState } from "react";
import styles from "./MyPage.module.css";

type OrderItem = {
	direct: boolean;
	products: string[];
	orderNumber: string | null;
	orderStatus: string | null;
	paymentStatus: string | null;
	finalAmount: number | null;
	orderedAt: string | null;
	refundExists: boolean;
	refundStatus: string | null;
	paymentMethod: string | null;
};

export default function OrdersSection({ canPay }: { canPay: boolean }) {
	const [loading, setLoading] = useState(true);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [items, setItems] = useState<OrderItem[]>([]);
	// Orders 탭 진입 시 마운트되는 구조에서 StrictMode 중복 호출을 방지한다.
	const hasFetchedRef = useRef(false);

	useEffect(() => {
		// 최초 1회만 fetch
		if (hasFetchedRef.current) return;
		hasFetchedRef.current = true;

		const fetchOrders = async () => {
			try {
				const response = await fetch("/api/mypage/orders", {
					method: "GET",
					headers: { "Content-Type": "application/json" },
					cache: "no-store",
				});
				const payload = (await response.json()) as {
					ok?: boolean;
					items?: OrderItem[];
					message?: string | null;
				};

				if (response.ok && payload?.ok) {
					setItems(Array.isArray(payload.items) ? payload.items : []);
					setErrorMessage(null);
					return;
				}

				setItems([]);
				setErrorMessage(response.status === 401 ? "다시 로그인해 주세요." : "주문 목록을 불러오지 못했습니다.");
			} catch {
				setItems([]);
				setErrorMessage("주문 목록 요청 중 오류가 발생했습니다.");
			} finally {
				setLoading(false);
			}
		};

		void fetchOrders();
	}, []);

	if (loading) {
		return (
			<section>
				<h2 style={{ marginBottom: 8 }}>주문</h2>
				<p style={{ margin: 0 }}>주문 목록을 불러오는 중...</p>
			</section>
		);
	}

	if (errorMessage) {
		return (
			<section>
				<h2 style={{ marginBottom: 8 }}>주문</h2>
				<p style={{ margin: 0 }}>{errorMessage}</p>
			</section>
		);
	}

	if (items.length === 0) {
		return (
			<section>
				<h2 style={{ marginBottom: 8 }}>주문</h2>
				<div className={styles.emptyState}>주문 내역이 없습니다</div>
			</section>
		);
	}

	return (
		<section>
			<h2 style={{ marginBottom: 8 }}>주문</h2>
			<div style={{ display: "grid", gap: 8 }}>
				{items.map((item, index) => (
					<article key={`${item.orderNumber ?? "order"}-${index}`} style={{ border: "1px solid #ddd", padding: 8 }}>
						<p style={{ margin: "0 0 4px 0" }}>상품: {item.products.join(", ") || "정보 확인 필요"}</p>
            <p>주문번호: {item.orderNumber ?? "-"}</p>
						<p style={{ margin: "0 0 4px 0" }}>주문상태: {statusText(item.orderStatus)}</p>
						<p style={{ margin: "0 0 4px 0" }}>결제상태: {statusText(item.paymentStatus)}</p>
						<p style={{ margin: "0 0 4px 0" }}>최종금액: {item.finalAmount == null ? "-" : Number(item.finalAmount).toLocaleString("ko-KR") + "원"}</p>
						<p style={{ margin: "0 0 4px 0" }}>주문시각: {item.orderedAt ? new Date(item.orderedAt).toLocaleString("ko-KR") : "-"}</p>
						<p style={{ margin: "0 0 4px 0" }}>환불 이력: {item.refundExists ? "있음" : "없음"}</p>
						<p style={{ margin: "0 0 4px 0" }}>환불상태: {item.refundStatus ? statusText(item.refundStatus) : "해당 없음"}</p>
						<p style={{ margin: 0 }}>결제수단: {statusText(item.paymentMethod)}</p>
						{canPay && item.direct && item.orderNumber && item.paymentMethod === "card" &&
							item.orderStatus === "pending" && item.paymentStatus === "pending" &&
							<CardPayment key={item.orderNumber} orderId={item.orderNumber} resume />}
						{!item.direct && <p>이전 주문은 조회만 가능합니다. 변경·환불은 <a href="/board?tab=inquiry">내 문의</a>에서 해당 주문번호를 선택해 비공개로 문의해 주세요.</p>}
						{item.direct && item.orderNumber && <Fulfillment key={item.orderNumber} orderNumber={item.orderNumber}
              onUpdate={detail => setItems(current => current.map(row => row.orderNumber !== item.orderNumber ? row : {
                ...row, orderStatus: detail.orderStatus, paymentStatus: detail.paymentStatus,
                refundExists: Boolean(detail.refundStatus), refundStatus: detail.refundStatus,
              }))} />}
					</article>
				))}
			</div>
		</section>
	);
}

