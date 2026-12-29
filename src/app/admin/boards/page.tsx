import { redirect } from "next/navigation";
import { boardKinds } from "../_server/boardAccess";
import Moderation from "./Moderation";

export default async function Page() {
  const kinds = await boardKinds();
  if (!kinds.length) redirect("/admin");
  return <Moderation kinds={kinds} />;
}
