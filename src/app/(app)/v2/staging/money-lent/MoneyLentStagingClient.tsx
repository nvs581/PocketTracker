"use client";

import { useState } from "react";
import MoneyLentDemo from "@/app/v2-demo/MoneyLentDemo";
import type { Loan } from "@/app/v2-demo/loan-demo-math";

export default function MoneyLentStagingClient() {
  const [loans, setLoans] = useState<Loan[]>([]);
  return <MoneyLentDemo addSignal={0} loans={loans} setLoans={setLoans} staging />;
}
