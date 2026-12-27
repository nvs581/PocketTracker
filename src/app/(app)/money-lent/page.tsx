import { getDashboardStats, getArchivedLoans, getTrashedLoans } from "@/lib/queries";
import MoneyLentPageClient from "@/components/money-lent/MoneyLentPageClient";
import { verifySession } from "@/lib/dal";

export default async function MoneyLentPage() {
  const { userId } = await verifySession();
  const [stats, archivedLoans, trashedLoans] = await Promise.all([
    getDashboardStats(userId),
    getArchivedLoans(userId),
    getTrashedLoans(userId),
  ]);

  return (
    <MoneyLentPageClient stats={stats} archivedLoans={archivedLoans} trashedLoans={trashedLoans} />
  );
}
