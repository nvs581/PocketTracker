"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { usePagination, V3Pagination } from "./V3Pagination";
import InfoTip from "./InfoTip";
import { useV2Dialog } from "./V2DialogProvider";
import { mutationRequestBody, type PendingMutation } from "@/lib/v2-mutation-client";
import { EmptyState, LoadingSkeleton, FieldError } from "./V2UiStates";
import {
  ELECTRICITY_DEMO_KEY, calculatePeriod, correctElectricityReceipt, createElectricitySampleProperties, latestReading, php, readElectricity, reconcileElectricityPeriod,
  saveElectricity, type BillingMode, type ElectricityPeriod, type ElectricityProperty,
  type PaymentStatus, type PeriodStatus,
} from "./electricity-demo-data";
import "./electricity-demo.css";

type TenantDraft = { key: string; name: string; starting: string };
type Editor = "property" | "edit-property" | "period" | "edit-period" | null;
const newTenant = (name = ""): TenantDraft => ({ key: crypto.randomUUID(), name, starting: "" });
const moneyValue = (value: string) => Number(value);
const monthNow = () => new Date().toLocaleDateString("en-CA").slice(0, 7);
const modeLabel = (mode: BillingMode) => mode === "MAIN_TENANT_RESIDUAL"
  ? "Main meter pays remainder" : "Shared proportional loss";
const readableMonth = (month: string) =>
  new Date(month + "-01T12:00:00").toLocaleDateString("en-PH", { month: "long", year: "numeric" });

