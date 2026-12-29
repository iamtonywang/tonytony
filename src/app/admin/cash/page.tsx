import { notFound } from "next/navigation";
import { cash } from "../_server/cash";
import Ledger from "./Ledger";

export default async function Page() {
  if ((await cash({ operation: "access" })).state !== "ok") notFound();
  return <Ledger />;
}
