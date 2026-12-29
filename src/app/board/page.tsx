import Board from "./Board";
export default async function Page({ searchParams }: { searchParams: Promise<{tab?: string}> }) {
  const initial = (await searchParams).tab === "inquiry" ? "inquiry" : "review";
  return <Board initial={initial} key={initial} />;
}