export default function ElectricityDemo({ addSignal, staging = false }: { addSignal: number; staging?: boolean }) {
  const { confirm: askConfirmation, prompt: askInput } = useV2Dialog();
  const [properties, setProperties] = useState<ElectricityProperty[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState<PeriodStatus>("active");
  const [propertyTab, setPropertyTab] = useState<PeriodStatus>("active");
  const [editor, setEditor] = useState<Editor>(null);
  const [draftName, setDraftName] = useState("");
  const [mode, setMode] = useState<BillingMode>("MAIN_TENANT_RESIDUAL");
  const [tenants, setTenants] = useState<TenantDraft[]>([]);
  const [mainIndex, setMainIndex] = useState(0);
  const [month, setMonth] = useState(monthNow);
  const [editingPeriodId, setEditingPeriodId] = useState<string | null>(null);
  const [receiptPaymentMethod, setReceiptPaymentMethod] = useState<"" | "Physical" | "Online">("");
  const [receiptProvider, setReceiptProvider] = useState("GCash");
  const [bill, setBill] = useState("");
  const [kwh, setKwh] = useState("");
  const [readings, setReadings] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");
  const [showValidation, setShowValidation] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const pendingMutation = useRef<PendingMutation | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<{ properties: string[]; propertyCount: number; rowCount: number } | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const apiUrl = "/api/v2/staging/electricity";

  useEffect(() => {
    if (!staging) return;
    const controller = new AbortController();
    async function loadStaging() {
      try {
        const response = await fetch(apiUrl, { cache: "no-store", credentials: "same-origin", signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load Electricity data.");
        if (controller.signal.aborted) return;
        const next = result.properties as ElectricityProperty[];
        setProperties(next);
        setSelectedId(next.find((p) => p.status === "active")?.id ?? null);
        setLoadFailed(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadFailed(true);
        setMessage(error instanceof Error ? error.message : "Could not load Electricity data.");
      } finally {
        if (!controller.signal.aborted) setLoaded(true);
      }
    }
    void loadStaging();
    return () => controller.abort();
  }, [staging]);

  async function saveStaging(action: object): Promise<ElectricityProperty[] | null> {
    if (pending) return null;
    setPending(true);
    setMessage("");
    setSuccess("");
    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: mutationRequestBody(action, pendingMutation),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Save failed.");
      pendingMutation.current = null;
      const next = result.properties as ElectricityProperty[];
      setProperties(next);
      setLoadFailed(false);
      setSuccess("Saved to your account.");
      return next;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Save failed. Reload before retrying.");
      return null;
    } finally {
      setPending(false);
    }
  }


  useEffect(() => {
    if (staging) return;
    const timer = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(ELECTRICITY_DEMO_KEY);
        // Only seed brand-new browsers. Existing data, including an empty saved list,
        // is never replaced without an explicit user action.
        const saved = raw === null ? createElectricitySampleProperties() : readElectricity(raw);
        if (raw === null) saveElectricity(localStorage, saved);
        setProperties(saved);
        setSelectedId(saved.find((item) => (item.status ?? "active") === "active")?.id ?? null);
      } catch {
        setMessage("Saved Electricity data could not be read. Nothing has been overwritten.");
      }
      setLoaded(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [staging]);
  useEffect(() => {
    if (addSignal === 0) return;
    const timer = window.setTimeout(() => startProperty(), 0);
    return () => window.clearTimeout(timer);
  }, [addSignal]);

  const visibleProperties = properties.filter((item) => propertyTab === "bin" ? (item.status === "bin" || item.status === "archive") : (item.status ?? "active") === "active");
  const selected = visibleProperties.find((item) => item.id === selectedId) ?? visibleProperties[0] ?? null;
  const periodList = selected?.periods.filter((period) => statusTab === "bin" ? (period.status === "bin" || period.status === "archive") : period.status === "active")
    .sort((a, b) => b.month.localeCompare(a.month)) ?? [];
  const periodPage = usePagination(periodList, 5);
  const totalUnpaid = properties.filter((property) => (property.status ?? "active") === "active").reduce((total, property) =>
    total + property.periods.filter((period) => period.status === "active")
      .flatMap((period) => period.lines)
      .filter((line) => line.paymentStatus !== "PAID")
      .reduce((sum, line) => sum + line.amountCentavos, 0), 0);

  function save(next: ElectricityProperty[]): boolean {
    try {
      saveElectricity(localStorage, next);
      setProperties(next);
      setMessage("");
      setSuccess("Saved to this browser preview. No database synchronization is configured.");
      return true;
    } catch {
      setSuccess("");
      setMessage("Changes were not saved. Check browser storage and try again.");
      return false;
    }
  }
  function loadMissingSamples() {
    const additions = createElectricitySampleProperties().filter(
      (sample) => !properties.some((property) => property.id === sample.id)
    );
    if (additions.length === 0) {
      setMessage("All fictional demo properties are already present. Your existing records were not changed.");
      return;
    }
    if (save([...properties, ...additions])) {
      setPropertyTab("active");
      setStatusTab("active");
      setSelectedId(additions.find((item) => item.status === "active")?.id ?? null);
      setMessage(additions.length + " fictional demo properties added. Existing records were preserved.");
    }
  }
  function mutateProperty(id: string, callback: (item: ElectricityProperty) => ElectricityProperty): boolean {
    return save(properties.map((item) => item.id === id ? callback(item) : item));
  }
  async function importBackup(confirmed: boolean) {
    if (!staging || !importFile || importBusy) return;
    setImportBusy(true);
    setMessage("");
    setSuccess("");
    try {
      const body = new FormData();
      body.set("file", importFile);
      if (confirmed) body.set("confirm", "true");
      const response = await fetch("/api/v2/staging/electricity/import", {
        method: "POST", credentials: "same-origin", body,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not import the backup.");
      if (!confirmed) {
        setImportPreview(result.preview);
      } else {
        const fresh = await fetch(apiUrl, { cache: "no-store", credentials: "same-origin" });
        if (!fresh.ok) throw new Error("Imported, but could not reload the property list.");
        const data = await fresh.json();
        setProperties(data.properties as ElectricityProperty[]);
        setImportWarnings(result.warnings ?? []);
        setImportOpen(false);
        setImportPreview(null);
        setImportFile(null);
        setSuccess("Imported " + result.imported.properties + " properties.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Backup import failed.");
    } finally {
      setImportBusy(false);
    }
  }

  function startProperty() {
    setShowValidation(false);
    setDraftName("");
    setMode("MAIN_TENANT_RESIDUAL");
    setTenants([newTenant(), newTenant()]);
    setMainIndex(0);
    setMessage("");
    setEditor("property");
  }
  function startPeriod() {
    if (!selected) return;
    setShowValidation(false);
    setMonth(monthNow());
    setEditingPeriodId(null);
    setReceiptPaymentMethod("");
    setReceiptProvider("GCash");
    setBill("");
    setKwh("");
    setReadings({});
    setNotes("");
    setMessage("");
    setEditor("period");
  }
  function startEditPeriod(period: ElectricityPeriod) {
    setShowValidation(false);
    setEditingPeriodId(period.id);
    setMonth(period.month);
    setBill(String(period.totalBillCentavos / 100));
    setKwh(String(period.totalKwh));
    setReadings(Object.fromEntries(Object.entries(period.readings).map(([id, val]) => [id, String(val)])));
    setReceiptPaymentMethod(period.paymentMethod ?? "");
    setReceiptProvider(period.onlineProvider || "GCash");
    setMessage("");
    setEditor("edit-period");
  }

  async function correctStartingReading(tenantId: string, name: string, current: number | null) {
    if (!selected) return;
    const entered = await askInput("Correct starting reading for " + name + " (kWh)", String(current ?? 0), { title: "Correct starting reading", label: "Starting reading (kWh)" });
    if (entered === null) return;
    const value = Number(entered);
    if (!entered.trim() || !Number.isFinite(value) || value < 0) {
      setMessage("Enter a nonnegative starting meter reading."); return;
    }
    if (!await askConfirmation("Update this tenant's starting baseline? Saved billing totals and meter readings will not be recalculated.")) return;
    if (staging) {
      await saveStaging({ action: "correct-starting-reading", propertyId: selected.id, tenantId,
        startingReading: value });
    } else {
      mutateProperty(selected.id, (property) => ({
        ...property, tenants: property.tenants.map((tenant) =>
          tenant.id === tenantId ? { ...tenant, startingReading: value } : tenant),
      }));
    }
  }

  async function editPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !editingPeriodId) return;
    try {
      const parsedReadings: Record<string, number> = {};
      for (const tenant of selected.tenants.filter((t) => !t.isMainMeterHolder)) {
        const val = Number(readings[tenant.id]);
        if (!Number.isFinite(val) || val < 0) {
          setMessage(`Enter a valid kWh reading for ${tenant.name}.`);
          return;
        }
        parsedReadings[tenant.id] = val;
      }
      const update = {
        totalBillPhp: moneyValue(bill), totalKwh: moneyValue(kwh),
        paymentMethod: receiptPaymentMethod, onlineProvider: receiptProvider,
        readings: parsedReadings,
      };
      const corrected = correctElectricityReceipt(selected, editingPeriodId, update);
      const saved = staging
        ? await saveStaging({ action: "edit-period", propertyId: selected.id, periodId: editingPeriodId, ...update })
        : mutateProperty(selected.id, (property) => ({
          ...property, periods: property.periods.map((period) =>
            period.id === editingPeriodId ? { ...corrected, readings: parsedReadings } : period),
        }));
      if (saved) setEditor(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not correct this receipt.");
    }
  }

  function updateTenant(index: number, patch: Partial<TenantDraft>) {
    setTenants((list) => list.map((item, i) => i === index ? { ...item, ...patch } : item));
  }
  async function addProperty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowValidation(true);
    const name = draftName.trim();
    if (!name || tenants.length < 2 || tenants.some((tenant) => !tenant.name.trim()) ||
      new Set(tenants.map((tenant) => tenant.name.trim().toLowerCase())).size !== tenants.length) {
      setMessage("Use a property name and at least two tenants with distinct names.");
      return;
    }
    const property: ElectricityProperty = {
      id: crypto.randomUUID(), name, strategy: mode, periods: [],
      tenants: tenants.map((tenant, index) => ({
        id: crypto.randomUUID(), name: tenant.name.trim(),
        isMainMeterHolder: mode === "MAIN_TENANT_RESIDUAL" && index === mainIndex,
        startingReading: mode === "MAIN_TENANT_RESIDUAL" && index === mainIndex
          ? null : moneyValue(tenant.starting),
      })),
    };
    if (property.tenants.some((tenant) => !tenant.isMainMeterHolder &&
      (!Number.isFinite(tenant.startingReading) || (tenant.startingReading ?? -1) < 0 || tenant.startingReading === null))) {
      setMessage("Starting meter readings must be valid nonnegative numbers.");
      return;
    }
    if (staging) {
      const next = await saveStaging({ action: "create-property", property });
      if (!next) return;
      setSelectedId(next.at(-1)?.id ?? null);
      setPropertyTab("active");
      setStatusTab("active");
      setEditor(null);
    } else if (save([...properties, property])) {
      setSelectedId(property.id);
      setPropertyTab("active");
      setStatusTab("active");
      setEditor(null);
    }
  }
  function startEditProperty() {
    if (!selected) return;
    setShowValidation(false);
    setDraftName(selected.name);
    setMode(selected.strategy);
    setTenants(selected.tenants.map((tenant) => ({
      key: tenant.id, name: tenant.name, starting: String(tenant.startingReading ?? ""),
    })));
    setMainIndex(Math.max(0, selected.tenants.findIndex((tenant) => tenant.isMainMeterHolder)));
    setMessage("");
    setEditor("edit-property");
  }
  async function editProperty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowValidation(true);
    if (!selected || !draftName.trim() || tenants.some((tenant) => !tenant.name.trim()) ||
      new Set(tenants.map((tenant) => tenant.name.trim().toLowerCase())).size !== tenants.length) {
      setMessage("Enter a property name and distinct tenant names.");
      return;
    }
    if (selected.periods.length > 0 && (selected.strategy !== mode ||
      tenants.length !== selected.tenants.length ||
      tenants.some((tenant, index) => tenant.key !== selected.tenants[index].id))) {
      setMessage("Billing method and tenant membership cannot be changed after bills have been saved.");
      return;
    }
    const next: ElectricityProperty = {
      ...selected, name: draftName.trim(), strategy: mode,
      tenants: tenants.map((tenant, index) => ({
        id: tenant.key, name: tenant.name.trim(),
        isMainMeterHolder: mode === "MAIN_TENANT_RESIDUAL" && mainIndex === index,
        startingReading: mode === "MAIN_TENANT_RESIDUAL" && mainIndex === index
          ? null : Number(tenant.starting),
      })),
    };
    if (next.tenants.some((tenant) => !tenant.isMainMeterHolder &&
      (tenant.startingReading === null || !Number.isFinite(tenant.startingReading) || tenant.startingReading < 0))) {
      setMessage("Starting readings must be valid nonnegative numbers.");
      return;
    }
    if (staging) {
      if (await saveStaging({ action: "edit-property", property: next })) setEditor(null);
    } else if (save(properties.map((property) => property.id === selected.id ? next : property))) {
      setEditor(null);
    }
  }
  async function setPropertyStatus(status: PeriodStatus) {
    if (!selected) return;
    if (status === "bin" && !await askConfirmation("Move this property and its billing history to the Bin?")) return;
    const saved = staging
      ? Boolean(await saveStaging({ action: "property-status", propertyId: selected.id, status }))
      : mutateProperty(selected.id, (property) => ({ ...property, status }));
    if (saved) {
      setSelectedId(null);
      setPropertyTab(status);
    }
  }
  async function deleteProperty() {
    if (!selected || !await askConfirmation(staging
      ? "Permanently delete this property and ALL of its billing history? This cannot be undone."
      : "Permanently delete this property and every billing period in the browser preview?")) return;
    const deleted = staging
      ? Boolean(await saveStaging({ action: "property-delete", propertyId: selected.id }))
      : save(properties.filter((property) => property.id !== selected.id));
    if (deleted) setSelectedId(null);
  }

  async function addPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setShowValidation(true);
    if (!selected) return;
    try {
      const period = calculatePeriod(selected, {
        id: crypto.randomUUID(), month, totalBillPhp: moneyValue(bill), totalKwh: moneyValue(kwh),
        readings: Object.fromEntries(Object.entries(readings).map(([key, value]) => [key, Number(value)])),
        notes, paymentMethod: receiptPaymentMethod, onlineProvider: receiptProvider,
      });
      const saved = staging
        ? await saveStaging({
            action: "create-period", propertyId: selected.id, month,
            totalBillPhp: moneyValue(bill), totalKwh: moneyValue(kwh),
            readings: period.readings, notes, paymentMethod: receiptPaymentMethod, onlineProvider: receiptProvider,
          })
        : save(properties.map((item) => item.id === selected.id
            ? { ...item, periods: [...item.periods, period] } : item));
      if (saved) {
        setStatusTab("active");
        setEditor(null);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to calculate this billing period.");
    }
  }
  async function setPeriodStatus(periodId: string, status: PeriodStatus) {
    if (!selected) return;
    const prompt = status === "bin" ? "Move this billing month to the Bin?" : null;
    if (prompt && !await askConfirmation(prompt)) return;
    if (staging) {
      await saveStaging({ action: "period-status", propertyId: selected.id, periodId, status });
    } else {
      mutateProperty(selected.id, (property) => ({
        ...property,
        periods: property.periods.map((period) => period.id === periodId ? { ...period, status } : period),
      }));
    }
  }
  async function deletePeriod(periodId: string) {
    if (!selected || !await askConfirmation(staging
      ? "Permanently remove this billing period? This cannot be undone."
      : "Permanently remove this billing period from the browser preview? This cannot be undone.")) return;
    if (staging) {
      await saveStaging({ action: "period-delete", propertyId: selected.id, periodId });
    } else {
      mutateProperty(selected.id, (property) => ({
        ...property, periods: property.periods.filter((period) => period.id !== periodId),
      }));
    }
  }
  async function setPayment(periodId: string, tenantId: string, paymentStatus: PaymentStatus) {
    if (!selected) return;
    if (staging) {
      await saveStaging({ action: "payment-status", propertyId: selected.id, periodId, tenantId, status: paymentStatus });
    } else {
      mutateProperty(selected.id, (property) => ({
        ...property,
        periods: property.periods.map((period) => period.id === periodId ? {
          ...period,
          lines: period.lines.map((line) => line.tenantId === tenantId ? { ...line, paymentStatus } : line),
        } : period),
      }));
    }
  }
  const getTenant = (id: string) => selected?.tenants.find((tenant) => tenant.id === id)?.name ?? "Tenant";
  const propertyNameError = showValidation && !draftName.trim() ? "Enter a property name." : undefined;
  const tenantNameError = (tenant: TenantDraft) => {
    if (!showValidation) return undefined;
    if (!tenant.name.trim()) return "Enter a tenant name.";
    return tenants.filter((item) => item.name.trim().toLowerCase() === tenant.name.trim().toLowerCase()).length > 1
      ? "Use a unique name for each tenant." : undefined;
  };
  const startingError = (tenant: TenantDraft, index: number) => {
    if (!showValidation || (mode === "MAIN_TENANT_RESIDUAL" && mainIndex === index)) return undefined;
    if (!tenant.starting.trim()) return "Enter the starting meter reading.";
    return !Number.isFinite(Number(tenant.starting)) || Number(tenant.starting) < 0
      ? "The starting reading must be zero or greater." : undefined;
  };
  const amountError = (value: string, label: string) => showValidation && (!value.trim() || !Number.isFinite(Number(value)) || Number(value) <= 0)
    ? "Enter a " + label + " greater than zero." : undefined;
  const readingError = (tenantId: string) => {
    if (!showValidation || !selected) return undefined;
    const raw = readings[tenantId] ?? "";
    if (!raw.trim()) return "Enter the current meter reading.";
    const current = Number(raw);
    const previous = latestReading(selected, tenantId);
    return !Number.isFinite(current) || current < 0 || (previous !== null && current < previous)
      ? "Enter a reading at least " + (previous ?? 0) + " kWh." : undefined;
  };

  return <div className="electricity-demo">
    {message && <div className="elec-message" role="alert">{message}<button onClick={() => setMessage("")}>Dismiss</button></div>}
    {success && <div className="elec-message" role="status">{success}<button type="button" onClick={() => setSuccess("")}>Dismiss</button></div>}
    <div className="elec-summary">
      <div className="buta-panel elec-stat"><span>Properties</span><strong>{properties.filter((p) => (p.status ?? "active") === "active").length}</strong><small>{staging ? "Active properties" : "Active properties in this browser"}</small></div>
      <div className="buta-panel elec-stat"><span>Active billing months</span><strong>{properties.filter((p) => (p.status ?? "active") === "active").reduce((n, property) => n + property.periods.filter((p) => p.status === "active").length, 0)}</strong><small>Across all properties</small></div>
      <div className="buta-panel elec-stat"><span>Not fully paid</span><strong>{php(totalUnpaid)}</strong><small>Includes partial and unpaid bills</small></div>
    </div>
    <div className="buta-panel elec-content">
      <div className="elec-title-row"><div><h2>Property billing <InfoTip label="About electricity billing" text="Create a property, choose how its tenants share electricity, then enter a new monthly receipt and cumulative submeter readings. The bill is divided using the selected method." /></h2><p>{staging ? "V2 staging database • authenticated account • no production writes" : "Two billing methods • fictional preview data only • no production database"}</p></div><div className="elec-period-actions">{!staging && <button className="elec-secondary" type="button" onClick={loadMissingSamples}>Load missing demo properties</button>}<button className="buta-primary-btn" type="button" disabled={pending || (staging && loadFailed)} onClick={startProperty}>+ New property</button></div></div>
      {!loaded ? <LoadingSkeleton label={staging ? "Loading Electricity records" : "Loading electricity records from this browser"} /> : staging && loadFailed ? <EmptyState title="Unable to load Electricity" description="Your records could not be loaded. Check your connection or sign in again, then refresh this page." /> : properties.length === 0 ? <div className="elec-empty"><strong>No properties yet</strong><p>Create a property with at least two tenants to start recording bills.</p><button className="elec-secondary" onClick={startProperty}>Create first property</button></div> : <>
        <div className="elec-filter elec-property-filters">{(["active", "bin"] as const).map((tab) =>
          <button type="button" key={tab} aria-pressed={propertyTab === tab} className={propertyTab === tab ? "active" : ""}
            onClick={() => { setPropertyTab(tab); setSelectedId(null); setStatusTab("active"); }}>
            {tab === "active" ? "Active" : "Bin"} ({properties.filter((p) => tab === "bin" ? (p.status === "bin" || p.status === "archive") : (p.status ?? "active") === "active").length})
          </button>)}</div>
        {visibleProperties.length === 0 && <EmptyState title={"No " + propertyTab + " properties"} description={propertyTab === "active" ? "There are no active properties. Restore one from Archive or Bin, or create a new property." : "Properties appear here after you move them to " + (propertyTab === "archive" ? "Archive" : "Bin") + "."} action={propertyTab === "active" ? { label: "Create property", onClick: startProperty } : undefined} />}
        {staging && <div className="elec-period-actions">
          <a className="elec-secondary" href="/api/v2/staging/electricity/export">Export XLSX backup</a>
          <button type="button" className="elec-secondary" onClick={() => { setImportOpen(true); setImportPreview(null); }}>Import XLSX backup</button>
        </div>}
        {staging && importWarnings.length > 0 && <p className="elec-muted" role="status">Import recalculation warnings: {importWarnings.slice(0, 5).join("; ")}</p>}
        <div className="elec-property-tabs" aria-label="Select property">{visibleProperties.map((property) => <button key={property.id} type="button" className={selectedId === property.id ? "active" : ""} aria-pressed={selectedId === property.id} onClick={() => { setSelectedId(property.id); setStatusTab("active"); }}>{property.name}</button>)}</div>
        {selected && <>
          <div className="elec-property-detail"><div><h3>{selected.name}</h3><p>{modeLabel(selected.strategy)} · {selected.tenants.length} tenants</p></div>
            <div className="elec-period-actions">
              {propertyTab === "active" && <><button className="elec-primary" onClick={startPeriod}>+ New billing period</button><button className="elec-secondary" onClick={startEditProperty}>Edit property</button><button className="elec-secondary" onClick={() => setPropertyStatus("bin")}>Move to Bin</button></>}
              {propertyTab !== "active" && <button className="elec-secondary" onClick={() => setPropertyStatus("active")}>Restore property</button>}
              {propertyTab === "bin" && <button className="elec-secondary elec-danger" disabled={pending} onClick={() => void deleteProperty()}>Delete permanently</button>}
            </div></div>
          <div className="elec-tenant-list">{selected.tenants.map((tenant) => <div className="elec-tenant" key={tenant.id}><strong>{tenant.name}</strong><small>{tenant.isMainMeterHolder ? "Main meter holder" : "Latest reading: " + latestReading(selected, tenant.id) + " kWh"}</small>{!tenant.isMainMeterHolder && propertyTab === "active" && <button type="button" className="elec-secondary" disabled={pending} onClick={() => void correctStartingReading(tenant.id, tenant.name, tenant.startingReading)}>Correct starting kWh</button>}</div>)}</div>
          <div className="elec-history-head"><h3>Billing history</h3><div className="elec-filter">{(["active", "bin"] as const).map((key) => <button key={key} className={statusTab === key ? "active" : ""} aria-pressed={statusTab === key} onClick={() => setStatusTab(key)}>{key === "bin" ? "Bin" : "Active"} ({selected.periods.filter((p) => key === "bin" ? (p.status === "bin" || p.status === "archive") : p.status === "active").length})</button>)}</div></div>
          {periodList.length === 0 ? <EmptyState title={"No " + statusTab + " billing periods"} description={statusTab === "active" ? "Add a billing period to this property to see usage, adjustments and receipt reconciliation." : "Billing periods moved to this section will appear here."} action={statusTab === "active" && propertyTab === "active" ? { label: "Add billing period", onClick: startPeriod } : undefined} /> :
            <><div className="elec-period-list">{periodPage.pageItems.map((period: ElectricityPeriod) => {
              const reconciliation = reconcileElectricityPeriod(period);
              const shared = selected.strategy === "SHARED_LOSS_SPLIT";
              return <details className="elec-period" key={period.id}>
                <summary><span><strong>{readableMonth(period.month)}</strong><small>{period.totalKwh} kWh · {period.lines.filter((line) => line.paymentStatus === "PAID").length}/{period.lines.length} paid</small></span><strong>{php(period.totalBillCentavos)}</strong></summary>
                <div className="elec-period-body">
                  <p className="elec-muted">{period.notes || "No notes added."} · Payment method: {period.paymentMethod || "Not set"}{period.paymentMethod === "Online" && period.onlineProvider ? " (" + period.onlineProvider + ")" : ""}</p>
                  <div className="elec-bill-table-wrap">
                    <table className="elec-bill-table">
                      <thead><tr>
                        <th>Tenant</th>
                        {shared ? <><th>Original kWh</th><th>Bill before adjustment</th><th>kWh added (loss)</th><th>Actual kWh share</th><th>Final bill</th></>
                          : <><th>Usage</th><th>Loss share</th><th>Amount</th></>}
                        <th>Payment</th>
                      </tr></thead>
                      <tbody>{period.lines.map((line, index) => {
                        const calculated = reconciliation.lines[index];
                        return <tr key={line.tenantId}>
                          <td>{getTenant(line.tenantId)}</td>
                          {shared ? <>
                            <td>{line.usageKwh.toFixed(2)} kWh <small>({calculated.usageSharePercent.toFixed(1)}%)</small></td>
                            <td>{php(calculated.baseBillCentavos)}</td>
                            <td>+{line.lossShareKwh.toFixed(2)} kWh</td>
                            <td>{calculated.actualKwhShareKwh.toFixed(2)} kWh</td>
                          </> : <>
                            <td>{line.usageKwh.toFixed(2)} kWh</td>
                            <td>—</td>
                          </>}
                          <td>{php(line.amountCentavos)}</td>
                          <td><select aria-label={"Payment status for " + getTenant(line.tenantId)} disabled={pending || statusTab !== "active" || (staging && propertyTab !== "active")} value={line.paymentStatus} onChange={(event) => setPayment(period.id, line.tenantId, event.target.value as PaymentStatus)}>
                            <option value="UNPAID">Unpaid</option><option value="PARTIAL">Partial</option><option value="PAID">Paid</option>
                          </select></td>
                        </tr>;
                      })}</tbody>
                      <tfoot><tr>
                        <th>Total</th>
                        {shared ? <>
                          <td>{reconciliation.measuredKwh.toFixed(2)} kWh</td>
                          <td>{php(reconciliation.baseBillCentavos)}</td>
                          <td>+{reconciliation.lossKwh.toFixed(2)} kWh</td>
                          <td>{period.totalKwh.toFixed(2)} kWh</td>
                        </> : <><td></td><td></td></>}
                        <th>{php(reconciliation.finalBillCentavos)}</th>
                        <td>{period.lines.every((line) => line.paymentStatus === "PAID") ? "Fully paid" : "Open"}</td>
                      </tr></tfoot>
                    </table>
                  </div>

                  <div className="elec-mobile-tenants" aria-label="Mobile tenant billing">
                    {period.lines.map((line, index) => {
                      const calc = reconciliation.lines[index];
                      return <details className="elec-mobile-tenant" key={line.tenantId}>
                        <summary>
                          <span><strong>{getTenant(line.tenantId)}</strong><small>{line.paymentStatus}</small></span>
                          <span><strong>{php(line.amountCentavos)}</strong><small>View details</small></span>
                        </summary>
                        <div className="elec-mobile-tenant-body">
                          <dl>
                            <div><dt>Original usage</dt><dd>{line.usageKwh.toFixed(2)} kWh{shared ? ` (${calc.usageSharePercent.toFixed(1)}%)` : ""}</dd></div>
                            {shared && <><div><dt>Before adjustment</dt><dd>{php(calc.baseBillCentavos)}</dd></div>
                              <div><dt>Loss added</dt><dd>{line.lossShareKwh.toFixed(2)} kWh</dd></div>
                              <div><dt>Adjusted usage</dt><dd>{calc.actualKwhShareKwh.toFixed(2)} kWh</dd></div></>}
                            {!shared && <div><dt>Loss share</dt><dd>{line.lossShareKwh.toFixed(2)} kWh</dd></div>}
                            <div><dt>Final bill</dt><dd>{php(line.amountCentavos)}</dd></div>
                          </dl>
                          <label>Payment status
                            <select value={line.paymentStatus} disabled={pending || statusTab !== "active" || (staging && propertyTab !== "active")}
                              aria-label={"Payment status for " + getTenant(line.tenantId)}
                              onChange={(event) => setPayment(period.id, line.tenantId, event.target.value as PaymentStatus)}>
                              <option value="UNPAID">Unpaid</option><option value="PARTIAL">Partial</option><option value="PAID">Paid</option>
                            </select>
                          </label>
                        </div>
                      </details>;
                    })}
                  </div>
                  {shared && <p className="elec-muted">Loss is shared proportionally: each tenant receives {reconciliation.lossPercent.toFixed(2)}% additional kWh based on their original usage.</p>}
                  <div className="elec-reconciliation" aria-label="Receipt reconciliation">
                    {shared && <>
                      <div><small>Total before adjustment</small><strong>{php(reconciliation.baseBillCentavos)}</strong></div>
                      <div><small>Loss amount</small><strong>{reconciliation.lossKwh.toFixed(2)} kWh · {php(reconciliation.lossCentavos)}</strong></div>
                    </>}
                    <div><small>Total final bill</small><strong>{php(reconciliation.finalBillCentavos)}</strong></div>
                    <div><small>Provider receipt</small><strong>{php(period.totalBillCentavos)}</strong></div>
                    <div className={reconciliation.matchesReceipt ? "elec-reconciliation-match" : "elec-reconciliation-mismatch"} role="status">
                      {reconciliation.matchesReceipt ? "✓ Matches receipt" : "✕ Does not match receipt · Difference " + php(Math.abs(reconciliation.differenceCentavos))}
                    </div>
                  </div>
                  <div className="elec-period-actions">
                    {statusTab === "active" && <><button type="button" disabled={pending} onClick={() => startEditPeriod(period)}>Edit receipt</button><button onClick={() => setPeriodStatus(period.id, "archive")}>Archive</button><button onClick={() => setPeriodStatus(period.id, "bin")}>Move to Bin</button></>}
                    {statusTab !== "active" && <button onClick={() => setPeriodStatus(period.id, "active")}>Restore</button>}
                    {statusTab === "archive" && <button onClick={() => setPeriodStatus(period.id, "bin")}>Move to Bin</button>}
                    {statusTab === "bin" && <button className="elec-danger" disabled={pending} onClick={() => void deletePeriod(period.id)}>Delete permanently</button>}
                  </div>
                </div>
              </details>;
            })}</div><V3Pagination
              page={periodPage.page}
              totalPages={periodPage.totalPages}
              pageSize={periodPage.pageSize}
              totalItems={periodPage.totalItems}
              onPageChange={periodPage.setPage}
              onPageSizeChange={periodPage.setPageSize}
            /></>}
        </>}
      </>}
    </div>
    {staging && importOpen && <div className="elec-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setImportOpen(false); }}>
      <section className="elec-dialog" role="dialog" aria-modal="true" aria-labelledby="elec-import-title">
        <div className="elec-title-row"><h2 id="elec-import-title">Import Electricity backup</h2><button type="button" className="elec-close" aria-label="Close import" onClick={() => setImportOpen(false)}>×</button></div>
        <p className="elec-muted">Preview a backup exported from the original app. Import only fictional test properties; existing property names cannot be overwritten.</p>
        <label>Excel backup (.xlsx, up to 5 MB)<input type="file" accept=".xlsx" onChange={(event) => {
          setImportFile(event.target.files?.[0] ?? null); setImportPreview(null);
        }} /></label>
        {importPreview && <div role="status"><strong>{importPreview.propertyCount} properties · {importPreview.rowCount} rows</strong>
          <p>{importPreview.properties.join(", ")}</p>
          <p className="elec-muted">Confirm only after reviewing the property names. Existing properties with matching names cannot be overwritten.</p>
        </div>}
        <div className="elec-dialog-actions">
          <button type="button" className="elec-secondary" onClick={() => setImportOpen(false)}>Cancel</button>
          {!importPreview ? <button type="button" className="buta-primary-btn" disabled={!importFile || importBusy} onClick={() => void importBackup(false)}>{importBusy ? "Checking…" : "Preview backup"}</button>
            : <button type="button" className="buta-primary-btn" disabled={importBusy} onClick={() => void importBackup(true)}>{importBusy ? "Importing…" : "Confirm import"}</button>}
        </div>
      </section>
    </div>}
    {editor && <div className="elec-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditor(null); }}>
      <section className="elec-dialog" role="dialog" aria-modal="true" aria-labelledby="elec-dialog-title">
        <div className="elec-title-row"><h2 id="elec-dialog-title">{editor === "property" ? "Create property" : editor === "edit-property" ? "Edit property" : editor === "edit-period" ? "Correct billing receipt" : "New billing period"}</h2><button type="button" className="elec-close" aria-label="Close dialog" onClick={() => setEditor(null)}>×</button></div>
        {(editor === "property" || editor === "edit-property") ? <form onInvalidCapture={() => setShowValidation(true)} onSubmit={editor === "property" ? addProperty : editProperty} className="elec-form">
          <label>Property name<input autoFocus required value={draftName} aria-invalid={Boolean(propertyNameError)} aria-describedby={propertyNameError ? "elec-property-name-error" : undefined} onChange={(event) => setDraftName(event.target.value)} placeholder="Example building" /><FieldError id="elec-property-name-error" message={propertyNameError} /></label>
          <label>Billing method<select value={mode} disabled={editor === "edit-property" && (selected?.periods.length ?? 0) > 0} onChange={(event) => setMode(event.target.value as BillingMode)}><option value="MAIN_TENANT_RESIDUAL">One main meter holder pays the remainder</option><option value="SHARED_LOSS_SPLIT">All tenants share unmetered loss</option></select></label>
          <p className="elec-muted">Add tenants and their cumulative starting readings. These are necessary for calculating future monthly usage.</p>
          {tenants.map((tenant, index) => <div className="elec-tenant-input" key={tenant.key}>
            {mode === "MAIN_TENANT_RESIDUAL" && <label className="elec-radio"><input type="radio" name="mainTenant" checked={mainIndex === index} onChange={() => setMainIndex(index)} /> Main meter</label>}
            <label>Tenant {index + 1}<input required value={tenant.name} aria-invalid={Boolean(tenantNameError(tenant))} aria-describedby={tenantNameError(tenant) ? "elec-tenant-name-" + tenant.key : undefined} onChange={(event) => updateTenant(index, { name: event.target.value })} placeholder="Tenant name" /><FieldError id={"elec-tenant-name-" + tenant.key} message={tenantNameError(tenant)} /></label>
            <label>Starting kWh<input type="number" min="0" step="any" required={!(mode === "MAIN_TENANT_RESIDUAL" && mainIndex === index)} disabled={mode === "MAIN_TENANT_RESIDUAL" && mainIndex === index} value={tenant.starting} aria-invalid={Boolean(startingError(tenant, index))} aria-describedby={startingError(tenant, index) ? "elec-starting-" + tenant.key : undefined} onChange={(event) => updateTenant(index, { starting: event.target.value })} /><FieldError id={"elec-starting-" + tenant.key} message={startingError(tenant, index)} /></label>
            {tenants.length > 2 && (editor !== "edit-property" || (selected?.periods.length ?? 0) === 0) && <button className="elec-minor-btn" type="button" onClick={() => { setTenants((list) => list.filter((_, i) => i !== index)); setMainIndex((i) => i >= index ? Math.max(0, i - 1) : i); }}>Remove</button>}
          </div>)}
          {(editor !== "edit-property" || (!staging && (selected?.periods.length ?? 0) === 0)) && <button className="elec-secondary" type="button" onClick={() => setTenants((list) => [...list, newTenant()])}>+ Add tenant</button>}
          {editor === "edit-property" && (selected?.periods.length ?? 0) > 0 && <p className="elec-muted">Billing mode and tenant membership are locked after the first period. Renaming a tenant does not recalculate saved bills.</p>}
          <div className="elec-dialog-actions"><button className="elec-secondary" type="button" onClick={() => setEditor(null)}>Cancel</button><button className="buta-primary-btn" type="submit" disabled={pending}>{pending ? "Saving…" : editor === "edit-property" ? "Save changes" : "Save property"}</button></div>
        </form> : selected && <form onInvalidCapture={() => setShowValidation(true)} onSubmit={editor === "edit-period" ? editPeriod : addPeriod} className="elec-form">
          <div className="elec-two"><label>Month<input autoFocus type="month" required disabled={editor === "edit-period"} value={month} onChange={(event) => setMonth(event.target.value)} /></label><label>Total bill (₱)<input type="number" step="0.01" min="0.01" required value={bill} aria-invalid={Boolean(amountError(bill, "bill amount"))} aria-describedby={amountError(bill, "bill amount") ? "elec-bill-error" : undefined} onChange={(event) => setBill(event.target.value)} /><FieldError id="elec-bill-error" message={amountError(bill, "bill amount")} /></label></div>
          <label>Provider receipt (kWh)<input type="number" step="any" min="0.01" required value={kwh} aria-invalid={Boolean(amountError(kwh, "receipt kWh total"))} aria-describedby={amountError(kwh, "receipt kWh total") ? "elec-kwh-error" : undefined} onChange={(event) => setKwh(event.target.value)} /><FieldError id="elec-kwh-error" message={amountError(kwh, "receipt kWh total")} /></label>
          <p className="elec-muted">{editor === "edit-period" ? "Edit cumulative readings for each tenant below. Usage and tenant bills will recalculate automatically." : "Enter current cumulative readings. Usage is calculated from the previous saved reading for each tenant."}</p>
          {selected.tenants.filter((tenant) => !tenant.isMainMeterHolder).map((tenant) => <label key={tenant.id}>{tenant.name}{editor !== "edit-period" ? ` · Previous: ${latestReading(selected, tenant.id)} kWh` : " (cumulative kWh)"}<input type="number" required min={editor !== "edit-period" ? (latestReading(selected, tenant.id) ?? undefined) : 0} step="any" value={readings[tenant.id] ?? ""} aria-invalid={editor !== "edit-period" && Boolean(readingError(tenant.id))} aria-describedby={editor !== "edit-period" && readingError(tenant.id) ? "elec-reading-" + tenant.id : undefined} onChange={(event) => setReadings((prev) => ({ ...prev, [tenant.id]: event.target.value }))} />{editor !== "edit-period" && <FieldError id={"elec-reading-" + tenant.id} message={readingError(tenant.id)} />}</label>)}
          <label>Payment method<select value={receiptPaymentMethod} onChange={(event) => setReceiptPaymentMethod(event.target.value as "" | "Physical" | "Online")}><option value="">Not set</option><option value="Physical">Physical</option><option value="Online">Online</option></select></label>
          {receiptPaymentMethod === "Online" && <label>Online provider<select value={receiptProvider} onChange={(event) => setReceiptProvider(event.target.value)}><option value="GCash">GCash</option><option value="Other Bank">Other Bank</option></select></label>}
          {editor !== "edit-period" && <label>Notes<textarea value={notes} rows={2} onChange={(event) => setNotes(event.target.value)} /></label>}
          {editor === "edit-period" && <p className="elec-muted">Corrected receipt totals recalculate tenant amounts without changing saved cumulative readings or payment statuses.</p>}
          <div className="elec-dialog-actions"><button className="elec-secondary" type="button" onClick={() => setEditor(null)}>Cancel</button><button className="buta-primary-btn" type="submit" disabled={pending}>{pending ? "Saving…" : editor === "edit-period" ? "Save corrected receipt" : "Calculate and save"}</button></div>
        </form>}
      </section>
    </div>}
  </div>;
}
