import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminProductPriceBySlug } from "../_server/getAdminProductPriceBySlug";
import PriceForm from "./PriceForm";
import SalesWorksheet from "./SalesWorksheet";
import Operations from "../Operations";
import { skuPattern } from "@/lib/catalogFields";
import { getAdminSession } from "@/app/admin/_server/getAdminSession";

export default async function ProductPrice({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!skuPattern.test(slug) || !(await getAdminSession()).isAdmin) notFound();
  const price = await getAdminProductPriceBySlug(slug);
  return (
    <main style={{ maxWidth: 540, margin: "32px auto", padding: 20 }}>
      <Link href="/admin/products">← 상품 목록</Link>
      <h1 style={{ marginBlock: 24 }}>{slug.toUpperCase()} 가격 관리</h1>
      {price?.state === "editable" ?
        <PriceForm key={price.id} slug={slug} expected={price.id} base={price.base} discount={price.discount} /> :
        <p>{price?.state === "selling" ? "판매 중인 상품은 판매를 중지한 뒤 가격을 변경할 수 있습니다." :
          price?.state === "denied" ? "가격 변경 담당자로 지정된 관리자만 사용할 수 있습니다." :
            "수정할 수 있는 현재 원화 가격을 확인하지 못했습니다."}</p>}
      <Operations key={slug} sku={slug} />
      {slug.startsWith("nigajun-") && <SalesWorksheet slug={slug} />}
    </main>
  );
}
