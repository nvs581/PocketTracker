import { getElectricityProperties, getArchivedProperties, getTrashedProperties } from "@/lib/queries";
import { verifySession } from "@/lib/dal";
import ElectricityPageClient from "@/components/electricity/ElectricityPageClient";

export default async function ElectricityPage() {
  const { userId } = await verifySession();
  const [active, archived, trashed] = await Promise.all([
    getElectricityProperties(userId),
    getArchivedProperties(userId),
    getTrashedProperties(userId),
  ]);

  return <ElectricityPageClient active={active} archived={archived} trashed={trashed} />;
}
