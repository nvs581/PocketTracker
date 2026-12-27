"use client";

import { useState } from "react";
import FundsDemo from "@/app/v2-demo/FundsDemo";
import type { Loan } from "@/app/v2-demo/loan-demo-math";
import type { Bank } from "@/app/v2-demo/funds-demo-links";

export default function FundsStagingClient() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  return <FundsDemo addSignal={0} loans={loans} setLoans={setLoans} banks={banks} setBanks={setBanks} staging />;
}
