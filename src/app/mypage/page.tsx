import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { liveCardsEnabled } from "@/lib/checkoutAccess";
import { getAdminSession } from "@/app/admin/_server/getAdminSession";
import SignatureLine from "@/components/sections/SignatureLine";
import { getMyPageSummary } from "./_server/getMyPageSummary";
import MyPageShell from "./_components/MyPageShell";

export default async function Page({ searchParams }: { searchParams: Promise<{tab?: string}> }) {
	const orders = (await searchParams).tab === "orders";
	const [summary, admin] = await Promise.all([getMyPageSummary(), getAdminSession()]);
	if (!summary?.loginId) redirect("/login");
	return (
		<>
			<SignatureLine />
			<MyPageShell key={String(orders)} orders={orders} summary={summary} showAdmin={admin.isAdmin}
				canPay={liveCardsEnabled((await headers()).get("host"))} />
			<SignatureLine />
		</>
	);
}
