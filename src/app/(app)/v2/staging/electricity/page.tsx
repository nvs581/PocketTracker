import { redirect } from "next/navigation";
import { isV2Production } from "@/lib/v2-staging-config";

// Legacy V2 module links retain their selection on the live workspace.
export default function V2ModuleRedirect() {
  const base = isV2Production() ? "/v2" : "/v2/staging";
  redirect(base + "?module=electricity");
}
