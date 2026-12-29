import { databaseTarget } from "@/lib/supabase/target";
import Board from "./Board";
export default async function Page({ searchParams }: { searchParams: Promise<{tab?: string}> }) {
  const initial = (await searchParams).tab === "inquiry" ? "inquiry" : "review";
  return <Board readOnlyPreview={databaseTarget()?.catalogOnly === true} initial={initial} key={initial} />;
}
