import { getAllowanceMonths } from "@/lib/queries";
import AllowancePageClient from "@/components/allowance/AllowancePageClient";
import { verifySession } from "@/lib/dal";

export default async function AllowancePage() {
  const { userId } = await verifySession();
  const months = await getAllowanceMonths(userId);

  return <AllowancePageClient months={months} />;
}
