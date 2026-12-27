export function formatCurrency(amount: number): string {
  return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

// For month-granularity values (BillingPeriod.month, stored as UTC midnight
// on the 1st). Forces timeZone: "UTC" -- otherwise a server running in a
// negative-offset timezone renders the last day of the previous month.
export function formatMonth(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "long", timeZone: "UTC" });
}
