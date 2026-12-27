import {
  getActiveExpenses,
  getArchivedExpenses,
  getTrashedExpenses,
  getBankBalances,
  getSavingsFunds,
} from "@/lib/queries";
import FundsPageClient from "@/components/funds/FundsPageClient";
import { verifySession } from "@/lib/dal";

export default async function FundsPage() {
  const { userId } = await verifySession();
  const [activeExpenses, archivedExpenses, trashedExpenses, banks, funds] = await Promise.all([
    getActiveExpenses(userId),
    getArchivedExpenses(userId),
    getTrashedExpenses(userId),
    getBankBalances(userId),
    getSavingsFunds(userId),
  ]);

  return (
    <FundsPageClient
      activeExpenses={activeExpenses}
      archivedExpenses={archivedExpenses}
      trashedExpenses={trashedExpenses}
      banks={banks}
      funds={funds}
    />
  );
}
