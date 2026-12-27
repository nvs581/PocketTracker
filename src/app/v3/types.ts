export type V3Tab = "overview" | "funds" | "salary" | "lent" | "allowance" | "electricity";

export type V3MonthFlow = {
  month: string;
  label: string;
  income: number;
  expenses: number;
};

export type V3SavingsFund = {
  id: number;
  name: string;
  code: string;
  color: string;
  goal: number;
  perMonth: number;
  held: number;
};

export type V3Activity = {
  id: string;
  title: string;
  subtitle: string;
  amount: number;
  sign: "+" | "-";
  category: "salary" | "funds" | "allowance";
};

export type V3Data = {
  mode: "local" | "cloud";
  googleAuthEnabled: boolean;
  userEmail: string;
  totals: {
    bankTotal: number;
    fundsTotal: number;
    outstandingLent: number;
    monthlySalary: number;
    monthlyExpenses: number;
    activeLoansCount: number;
    activePropertiesCount: number;
    bankCount: number;
  };
  months: V3MonthFlow[];
  funds: V3SavingsFund[];
  activity: V3Activity[];
};
