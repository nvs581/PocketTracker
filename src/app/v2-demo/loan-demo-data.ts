import type { Loan } from "./loan-demo-math";

export const initialLoans: Loan[] = [
  { id: 1, name: "Alex Rivera", middleman: "Direct", type: "to_others", status: "active", initialPrincipal: 30000, principal: 30000, balance: 21000, interestRate: 2, interestEarned: 1800, fromBalance: true, issued: "2026-07-09", due: "2026-11-09", entries: [{date:"2026-10-09",amount:3000,type:"principal_payment"},{date:"2026-09-09",amount:600,type:"interest_payment"}] },
  { id: 2, name: "Sam Santos", type: "to_others", status: "active", initialPrincipal: 18000, principal: 18000, balance: 12000, interestRate: 1.5, interestEarned: 540, fromBalance: false, issued: "2026-08-15", due: "2026-11-15", entries: [{date:"2026-10-15",amount:2000,type:"principal_payment"}] },
  { id: 3, name: "Personal float", type: "to_self", status: "active", initialPrincipal: 12500, principal: 12500, balance: 8500, interestRate: 0, interestEarned: 0, fromBalance: false, issued: "2026-09-01", entries: [{date:"2026-10-05",amount:4000,type:"principal_payment"}] },
  { id: 4, name: "Jamie Cruz", middleman: "Mel", type: "to_others", status: "active", initialPrincipal: 24000, principal: 24000, balance: 24000, interestRate: 2, interestEarned: 480, fromBalance: true, issued: "2026-10-04", due: "2026-12-04", entries: [{date:"2026-11-01",amount:480,type:"interest_payment"}] },
  { id: 5, name: "Business advance", type: "to_self", status: "active", initialPrincipal: 10000, principal: 10000, balance: 7000, interestRate: 0, interestEarned: 0, fromBalance: false, issued: "2026-08-20", entries: [{date:"2026-09-20",amount:3000,type:"principal_payment"}] },
  { id: 6, name: "Taylor Reyes", type: "to_others", status: "active", initialPrincipal: 20000, principal: 20000, balance: 10000, interestRate: 1, interestEarned: 400, fromBalance: false, issued: "2026-06-20", due: "2026-11-20", entries: [{date:"2026-10-20",amount:5000,type:"principal_payment"}] },
  { id: 7, name: "Morgan Lim", type: "to_others", status: "completed", initialPrincipal: 7500, principal: 7500, balance: 0, interestRate: 0, interestEarned: 0, fromBalance: false, issued: "2026-03-12", entries: [{date:"2026-09-12",amount:7500,type:"principal_payment"}] },
  { id: 8, name: "Old personal advance", type: "to_self", status: "archived", initialPrincipal: 5000, principal: 5000, balance: 5000, interestRate: 0, interestEarned: 0, fromBalance: false, issued: "2026-02-01", entries: [] },
  { id: 9, name: "Draft loan entry", type: "to_others", status: "trashed", initialPrincipal: 1500, principal: 1500, balance: 1500, interestRate: 0, interestEarned: 0, fromBalance: false, issued: "2026-10-29", entries: [] },
];

