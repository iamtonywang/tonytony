import { redirect } from "next/navigation";
import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import Link from "next/link";
import Operations from "./Operations";

const PRODUCT_SLUGS = [
	"nigajun-44",
	"nigajun-99",
	"nigajun-88",
	"nigajun-77",
	"nigajun-55",
	"nigajun-22",
	"nigajun-11",
	"nigajun-00",
] as const;

export default async function Page() {
	if (!(await getAdminSession()).isAdmin) redirect("/");
	return (
		<div style={{ maxWidth: 1080, margin: "0 auto", textAlign: "center" }}>
			<h1 style={{ margin: "12px 0 8px" }}>Product Management</h1>
			<p style={{ color: "rgba(255,255,255,0.85)", marginBottom: 8 }}>
				상품 정보와 입출고는 상품 담당자, 가격은 가격 담당자가 관리합니다.
			</p>
			<p style={{ color: "rgba(255,255,255,0.85)", marginBottom: 24 }}>
				아래 링크에서 상품을 선택해 주세요.
			</p>

			<div
				style={{
					display: "grid",
					gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
					gap: 12,
					textAlign: "left",
				}}
			>
				{PRODUCT_SLUGS.map((slug) => (
					<div
						key={slug}
						style={{
							border: "1px solid rgba(255,255,255,0.2)",
							padding: 12,
						}}
					>
						<Link href={`/admin/products/${slug}`} style={{ fontWeight: 600 }}>
							{slug}
						</Link>
						<p style={{ marginTop: 8, opacity: 0.8, fontSize: 14 }}>
							상품 · 가격 · 재고 관리
						</p>
					</div>
				))}
			</div>
			<Operations />
		</div>
	);
}
