import { saleAvailability, matchesSale } from "@/lib/saleAvailability";
import { redirect } from "next/navigation";
import { getMemberSession } from "@/lib/memberSession";
import { accountLink } from "@/lib/productReturn";
import UnavailablePurchase from "./_components/UnavailablePurchase";
import { getPurchasePageData } from "./_server/getPurchasePageData";
import PurchasePageClient from "./_components/PurchasePageClient";

interface PurchasePageProps {
  params: Promise<{
    slug: string;
  }>;
}

export const dynamic = "force-dynamic";

export default async function PurchasePage({ params }: PurchasePageProps) {
  const { slug } = await params;
  const available = await saleAvailability();
  if (!available.has(slug)) return <UnavailablePurchase slug={slug} />;
  const aggregateData = await getPurchasePageData(slug).catch(() => null);
  if (!aggregateData || !matchesSale(available.get(slug), aggregateData.offer)) {
    return <UnavailablePurchase slug={slug} />;
  }
  if (!(await getMemberSession()).authenticated) redirect(accountLink("/login", "/purchase/" + slug));
  return <PurchasePageClient paymentReady key={slug} aggregateData={aggregateData} />;
}
