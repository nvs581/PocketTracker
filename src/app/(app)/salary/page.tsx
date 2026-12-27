import {
  getActiveSalaryRecords,
  getArchivedSalaryRecords,
  getTrashedSalaryRecords,
  getActiveLoansForPicker,
  getSalarySettings,
  getSubscriptionDefaults,
  getSavingsGoals,
  getIncomeSources,
} from "@/lib/queries";
import SalaryPageClient from "@/components/salary/SalaryPageClient";
import { verifySession } from "@/lib/dal";

export default async function SalaryPage() {
  const { userId } = await verifySession();
  const [
    activeRecords,
    archivedRecords,
    trashedRecords,
    loans,
    settings,
    subscriptions,
    goals,
    incomeSources,
  ] = await Promise.all([
    getActiveSalaryRecords(userId),
    getArchivedSalaryRecords(userId),
    getTrashedSalaryRecords(userId),
    getActiveLoansForPicker(userId),
    getSalarySettings(),
    getSubscriptionDefaults(userId),
    getSavingsGoals(userId),
    getIncomeSources(userId),
  ]);

  return (
    <SalaryPageClient
      activeRecords={activeRecords}
      archivedRecords={archivedRecords}
      trashedRecords={trashedRecords}
      loans={loans}
      settings={settings}
      subscriptions={subscriptions}
      goals={goals}
      incomeSources={incomeSources}
    />
  );
}
