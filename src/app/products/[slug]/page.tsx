import ProductDetailView from "./ProductDetailView";
import ProductViewRouter from "./ProductViewRouter";
import ProductTerms, { publishedTerms } from "./ProductTerms";
import { getPublicProductDetailBySlug } from "../_server/getPublicProductDetailBySlug";
import { notFound } from "next/navigation";

interface ProductDetailPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params;
  const product = await getPublicProductDetailBySlug(slug);

  if (product === null) {
    notFound();
  }

  const terms = await publishedTerms(product);
  const display = terms ? product : {...product, canBuy:false, finalPriceAmount:null};
  return (
    <ProductDetailView>
      {!slug.startsWith("item-") && <ProductViewRouter slug={slug} product={display} />}
      <ProductTerms product={display} terms={terms} />
    </ProductDetailView>
  );
}
