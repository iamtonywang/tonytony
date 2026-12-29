import { Copy } from "@/lib/language";
import Link from "next/link";
import { type Terms } from "@/lib/catalogFields";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ProductMinimal } from "../_server/types";
import TermsView from "./TermsView";
import { complete } from "./complete";

export async function publishedTerms(product:ProductMinimal) {
  if (!product.slug?.startsWith("item-") && !product.canBuy) return null;
  try {
    const {data,error} = await getSupabaseAdminClient().rpc("published_product_v1",{sku:product.slug});
    if (!error && complete(data)) return data as Terms;
  } catch { return null; }
  return null;
}

export default function ProductTerms({product,terms}: {product:ProductMinimal; terms:Terms|null}) {
  const custom = product.slug?.startsWith("item-");
  if (!terms) return custom ? <section style={{padding:"12vh 6vw"}}><h1>{product.productName}</h1><p><Copy en="Coming soon" ko="판매 준비 중" /></p></section> : null;
  return <TermsView name={product.productName||""} terms={terms}>
    {custom && (product.canBuy && product.finalPriceAmount ?
      <Link href={"/purchase/"+product.slug} style={{display:"inline-block",marginTop:20,border:"1px solid",padding:"12px 30px"}}>₩{product.finalPriceAmount.toLocaleString("ko-KR")} <Copy en="Buy now" ko="구매하기" /></Link> :
      <p><Copy en="This product is currently unavailable." ko="현재 구매할 수 없는 상품입니다." /></p>)}
  </TermsView>;
}
