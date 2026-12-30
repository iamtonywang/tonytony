import 'server-only';
import { saleAvailability, matchesSale } from '@/lib/saleAvailability';
import { purchaseProduct } from '@/lib/purchaseProduct';

import { getSupabasePublicClient } from './client';
import { mapProductRowToMinimal, withMergedExtras } from './productMappers';
import type { ProductMinimal } from './types';

type PublicProductEmbedRow = {
  id?: string;
  slug?: string | null;
  product_name?: string | null;
  short_description?: string | null;
  product_status?: string | null;
  is_visible?: boolean | null;
};

export async function getPublicProductDetailBySlug(
  slug: string,
): Promise<ProductMinimal | null> {
  const supabase = getSupabasePublicClient();
  const [{ data, error }, available] = await Promise.all([
    supabase
      .from('products')
      .select(
        'id::text, slug, product_name, short_description, product_status, is_visible',
      )
      .eq('slug', slug)
      .eq('is_visible', true)
      .in('product_status', ['active', 'sold_out'])
      .limit(1)
      .maybeSingle(),
    saleAvailability(),
  ]);

  if (error) {
    console.error(`Failed to load public product detail: ${error.message}`);
    return null;
  }
  if (!data) {
    return null;
  }

  const row = data as PublicProductEmbedRow;
  const base = mapProductRowToMinimal(row);

  // Reuse the checkout price, expiry, currency and duplicate checks.
  const item = base.productStatus === "active" && available.has(slug)
    ? await purchaseProduct(slug).catch(() => null)
    : null;
  const same = item && row.id === item.offer.productId && row.product_name === item.offer.name;
  const canBuy = !!same && matchesSale(available.get(slug), item.offer);
  const finalPriceAmount = canBuy ? item.product.finalPriceAmount : null;
  return {
      ...withMergedExtras(base, { finalPriceAmount, heroImageUrl: null }),
    canBuy,
  };
}
