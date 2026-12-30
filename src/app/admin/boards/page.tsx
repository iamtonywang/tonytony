import { redirect } from "next/navigation";
import { boardCall, boardKinds } from "../_server/boardAccess";
import { allowInitialList } from "../_server/initial";
import Moderation, { type Listing } from "./Moderation";

export default async function Page() {
  const [kinds, load] = await Promise.all([boardKinds(), allowInitialList()]);
  if (!kinds.length) redirect("/admin");
  if (!load) return <Moderation key={kinds.join()} kinds={kinds} initial={null} />;
  // Read only the selected tab. History is always a separate, explicit request.
  const result = await boardCall(kinds[0], "list", { page: 0 });
  if (result.state === "denied") redirect("/admin");
  const initial: Listing | null = result.state === "ok" ? {
    items: result.items.map(({ id, version, product, created, status, content, answer, private: secret, rating }: Listing["items"][number]) =>
      ({ id, version, product, created, status, content, answer, private: secret, rating })),
    rights: result.rights,
    more: result.more,
  } : null;
  return <Moderation key={kinds.join()} kinds={kinds} initial={initial} />;
}
