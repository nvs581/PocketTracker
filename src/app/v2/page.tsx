import { notFound } from "next/navigation";
import { isV2Production } from "@/lib/v2-staging-config";
import V2Workspace from "./Workspace";

export const dynamic = "force-dynamic";

/** Canonical live workspace. Keeps the existing Production data in place. */
export default function V2ProductionPage() {
  if (!isV2Production()) notFound();
  return <V2Workspace />;
}
