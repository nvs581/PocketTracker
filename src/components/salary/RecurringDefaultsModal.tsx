"use client";

import { useState, useTransition } from "react";
import {
  createSavingsGoal,
  createSubscriptionDefault,
  deleteSavingsGoal,
  deleteSubscriptionDefault,
  saveSalaryDefaults,
  updateSavingsGoal,
  updateSubscriptionDefault,
} from "@/lib/actions";
import Spinner from "@/components/Spinner";
import type { SubscriptionDefault, SavingsGoal } from "@/generated/prisma/client";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs text-slate-500 dark:text-slate-400 mb-1";

type Settings = {
  freelanceSalaryType: string;
  billsSalaryType: string;
  savingsSalaryType: string;
  freelanceSss: string;
  freelancePhilhealth: string;
  freelancePagibig: string;
  freelanceTaxType: string;
  freelanceTaxAmount: string;
  freelanceTaxDeclaredSalary: string;
  freelancePaymentMethod: string;
};

const GATING_LABEL: Record<string, string> = {
  both: "Both salary types",
  employed: "PH Employer only",
  freelance: "Freelance only",
};

function GatingSelect({ name, defaultValue }: { name: string; defaultValue: string }) {
  return (
    <select name={name} defaultValue={defaultValue} className={inputClass}>
      {Object.entries(GATING_LABEL).map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}

function GatingSettingField({
  name,
  label,
  defaultValue,
}: {
  name: string;
  label: string;
  defaultValue: string;
}) {
  const [pending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      await saveSalaryDefaults(formData);
    });
  }

  return (
    <form
      action={handleSubmit}
      className="rounded-lg bg-slate-50 dark:bg-slate-900/40 p-3 flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Applies auto-allocation to
        </p>
        <p className="text-xs text-slate-400 truncate">{label}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {pending && <Spinner className="h-3 w-3" />}
        <select
          name={name}
          defaultValue={defaultValue}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
          className={inputClass}
        >
          {Object.entries(GATING_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
    </form>
  );
}

function FreelanceSection({ settings }: { settings: Settings }) {
  const [taxType, setTaxType] = useState(settings.freelanceTaxType);
  const [pending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      await saveSalaryDefaults(formData);
    });
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      <div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
          Applies auto-allocation to
        </p>
        <div>
          <label className={labelClass}>Freelance Gov/Tax Section</label>
          <GatingSelect name="freelanceSalaryType" defaultValue={settings.freelanceSalaryType} />
        </div>
      </div>

      <div className="border-t border-slate-200 dark:border-slate-700 pt-4 space-y-3">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Freelance flat contributions
        </p>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelClass}>SSS</label>
            <input
              type="number"
              name="freelanceSss"
              step="0.01"
              defaultValue={settings.freelanceSss}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>PhilHealth</label>
            <input
              type="number"
              name="freelancePhilhealth"
              step="0.01"
              defaultValue={settings.freelancePhilhealth}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Pag-IBIG</label>
            <input
              type="number"
              name="freelancePagibig"
              step="0.01"
              defaultValue={settings.freelancePagibig}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Tax Type</label>
          <select
            name="freelanceTaxType"
            value={taxType}
            onChange={(e) => setTaxType(e.target.value)}
            className={inputClass}
          >
            <option value="8_percent">8% Optional</option>
            <option value="graduated">Graduated</option>
            <option value="fixed">Fixed Amount</option>
          </select>
        </div>

        {taxType === "8_percent" ? (
          <div>
            <label className={labelClass}>Declared Salary (annual)</label>
            <input
              type="number"
              name="freelanceTaxDeclaredSalary"
              step="0.01"
              defaultValue={settings.freelanceTaxDeclaredSalary}
              className={inputClass}
            />
          </div>
        ) : (
          <div>
            <label className={labelClass}>Tax Amount</label>
            <input
              type="number"
              name="freelanceTaxAmount"
              step="0.01"
              defaultValue={settings.freelanceTaxAmount}
              className={inputClass}
            />
          </div>
        )}

        <div>
          <label className={labelClass}>Payment Method</label>
          <select
            name="freelancePaymentMethod"
            defaultValue={settings.freelancePaymentMethod}
            className={inputClass}
          >
            <option value="Physical">Physical</option>
            <option value="Online">Online</option>
          </select>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
        >
          {pending ? "Saving…" : "Save Defaults"}
        </button>
      </div>
    </form>
  );
}

