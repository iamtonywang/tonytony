"use client";

import Link from "next/link";
import { useState } from "react";
import { useLanguage } from "@/lib/language";
import type { MyPageSummary, MyPageTab } from "../types";
import ProfileSection from "./ProfileSection";
import OrdersSection from "./OrdersSection";
import RefundsSection from "./RefundsSection";

import styles from "./MyPage.module.css";

type Props = {
	canPay: boolean;
	orders: boolean;
	showAdmin: boolean;
	summary: MyPageSummary | null;
};

const MENU_ITEMS: { id: Exclude<MyPageTab, "profile">; label: string }[] = [
	{ id: "orders", label: "주문 · 결제 · 배송" },
	{ id: "refunds", label: "환불 내역" },
];

export default function MyPageShell({ summary, orders, showAdmin, canPay }: Props) {
	const ko = useLanguage() === "ko";
	const [openSection, setOpenSection] = useState<MyPageTab | null>(orders ? "orders" : "profile");

	const toggleSection = (section: Exclude<MyPageTab, "profile">) => {
		setOpenSection((prev) => (prev === section ? "profile" : section));
	};

	return (
		<div className={styles.pageBackground}>
			<div className={styles.pageInner}>
				<div className={styles.contentWrap}>
					<h1 className={styles.pageTitle}>{ko ? "마이페이지" : "My Page"}</h1>
					{showAdmin && <Link className={styles.adminLink} href="/admin" prefetch={false}>{ko ? "관리자 현황" : "Admin dashboard"} →</Link>}

					<div className={styles.profileSection}>
						<ProfileSection summary={summary} />
					</div>

					<div className={styles.accordionWrap}>
						<Link className={styles.navItem} href="/board?tab=inquiry">{ko ? "내 문의 · 답변" : "My inquiries and replies"} →</Link>
						{MENU_ITEMS.map((item) => {
							const isOpen = openSection === item.id;
							const panelId = `mypage-panel-${item.id}`;
							const buttonId = `mypage-tab-${item.id}`;

							return (
								<div key={item.id} className={styles.menuGroup}>
									<div className={styles.navBox}>
										<button
											type="button"
											id={buttonId}
											className={`${styles.navItem} ${isOpen ? styles.active : ""}`}
											aria-expanded={isOpen}
											aria-controls={panelId}
											onClick={() => toggleSection(item.id)}
										>
											{ko ? item.label : item.id === "orders" ? "Orders, payments and shipping" : "Refunds"}
										</button>
									</div>
									{isOpen ? (
										<div
											id={panelId}
											role="region"
											aria-labelledby={buttonId}
											className={styles.accordionPanel}
										>
											<div className={styles.panelKorean}>
												{item.id === "orders" ? <OrdersSection canPay={canPay} /> : null}
												{item.id === "refunds" ? <RefundsSection /> : null}
											</div>
										</div>
									) : null}
								</div>
							);
						})}
					</div>
				</div>
			</div>
		</div>
	);
}
