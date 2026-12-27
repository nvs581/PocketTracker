import { notFound } from "next/navigation";
import { isV2Preview } from "@/lib/v2-staging-config";
import V2Workspace from "../Workspace";

export const dynamic = "force-dynamic";

/** Staging Preview remains available only on its isolated integration branch. */
export default function V2StagingWorkspace() {
  if (!isV2Preview()) notFound();
  return <V2Workspace />;
}
