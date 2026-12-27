"use client";

import { useState, type FormEvent } from "react";
import { useV2Dialog } from "./V2DialogProvider";
import {
  budgetCategoryAmount, budgetTotal, normalizedBudgetSource,
  type BudgetAction, type BudgetSource,
} from "@/lib/v2-budget-parity";

const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const formValue = (form: HTMLFormElement, field: string) =>
  String(new FormData(form).get(field) ?? "").trim();

/** Retains the approved V2 panels while exposing all original Budget Tracker fields. */
export default function BudgetSourceEditor({
  source, onAction,
}: {
  source: BudgetSource;
  onAction: (action: BudgetAction) => boolean | Promise<boolean>;
}) {
  const { confirm: askConfirmation } = useV2Dialog();
  const item = normalizedBudgetSource(source);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [addSplit, setAddSplit] = useState(false);
  const [addCategory, setAddCategory] = useState(false);

  async function dispatch(action: BudgetAction) {
    if (pending) return false;
    setPending(true);
    setError("");
    try {
      const ok = await onAction(action);
      if (!ok) setError("The update was not confirmed. Check the message above and reload before retrying.");
      return ok;
    } catch (err) {
      setError(err instanceof Error ? err.message : "The budget update failed.");
      return false;
    } finally {
      setPending(false);
    }
  }

  const textOk = (value: string) => value.length > 0 && value.length <= 120;
  const amountOk = (value: number) => Number.isFinite(value) && value >= 0;
  const saveSplit = (event: FormEvent<HTMLFormElement>, splitId?: number) => {
    event.preventDefault();
    const label = formValue(event.currentTarget, "label");
    const amount = Number(formValue(event.currentTarget, "amount"));
    if (!textOk(label) || !amountOk(amount)) { setError("Enter a split name and nonnegative amount."); return; }
    void dispatch(splitId === undefined
      ? { action: "budget-split-create", sourceId: item.id, label, amount }
      : { action: "budget-split-update", splitId, label, amount }).then((ok) => {
      if (ok && splitId === undefined) setAddSplit(false);
    });
  };
  const saveCategory = (event: FormEvent<HTMLFormElement>, categoryId?: number) => {
    event.preventDefault();
    const name = formValue(event.currentTarget, "name");
    const mode = formValue(event.currentTarget, "mode") as "percent" | "fixed";
    const value = Number(formValue(event.currentTarget, "value"));
    const cutoffSplitCount = Number(formValue(event.currentTarget, "cutoffSplitCount"));
    if (!textOk(name) || !["fixed", "percent"].includes(mode) ||
        !amountOk(value) || !Number.isSafeInteger(cutoffSplitCount) || cutoffSplitCount < 0) {
      setError("Enter a valid category name, mode, value and cutoff count."); return;
    }
    void dispatch(categoryId === undefined
      ? { action: "budget-category-create", sourceId: item.id, name, mode, value, cutoffSplitCount }
      : { action: "budget-category-update", categoryId, name, mode, value, cutoffSplitCount }).then((ok) => {
      if (ok && categoryId === undefined) setAddCategory(false);
    });
  };

  return <details className="salary-panel" style={{ marginTop: 12, padding: 16 }}>
    <summary style={{ cursor: "pointer", fontWeight: 600 }}>
      Manage {item.name} · {item.splits!.length} income splits · {item.categories!.length} categories
    </summary>
    <p className="salary-hint">Original Budget Tracker: edit multiple income cutoffs and arbitrary percentage or fixed categories. Existing amounts and names are preserved.</p>
    {error && <p role="alert" className="salary-hint">{error}</p>}
    <form className="salary-form-grid" onSubmit={(event) => {
      event.preventDefault();
      const name = formValue(event.currentTarget, "name");
      if (!textOk(name)) { setError("Enter a source name."); return; }
      void dispatch({ action: "budget-source-rename", sourceId: item.id, name });
    }}>
      <label>Income source name<input name="name" key={item.name} defaultValue={item.name} required maxLength={120} /></label>
      <button type="submit" className="salary-secondary" disabled={pending}>Rename source</button>
    </form>

    <div className="salary-section-heading"><h3>Income splits · {peso.format(budgetTotal(item))}</h3>
      <button type="button" className="salary-secondary" onClick={() => setAddSplit((current) => !current)}>+ Add split</button>
    </div>
    {item.splits!.map((split) => <form key={split.id} className="salary-form-grid" onSubmit={(event) => saveSplit(event, split.id)}>
      <label>Split<input key={split.label} name="label" required maxLength={120} defaultValue={split.label} /></label>
      <label>Amount (₱)<input key={split.amount} name="amount" type="number" min="0" step="0.01" required defaultValue={split.amount} /></label>
      <div className="salary-dialog-actions"><button type="submit" className="salary-secondary" disabled={pending}>Save</button>
        <button type="button" className="salary-secondary" disabled={pending} onClick={async () => {
          if (await askConfirmation("Remove this budget income split?")) void dispatch({ action: "budget-split-delete", splitId: split.id });
        }}>Remove</button>
      </div>
    </form>)}
    {addSplit && <form className="salary-form-grid" onSubmit={(event) => saveSplit(event)}>
      <label>New split name<input name="label" maxLength={120} required /></label>
      <label>Amount (₱)<input name="amount" type="number" min="0" step="0.01" required /></label>
      <button type="submit" className="salary-primary" disabled={pending}>Add split</button>
    </form>}

    <div className="salary-section-heading"><h3>Custom budget categories</h3>
      <button type="button" className="salary-secondary" onClick={() => setAddCategory((current) => !current)}>+ Add category</button>
    </div>
    {item.categories!.map((category) => <form key={category.id} className="salary-form-grid" onSubmit={(event) => saveCategory(event, category.id)}>
      <label>Category name<input key={category.name} name="name" maxLength={120} required defaultValue={category.name} /></label>
      <label>Method<select key={category.mode} name="mode" defaultValue={category.mode}><option value="percent">Percent (%)</option><option value="fixed">Fixed (₱)</option></select></label>
      <label>Value<input key={category.value} name="value" type="number" min="0" step="0.01" required defaultValue={category.value}/></label>
      <label>Cutoff split count<input key={category.cutoffSplitCount} name="cutoffSplitCount" type="number" min="0" max="100" step="1" required defaultValue={category.cutoffSplitCount}/></label>
      <div className="salary-dialog-actions">
        <strong>{peso.format(budgetCategoryAmount(item, category))}</strong>
        <button type="submit" className="salary-secondary" disabled={pending}>Save</button>
        <button type="button" className="salary-secondary" disabled={pending} onClick={async () => {
          if (await askConfirmation("Remove this budget category?")) void dispatch({ action: "budget-category-delete", categoryId: category.id });
        }}>Remove</button>
      </div>
    </form>)}
    {addCategory && <form className="salary-form-grid" onSubmit={(event) => saveCategory(event)}>
      <label>New category name<input name="name" maxLength={120} required /></label>
      <label>Method<select name="mode"><option value="percent">Percent (%)</option><option value="fixed">Fixed (₱)</option></select></label>
      <label>Value<input name="value" min="0" step="0.01" type="number" required /></label>
      <label>Cutoff split count<input name="cutoffSplitCount" type="number" min="0" max="100" step="1" defaultValue={0} required /></label>
      <button type="submit" className="salary-primary" disabled={pending}>Add category</button>
    </form>}
  </details>;
}
