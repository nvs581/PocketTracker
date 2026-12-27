"use client";

import DonutChart from "@/components/DonutChart";

type Slice = { id: number; name: string; color: string; total: number };

export default function FundsDonutChart({ slices }: { slices: Slice[] }) {
  return (
    <DonutChart
      title="By Fund"
      slices={slices}
      totalLabel="Total Saved"
      emptyLabel="No savings recorded yet."
    />
  );
}