const SUB_CATEGORIES = ["subscription", "electricity", "water", "gas", "internet", "insurance", "other"];

function BillsSection({
  subscriptions,
  billsSalaryType,
}: {
  subscriptions: SubscriptionDefault[];
  billsSalaryType: string;
}) {
  const [adding, setAdding] = useState(false);
  const [category, setCategory] = useState("subscription");
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleAdd(formData: FormData) {
    startTransition(async () => {
      await createSubscriptionDefault(formData);
      setAdding(false);
      setCategory("subscription");
      setOverrideEnabled(false);
    });
  }

  return (
    <div className="space-y-3">
      <GatingSettingField
        name="billsSalaryType"
        label="Bills & Subscriptions"
        defaultValue={billsSalaryType}
      />

      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Recurring bills & subscriptions
        </p>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          {adding ? "Cancel" : "+ Add"}
        </button>
      </div>

      {adding && (
        <form action={handleAdd} className="space-y-2 rounded-lg bg-slate-50 dark:bg-slate-900/40 p-3">
          <div className="grid grid-cols-2 gap-2">
            <input name="name" placeholder="Name" required className={inputClass} />
            <input type="number" name="amount" step="0.01" placeholder="Amount" required className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputClass}
            >
              {SUB_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select name="paymentMethod" defaultValue="Physical" className={inputClass}>
              <option value="Physical">Physical</option>
              <option value="Online">Online</option>
            </select>
          </div>
          {category === "subscription" && (
            <div>
              <label className={labelClass}>Subscribed since</label>
              <input type="date" name="subscribedAt" className={inputClass} />
            </div>
          )}
          <div>
            <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <input
                type="checkbox"
                checked={overrideEnabled}
                onChange={(e) => setOverrideEnabled(e.target.checked)}
              />
              Override allocation rule for this item
            </label>
            {overrideEnabled && (
              <div className="mt-1">
                <GatingSelect name="salaryTypeOverride" defaultValue="both" />
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              {pending && <Spinner className="h-3 w-3" />}
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}

      {subscriptions.length === 0 ? (
        <p className="text-sm text-slate-400">No recurring bills yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {subscriptions.map((s) => (
            <SubscriptionRow key={s.id} sub={s} />
          ))}
        </ul>
      )}
    </div>
  );
}

function SubscriptionRow({ sub: s }: { sub: SubscriptionDefault }) {
  const [overrideEnabled, setOverrideEnabled] = useState(s.salaryTypeOverride != null);
  const [pending, startTransition] = useTransition();
  const [deleting, startDeleteTransition] = useTransition();

  return (
    <li className="rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
      <form
        action={(fd) => startTransition(async () => updateSubscriptionDefault(s.id, fd))}
        className="space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm text-slate-800 dark:text-slate-100 truncate">{s.name}</p>
            <p className="text-xs text-slate-400">
              {s.category}
              {s.salaryTypeOverride && ` · Override: ${GATING_LABEL[s.salaryTypeOverride]}`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="number"
              name="amount"
              step="0.01"
              defaultValue={s.amount}
              className="w-20 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100"
            />
            <input type="hidden" name="paymentMethod" value={s.paymentMethod} />
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-indigo-600 disabled:opacity-60"
            >
              {pending && <Spinner className="h-3 w-3" />}
              Save
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => startDeleteTransition(async () => deleteSubscriptionDefault(s.id))}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-500 disabled:opacity-60"
            >
              {deleting && <Spinner className="h-3 w-3" />}
              {deleting ? "Removing…" : "Remove"}
            </button>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <input
            type="checkbox"
            checked={overrideEnabled}
            onChange={(e) => setOverrideEnabled(e.target.checked)}
          />
          Override allocation rule for this item
        </label>
        {overrideEnabled && (
          <GatingSelect name="salaryTypeOverride" defaultValue={s.salaryTypeOverride ?? "both"} />
        )}
      </form>
    </li>
  );
}

const GOAL_CATEGORIES = ["insurance", "hmo", "emergency", "education", "investment", "other"];

function GoalsSection({
  goals,
  savingsSalaryType,
}: {
  goals: SavingsGoal[];
  savingsSalaryType: string;
}) {
  const [adding, setAdding] = useState(false);
  const [overrideEnabled, setOverrideEnabled] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleAdd(formData: FormData) {
    startTransition(async () => {
      await createSavingsGoal(formData);
      setAdding(false);
      setOverrideEnabled(false);
    });
  }

  return (
    <div className="space-y-3">
      <GatingSettingField
        name="savingsSalaryType"
        label="Savings Goals"
        defaultValue={savingsSalaryType}
      />

      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Savings goals</p>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          {adding ? "Cancel" : "+ Add"}
        </button>
      </div>

      {adding && (
        <form action={handleAdd} className="space-y-2 rounded-lg bg-slate-50 dark:bg-slate-900/40 p-3">
          <div className="grid grid-cols-2 gap-2">
            <input name="name" placeholder="Name" required className={inputClass} />
            <input type="number" name="amount" step="0.01" placeholder="Amount" required className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select name="category" defaultValue="other" className={inputClass}>
              {GOAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select name="paymentMethod" defaultValue="Physical" className={inputClass}>
              <option value="Physical">Physical</option>
              <option value="Online">Online</option>
            </select>
          </div>
          <div>
            <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <input
                type="checkbox"
                checked={overrideEnabled}
                onChange={(e) => setOverrideEnabled(e.target.checked)}
              />
              Override allocation rule for this item
            </label>
            {overrideEnabled && (
              <div className="mt-1">
                <GatingSelect name="salaryTypeOverride" defaultValue="both" />
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              {pending && <Spinner className="h-3 w-3" />}
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}

      {goals.length === 0 ? (
        <p className="text-sm text-slate-400">No savings goals yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {goals.map((g) => (
            <GoalRow key={g.id} goal={g} />
          ))}
        </ul>
      )}
    </div>
  );
}

function GoalRow({ goal: g }: { goal: SavingsGoal }) {
  const [overrideEnabled, setOverrideEnabled] = useState(g.salaryTypeOverride != null);
  const [pending, startTransition] = useTransition();
  const [deleting, startDeleteTransition] = useTransition();

  return (
    <li className="rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
      <form
        action={(fd) => startTransition(async () => updateSavingsGoal(g.id, fd))}
        className="space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm text-slate-800 dark:text-slate-100 truncate">{g.name}</p>
            <p className="text-xs text-slate-400">
              {g.category}
              {g.salaryTypeOverride && ` · Override: ${GATING_LABEL[g.salaryTypeOverride]}`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="number"
              name="amount"
              step="0.01"
              defaultValue={g.amount}
              className="w-20 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-1.5 py-1 text-xs text-slate-900 dark:text-slate-100"
            />
            <input type="hidden" name="paymentMethod" value={g.paymentMethod} />
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-indigo-600 disabled:opacity-60"
            >
              {pending && <Spinner className="h-3 w-3" />}
              Save
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => startDeleteTransition(async () => deleteSavingsGoal(g.id))}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-500 disabled:opacity-60"
            >
              {deleting && <Spinner className="h-3 w-3" />}
              {deleting ? "Removing…" : "Remove"}
            </button>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <input
            type="checkbox"
            checked={overrideEnabled}
            onChange={(e) => setOverrideEnabled(e.target.checked)}
          />
          Override allocation rule for this item
        </label>
        {overrideEnabled && (
          <GatingSelect name="salaryTypeOverride" defaultValue={g.salaryTypeOverride ?? "both"} />
        )}
      </form>
    </li>
  );
}

export default function RecurringDefaultsModal({
  settings,
  subscriptions,
  goals,
  onClose,
}: {
  settings: Settings;
  subscriptions: SubscriptionDefault[];
  goals: SavingsGoal[];
  onClose: () => void;
}) {
  const [section, setSection] = useState<"freelance" | "bills" | "goals">("freelance");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Recurring Defaults</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="flex gap-1 mb-4 border-b border-slate-200 dark:border-slate-700">
          {(
            [
              ["freelance", "Freelance"],
              ["bills", "Bills"],
              ["goals", "Savings Goals"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSection(key)}
              className={`px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-colors ${
                section === key
                  ? "border-indigo-500 text-indigo-600 dark:text-indigo-400"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {section === "freelance" && <FreelanceSection settings={settings} />}
        {section === "bills" && (
          <BillsSection subscriptions={subscriptions} billsSalaryType={settings.billsSalaryType} />
        )}
        {section === "goals" && (
          <GoalsSection goals={goals} savingsSalaryType={settings.savingsSalaryType} />
        )}
      </div>
    </div>
  );
}
