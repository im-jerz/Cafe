import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { Modal } from "../../components/ui/Modal";
import { ToastViewport, useToast } from "../../components/ui/Toast";
import { isAdminLoggedIn } from "../../lib/adminAuth";
import {
  bulkDeleteInventory,
  createInventoryItem,
  deleteInventoryItem,
  fetchInventory,
  fetchInventoryForecast,
  fetchInventoryMovements,
  formatDate,
  formatDateTime,
  formatPeso,
  formatStock,
  moveInventoryStock,
  updateInventoryItem,
} from "../../lib/inventoryStore";
import type {
  ForecastItem,
  ForecastResponse,
  InventoryCategory,
  InventoryItem,
  InventoryMovement,
  InventoryUnit,
  MovementType,
} from "../../lib/inventoryStore";

type SortKey = "name" | "category" | "stock" | "reorderLevel" | "unitCost" | "status" | "updatedAt";
type SortDir = "asc" | "desc";

type ItemForm = {
  name: string;
  category: InventoryCategory | "";
  unit: InventoryUnit | "";
  stock: string;
  reorderLevel: string;
  unitCost: string;
  supplier: string;
  notes: string;
};
type ItemErrors = Partial<Record<keyof ItemForm, string>>;

type MoveForm = { type: MovementType; quantity: string; reason: string };
type MoveErrors = Partial<Record<keyof MoveForm, string>>;

const CATEGORIES: InventoryCategory[] = ["Coffee Beans", "Dairy", "Syrups", "Pastries", "Packaging", "Other"];
const UNITS: InventoryUnit[] = ["g", "kg", "ml", "L", "pcs", "bottle", "pack", "bag"];
const PAGE_SIZE_OPTIONS = [5, 10, 20];
const DRAFT_KEY = "hiraya_inventory_draft_v1";
const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const emptyForm = (): ItemForm => ({ name: "", category: "", unit: "", stock: "0", reorderLevel: "0", unitCost: "0", supplier: "", notes: "" });
const emptyMove = (): MoveForm => ({ type: "Stock In", quantity: "", reason: "" });

function normalizeDecimal(value: string) {
  let v = value.replace(/[^\d.]/g, "");
  const parts = v.split(".");
  if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
  const [whole, dec] = v.split(".");
  if (dec !== undefined) v = whole + "." + dec.slice(0, 2);
  return v;
}

function sanitizeNameLike(value: string) {
  return value.replace(/[^A-Za-z0-9\s\-'()./&]/g, "").replace(/\s{2,}/g, " ").replace(/^\s+/, "");
}

function validateItem(form: ItemForm): ItemErrors {
  const errors: ItemErrors = {};
  const name = form.name.trim();
  if (!name) errors.name = "Item name is required.";
  else if (name.length < 2) errors.name = "Item name must be at least 2 characters.";
  else if (name.length > 60) errors.name = "Item name must be 60 characters or less.";
  else if (!/^[A-Za-z0-9\s\-'()./&]+$/.test(name)) errors.name = "Item name contains invalid characters.";
  else if (/\s{2,}/.test(form.name)) errors.name = "Item name must not contain multiple spaces.";

  if (!form.category) errors.category = "Please select a category.";
  if (!form.unit) errors.unit = "Please select a unit.";

  const stock = form.stock.trim();
  if (stock === "") errors.stock = "Stock is required.";
  else if (!/^\d+(\.\d{1,2})?$/.test(stock)) errors.stock = "Stock must be a valid number with up to 2 decimal places.";
  else if (Number(stock) < 0) errors.stock = "Stock must be 0 or greater.";
  else if (Number(stock) > 999999) errors.stock = "Stock value is too large.";

  const reorder = form.reorderLevel.trim();
  if (reorder === "") errors.reorderLevel = "Reorder level is required.";
  else if (!/^\d+(\.\d{1,2})?$/.test(reorder)) errors.reorderLevel = "Reorder level must be a valid number with up to 2 decimal places.";
  else if (Number(reorder) < 0) errors.reorderLevel = "Reorder level must be 0 or greater.";
  else if (Number(reorder) > 999999) errors.reorderLevel = "Reorder level is too large.";

  const cost = form.unitCost.trim();
  if (cost === "") errors.unitCost = "Unit cost is required.";
  else if (!/^\d+(\.\d{1,2})?$/.test(cost)) errors.unitCost = "Unit cost must be a valid number with up to 2 decimal places.";
  else if (Number(cost) < 0) errors.unitCost = "Unit cost must be 0 or greater.";
  else if (Number(cost) > 999999) errors.unitCost = "Unit cost is too large.";

  const supplier = form.supplier.trim();
  if (supplier.length > 60) errors.supplier = "Supplier name must be 60 characters or less.";
  else if (supplier && !/^[A-Za-z0-9\s\-'().,&]+$/.test(supplier)) errors.supplier = "Supplier name contains invalid characters.";

  if (form.notes.trim().length > 200) errors.notes = "Notes must be 200 characters or less.";
  return errors;
}

function validateMove(form: MoveForm, currentStock: number): MoveErrors {
  const errors: MoveErrors = {};
  const qty = form.quantity.trim();
  if (!qty) errors.quantity = "Quantity is required.";
  else if (!/^\d+(\.\d{1,2})?$/.test(qty)) errors.quantity = "Quantity must be a valid number with up to 2 decimal places.";
  else if (Number(qty) <= 0) errors.quantity = "Quantity must be greater than 0.";
  else if (Number(qty) > 999999) errors.quantity = "Quantity is too large.";
  else if (form.type === "Stock Out" && Number(qty) > currentStock) errors.quantity = "Stock out quantity exceeds current stock.";

  if (form.reason.trim().length > 120) errors.reason = "Reason must be 120 characters or less.";
  return errors;
}

function statusBadge(status: InventoryItem["status"]) {
  if (status === "In Stock") return "bg-[#EDF4E8] text-[#557245]";
  if (status === "Low Stock") return "bg-[#FBF3E3] text-[#8A6530]";
  return "bg-[#F6ECEA] text-[#A04A3A]";
}
function riskBadge(risk: ForecastItem["risk"]) {
  if (risk === "Critical") return "bg-[#F6ECEA] text-[#A04A3A]";
  if (risk === "High") return "bg-[#FBF3E3] text-[#8A6530]";
  if (risk === "Medium") return "bg-[#FFFAEB] text-[#B54708]";
  return "bg-[#EDF4E8] text-[#557245]";
}

function loadDraft(): { form: ItemForm; savedAt: number; editingId: string | null } | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { form?: ItemForm; savedAt?: number; editingId?: string | null };
    if (!parsed?.form || typeof parsed.savedAt !== "number") return null;
    if (Date.now() - parsed.savedAt > DRAFT_MAX_AGE_MS) { localStorage.removeItem(DRAFT_KEY); return null; }
    return { form: { ...emptyForm(), ...parsed.form }, savedAt: parsed.savedAt, editingId: parsed.editingId ?? null };
  } catch { return null; }
}
function saveDraft(form: ItemForm, editingId: string | null) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify({ form, editingId, savedAt: Date.now() }));
}
function clearDraft() { localStorage.removeItem(DRAFT_KEY); }

export function InventoryManagement() {
  const loggedIn = isAdminLoggedIn();
  const { toasts, show, remove } = useToast();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);

  // table controls
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"All" | InventoryCategory>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | InventoryItem["status"]>("All");
  const [sortKey, setSortKey] = useState<SortKey>("updatedAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibleCols, setVisibleCols] = useState({ category: true, stock: true, reorderLevel: true, unitCost: true, stockValue: true, status: true, updatedAt: true });

  // item form
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState<ItemForm>(emptyForm());
  const [errors, setErrors] = useState<ItemErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof ItemForm, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [draftNotice, setDraftNotice] = useState("");

  // movement form
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState<InventoryItem | null>(null);
  const [moveForm, setMoveForm] = useState<MoveForm>(emptyMove());
  const [moveErrors, setMoveErrors] = useState<MoveErrors>({});
  const [moveTouched, setMoveTouched] = useState<Partial<Record<keyof MoveForm, boolean>>>({});
  const [moving, setMoving] = useState(false);

  // detail / confirm
  const [detailItem, setDetailItem] = useState<InventoryItem | null>(null);
  const [confirm, setConfirm] = useState<{ open: boolean; title: string; message: string; action: () => Promise<void> | void }>({ open: false, title: "", message: "", action: async () => {} });
  const [confirming, setConfirming] = useState(false);
  const draftTimer = useRef<number | null>(null);

  const refreshAll = async () => {
    const [inv, mv, fc] = await Promise.all([fetchInventory(), fetchInventoryMovements(), fetchInventoryForecast()]);
    setItems(inv);
    setMovements(mv);
    setForecast(fc);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [inv, mv, fc] = await Promise.all([fetchInventory(), fetchInventoryMovements(), fetchInventoryForecast()]);
        if (!alive) return;
        setItems(inv); setMovements(mv); setForecast(fc);
      } catch (err) {
        if (alive) show("error", err instanceof Error ? err.message : "Could not load inventory data.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => { setPage(1); }, [search, categoryFilter, statusFilter, pageSize]);

  // draft autosave (debounced) while form is open
  useEffect(() => {
    if (!formOpen) return;
    if (draftTimer.current) window.clearTimeout(draftTimer.current);
    draftTimer.current = window.setTimeout(() => {
      saveDraft(form, editing?.id ?? null);
    }, 500);
    return () => { if (draftTimer.current) window.clearTimeout(draftTimer.current); };
  }, [form, formOpen, editing]);

  // unsaved changes warning
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!formOpen) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [formOpen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = items.filter((it) => {
      const hay = `${it.name} ${it.category} ${it.supplier} ${it.notes} ${it.unit}`.toLowerCase();
      const matchQ = !q || hay.includes(q);
      const matchCat = categoryFilter === "All" || it.category === categoryFilter;
      const matchStatus = statusFilter === "All" || it.status === statusFilter;
      return matchQ && matchCat && matchStatus;
    });
    list.sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "name") return a.name.localeCompare(b.name) * dir;
      if (sortKey === "category") return a.category.localeCompare(b.category) * dir;
      if (sortKey === "stock") return (a.stock - b.stock) * dir;
      if (sortKey === "reorderLevel") return (a.reorderLevel - b.reorderLevel) * dir;
      if (sortKey === "unitCost") return (a.unitCost - b.unitCost) * dir;
      if (sortKey === "status") return a.status.localeCompare(b.status) * dir;
      return (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * dir;
    });
    return list;
  }, [items, search, categoryFilter, statusFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  useEffect(() => { if (page !== safePage) setPage(safePage); }, [page, safePage]);

  const activeFilters = [
    search.trim() ? { key: "search", label: `Search: "${search.trim()}"`, clear: () => setSearch("") } : null,
    categoryFilter !== "All" ? { key: "category", label: `Category: ${categoryFilter}`, clear: () => setCategoryFilter("All") } : null,
    statusFilter !== "All" ? { key: "status", label: `Status: ${statusFilter}`, clear: () => setStatusFilter("All") } : null,
  ].filter(Boolean) as Array<{ key: string; label: string; clear: () => void }>;

  if (!loggedIn) return <Navigate to="/login" replace />;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir(key === "name" || key === "category" || key === "status" ? "asc" : "desc"); }
  };
  const sortMark = (key: SortKey) => sortKey !== key ? "↕" : sortDir === "asc" ? "↑" : "↓";

  const openAdd = () => {
    const draft = loadDraft();
    setEditing(null);
    if (draft && !draft.editingId) {
      setForm(draft.form);
      setDraftNotice("A saved draft was restored.");
    } else {
      setForm(emptyForm());
      setDraftNotice("");
    }
    setErrors({});
    setTouched({});
    setFormOpen(true);
  };

  const openEdit = (item: InventoryItem) => {
    const draft = loadDraft();
    setEditing(item);
    if (draft && draft.editingId === item.id) {
      setForm(draft.form);
      setDraftNotice("A saved draft for this item was restored.");
    } else {
      setForm({
        name: item.name,
        category: item.category,
        unit: item.unit,
        stock: String(item.stock),
        reorderLevel: String(item.reorderLevel),
        unitCost: item.unitCost.toFixed(2),
        supplier: item.supplier,
        notes: item.notes,
      });
      setDraftNotice("");
    }
    setErrors({});
    setTouched({});
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
  };

  const setField = <K extends keyof ItemForm>(key: K, value: ItemForm[K]) => {
    const next = { ...form, [key]: value };
    setForm(next);
    if (touched[key]) setErrors(validateItem(next));
  };
  const onBlur = (key: keyof ItemForm) => {
    setTouched((t) => ({ ...t, [key]: true }));
    setErrors(validateItem(form));
  };

  const submitItem = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const nextErrors = validateItem(form);
    setErrors(nextErrors);
    setTouched({ name: true, category: true, unit: true, stock: true, reorderLevel: true, unitCost: true, supplier: true, notes: true });
    if (Object.keys(nextErrors).length > 0) {
      show("error", "Please fix the highlighted fields before saving.");
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      category: form.category as InventoryCategory,
      unit: form.unit as InventoryUnit,
      stock: Number(form.stock),
      reorderLevel: Number(form.reorderLevel),
      unitCost: Number(form.unitCost),
      supplier: form.supplier.trim(),
      notes: form.notes.trim(),
    };
    try {
      if (editing) {
        await updateInventoryItem(editing.id, payload);
        show("success", "Inventory item updated successfully.");
      } else {
        await createInventoryItem(payload);
        show("success", "Inventory item added successfully.");
      }
      clearDraft();
      setDraftNotice("");
      setFormOpen(false);
      setEditing(null);
      await refreshAll();
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not save inventory item.");
    } finally {
      setSaving(false);
    }
  };

  const askDelete = (item: InventoryItem) => {
    setConfirm({
      open: true,
      title: "Delete inventory item",
      message: `Are you sure you want to delete "${item.name}"? This will remove the item from inventory. Movement history will remain in records.`,
      action: async () => {
        await deleteInventoryItem(item.id);
        await refreshAll();
        setSelectedIds((ids) => ids.filter((id) => id !== item.id));
        show("success", "Inventory item deleted successfully.");
      },
    });
  };

  const askBulkDelete = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    setConfirm({
      open: true,
      title: "Delete selected items",
      message: `Are you sure you want to delete ${count} selected item(s)? This action cannot be undone.`,
      action: async () => {
        await bulkDeleteInventory(selectedIds);
        await refreshAll();
        setSelectedIds([]);
        show("success", "Selected inventory items deleted successfully.");
      },
    });
  };

  const runConfirm = async () => {
    if (confirming) return;
    setConfirming(true);
    try {
      await confirm.action();
      setConfirm((c) => ({ ...c, open: false }));
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Action failed.");
    } finally {
      setConfirming(false);
    }
  };

  const openMove = (item: InventoryItem, type: MovementType = "Stock In") => {
    setMoveTarget(item);
    setMoveForm({ type, quantity: "", reason: "" });
    setMoveErrors({});
    setMoveTouched({});
    setMoveOpen(true);
  };

  const setMoveField = <K extends keyof MoveForm>(key: K, value: MoveForm[K]) => {
    const next = { ...moveForm, [key]: value };
    setMoveForm(next);
    if (moveTouched[key] && moveTarget) setMoveErrors(validateMove(next, moveTarget.stock));
  };
  const onMoveBlur = (key: keyof MoveForm) => {
    setMoveTouched((t) => ({ ...t, [key]: true }));
    if (moveTarget) setMoveErrors(validateMove(moveForm, moveTarget.stock));
  };

  const submitMove = async (e: FormEvent) => {
    e.preventDefault();
    if (moving || !moveTarget) return;
    const nextErrors = validateMove(moveForm, moveTarget.stock);
    setMoveErrors(nextErrors);
    setMoveTouched({ type: true, quantity: true, reason: true });
    if (Object.keys(nextErrors).length > 0) {
      show("error", "Please fix the highlighted fields before saving.");
      return;
    }
    setMoving(true);
    try {
      await moveInventoryStock(moveTarget.id, { type: moveForm.type, quantity: Number(moveForm.quantity), reason: moveForm.reason.trim() });
      show("success", "Stock movement recorded successfully.");
      setMoveOpen(false);
      setMoveTarget(null);
      await refreshAll();
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not record stock movement.");
    } finally {
      setMoving(false);
    }
  };

  const allVisibleSelected = paged.length > 0 && paged.every((it) => selectedIds.includes(it.id));
  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) setSelectedIds((ids) => ids.filter((id) => !paged.some((p) => p.id === id)));
    else setSelectedIds((ids) => Array.from(new Set([...ids, ...paged.map((p) => p.id)])));
  };
  const toggleSelect = (id: string) => setSelectedIds((ids) => ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const clearAllFilters = () => { setSearch(""); setCategoryFilter("All"); setStatusFilter("All"); };
  const colToggle = (key: keyof typeof visibleCols) => setVisibleCols((v) => ({ ...v, [key]: !v[key] }));

  const inputBase = "w-full rounded-[10px] border bg-white px-3.5 py-2.5 font-body text-[15px] text-espresso outline-none transition-colors duration-200 placeholder:text-[#98A2B3] focus:border-[#C47A58] focus:bg-white";
  const inputErr = "border-[#FDA29B] bg-[#FFF6F5]";
  const inputOk = "border-line";

  const selectedForecast = detailItem && forecast ? forecast.items.find((f) => f.itemId === detailItem.id) ?? null : null;
  const detailMovements = detailItem ? movements.filter((m) => m.itemId === detailItem.id).slice(0, 6) : [];
  const atRiskItems = (forecast?.items || []).filter((f) => f.risk === "Critical" || f.risk === "High" || f.risk === "Medium").slice(0, 5);
  const summary = forecast?.summary;

  return (
    <AdminLayout title="Inventory Management" subtitle="Track cafe supplies, monitor stock levels, and plan restocks with smart usage forecasting.">
      <ToastViewport toasts={toasts} onClose={remove} />

      <div className="flex flex-col gap-6">
        {/* Summary */}
        <section aria-label="Inventory summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            { label: "Total items", value: loading ? "…" : String(summary?.totalItems ?? items.length), note: "Tracked inventory items" },
            { label: "Low / out of stock", value: loading ? "…" : String((summary?.lowStock ?? 0) + (summary?.outOfStock ?? 0)), note: `${summary?.outOfStock ?? 0} out of stock, ${summary?.lowStock ?? 0} low stock` },
            { label: "Stock value", value: loading ? "…" : formatPeso(summary?.totalStockValue ?? 0), note: "Estimated value on hand" },
            { label: "At-risk items", value: loading ? "…" : String(summary?.atRisk ?? 0), note: "Need attention based on forecast" },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <p className="font-body text-[14px] font-medium text-[#667085] mb-3">{card.label}</p>
              <p className="text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-espresso">{card.value}</p>
              <p className="mt-2.5 font-body text-[14px] leading-[1.6] text-[#667085]">{card.note}</p>
            </div>
          ))}
        </section>

        {/* Forecast + quick insight */}
        <section className="grid grid-cols-1 xl:grid-cols-[1.2fr_0.8fr] gap-6">
          <div className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-6 md:p-7">
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <p className="font-body text-[13px] font-medium text-clay mb-1.5">Forecast</p>
                <h2 className="text-[18px] font-semibold leading-snug tracking-[-0.01em] text-espresso">Restock outlook</h2>
                <p className="mt-2 font-body text-[15px] leading-[1.7] text-[#667085]">Based on stock-out usage from the last 14 days. Suggested reorder covers lead time plus a small safety buffer.</p>
              </div>
            </div>

            {loading ? (
              <div className="space-y-3 animate-pulse">
                {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-16 rounded-xl bg-[#F2F4F7]" />)}
              </div>
            ) : atRiskItems.length === 0 ? (
              <div className="rounded-xl border border-line bg-[#F9FAFB] px-5 py-8 text-center">
                <p className="font-body text-[17px] font-medium text-espresso">No at-risk items.</p>
                <p className="mt-2 font-body text-[15px] text-[#667085]">Stock levels look healthy based on current usage.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {atRiskItems.map((f) => {
                  const maxUsed = Math.max(1, ...f.dailyUsage.map((d) => d.used));
                  return (
                    <div key={f.itemId} className="rounded-xl border border-line bg-[#FCFBF9] px-4 py-4">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-body text-[15px] text-espresso">{f.name}</p>
                            <span className={`inline-flex px-2 py-0.5 rounded-full font-body text-[12px] ${riskBadge(f.risk)}`}>{f.risk} risk</span>
                          </div>
                          <p className="mt-1 font-body text-[14px] text-[#667085]">
                            {formatStock(f.stock)} {f.unit} left · avg {formatStock(f.avgDailyUsage)}/{f.unit} per day
                            {f.daysUntilStockout !== null ? ` · ~${formatStock(f.daysUntilStockout)} days left` : " · no recent usage"}
                          </p>
                        </div>
                        <div className="shrink-0 text-left md:text-right">
                          <p className="font-body text-[13px] text-[#667085]">Suggested reorder</p>
                          <p className="font-body text-[17px] text-espresso mt-1">{f.suggestedReorderQty > 0 ? `${formatStock(f.suggestedReorderQty)} ${f.unit}` : "No reorder needed"}</p>
                        </div>
                      </div>
                      <div className="mt-3 flex items-end gap-1.5 h-10" aria-label={`7-day usage for ${f.name}`}>
                        {f.dailyUsage.map((d) => (
                          <div key={d.date} className="flex-1 flex flex-col items-center gap-1">
                            <div className="w-full bg-[#E8DDD0] rounded-[2px] overflow-hidden h-7 flex items-end" title={`${d.label}: ${formatStock(d.used)} ${f.unit}`}>
                              <div className="w-full bg-[#A67C52]/75 rounded-[2px] transition-all" style={{ height: `${Math.max(6, (d.used / maxUsed) * 100)}%`, opacity: d.used === 0 ? 0.25 : 1 }} />
                            </div>
                            <span className="font-body text-[12px] text-[#98A2B3]">{d.label.slice(0, 3)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-6 md:p-7">
            <p className="font-body text-[13px] font-medium text-clay mb-1.5">How forecast works</p>
            <h2 className="text-[18px] font-semibold leading-snug tracking-[-0.01em] text-espresso">Simple, useful planning</h2>
            <div className="mt-4 space-y-3.5 font-body text-[15px] leading-[1.7] text-[#475467]">
              <p><span className="text-espresso">Average daily usage</span> is calculated from recorded stock-out movements over the last 14 days.</p>
              <p><span className="text-espresso">Days until stockout</span> estimates how long current stock will last at that pace.</p>
              <p><span className="text-espresso">Suggested reorder</span> covers about 3 lead-time days plus 2 safety days, then tops up to your reorder level.</p>
              <p className="text-[#667085]">Tip: record stock-outs when supplies are used so forecasting stays accurate.</p>
            </div>
            <div className="mt-6 border-t border-line pt-5 space-y-3">
              <p className="font-body text-[13px] font-medium text-[#667085] mb-0.5">Quick actions</p>
              <button type="button" onClick={openAdd} className="w-full rounded-[10px] bg-moss px-4 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31] transition-colors">+ Add inventory item</button>
              <button type="button" onClick={() => { void refreshAll().then(() => show("success", "Inventory data refreshed.")).catch((e) => show("error", e instanceof Error ? e.message : "Could not refresh.")); }} className="w-full rounded-[10px] border border-line bg-white px-5 py-2.5 font-body text-[15px] font-medium text-[#475467] hover:border-[#98A2B3] hover:text-espresso transition-colors">Refresh data</button>
            </div>
          </div>
        </section>

        {/* Table controls */}
        <section className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-5 md:p-6">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 flex-1">
                <div>
                  <label htmlFor="inv-search" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Search</label>
                  <input id="inv-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, supplier, notes..." className={`${inputBase} ${inputOk}`} />
                </div>
                <div>
                  <label htmlFor="inv-category" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Category</label>
                  <select id="inv-category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as "All" | InventoryCategory)} className={`${inputBase} ${inputOk}`}>
                    <option value="All">All categories</option>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="inv-status" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Status</label>
                  <select id="inv-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "All" | InventoryItem["status"])} className={`${inputBase} ${inputOk}`}>
                    <option value="All">All statuses</option>
                    <option value="In Stock">In Stock</option>
                    <option value="Low Stock">Low Stock</option>
                    <option value="Out of Stock">Out of Stock</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="inv-rows" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Rows per page</label>
                  <select id="inv-rows" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className={`${inputBase} ${inputOk}`}>
                    {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>{n} rows</option>)}
                  </select>
                </div>
              </div>
              <button type="button" onClick={openAdd} className="rounded-[10px] bg-moss px-4 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31] transition-colors shrink-0">+ Add item</button>
            </div>

            <div className="flex flex-wrap items-center gap-3 justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {activeFilters.length > 0 ? (
                  <>
                    <span className="font-body text-[14px] text-[#667085] mr-1">Active filters:</span>
                    {activeFilters.map((f) => (
                      <button key={f.key} type="button" onClick={f.clear} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1.5 font-body text-[14px] text-[#475467] hover:border-[#98A2B3] hover:text-espresso">
                        <span>{f.label}</span><span aria-hidden="true">×</span>
                      </button>
                    ))}
                    <button type="button" onClick={clearAllFilters} className="font-body text-[14px] text-clay underline decoration-line underline-offset-4 ml-1">Clear all</button>
                  </>
                ) : (
                  <span className="font-body text-[14px] text-[#98A2B3]">No active filters.</span>
                )}
              </div>

              <details className="relative">
                <summary className="list-none cursor-pointer rounded-[10px] border border-line bg-white px-4 py-2 font-body text-[14px] text-[#475467] hover:border-[#98A2B3] hover:text-espresso">Columns</summary>
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-line bg-white p-3 shadow-[0_10px_30px_rgba(47,42,38,0.10)] z-20">
                  {(Object.keys(visibleCols) as Array<keyof typeof visibleCols>).map((key) => (
                    <label key={key} className="flex items-center gap-2 py-1.5 font-body text-[15px] text-[#344054] capitalize">
                      <input type="checkbox" checked={visibleCols[key]} onChange={() => colToggle(key)} />
                      <span>{{ category: "Category", stock: "Stock", reorderLevel: "Reorder level", unitCost: "Unit cost", stockValue: "Stock value", status: "Status", updatedAt: "Last updated" }[key]}</span>
                    </label>
                  ))}
                </div>
              </details>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E4E7EC] bg-[#F2F4F7] px-4 py-3">
                <span className="font-body text-[15px] text-espresso">{selectedIds.length} selected</span>
                <button type="button" onClick={askBulkDelete} className="font-body text-[14px] text-[#A04A3A] hover:underline">Delete selected</button>
                <button type="button" onClick={() => setSelectedIds([])} className="ml-auto font-body text-[14px] text-[#667085] underline">Clear selection</button>
              </div>
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto mt-5">
            <table className="w-full min-w-[980px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left bg-[#F9FAFB]">
                  <th className="py-3 px-4 w-12"><input type="checkbox" aria-label="Select all visible rows" checked={allVisibleSelected} onChange={toggleSelectAllVisible} /></th>
                  <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]"><button type="button" onClick={() => toggleSort("name")} className="inline-flex items-center gap-2 hover:text-espresso">Item <span className="text-[12px]">{sortMark("name")}</span></button></th>
                  {visibleCols.category && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]"><button type="button" onClick={() => toggleSort("category")} className="inline-flex items-center gap-2 hover:text-espresso">Category <span className="text-[12px]">{sortMark("category")}</span></button></th>}
                  {visibleCols.stock && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]"><button type="button" onClick={() => toggleSort("stock")} className="inline-flex items-center gap-2 hover:text-espresso">Stock <span className="text-[12px]">{sortMark("stock")}</span></button></th>}
                  {visibleCols.reorderLevel && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]"><button type="button" onClick={() => toggleSort("reorderLevel")} className="inline-flex items-center gap-2 hover:text-espresso">Reorder <span className="text-[12px]">{sortMark("reorderLevel")}</span></button></th>}
                  {visibleCols.unitCost && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]"><button type="button" onClick={() => toggleSort("unitCost")} className="inline-flex items-center gap-2 hover:text-espresso">Unit cost <span className="text-[12px]">{sortMark("unitCost")}</span></button></th>}
                  {visibleCols.stockValue && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]">Value</th>}
                  {visibleCols.status && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]"><button type="button" onClick={() => toggleSort("status")} className="inline-flex items-center gap-2 hover:text-espresso">Status <span className="text-[12px]">{sortMark("status")}</span></button></th>}
                  {visibleCols.updatedAt && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]"><button type="button" onClick={() => toggleSort("updatedAt")} className="inline-flex items-center gap-2 hover:text-espresso">Updated <span className="text-[12px]">{sortMark("updatedAt")}</span></button></th>}
                  <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-b border-line animate-pulse">
                      <td className="py-4 px-4"><div className="h-4 w-4 bg-line/80" /></td>
                      <td className="py-4 px-4"><div className="h-4 w-40 bg-line/80" /></td>
                      {visibleCols.category && <td className="py-4 px-4"><div className="h-4 w-24 bg-line/80" /></td>}
                      {visibleCols.stock && <td className="py-4 px-4"><div className="h-4 w-16 bg-line/80" /></td>}
                      {visibleCols.reorderLevel && <td className="py-4 px-4"><div className="h-4 w-16 bg-line/80" /></td>}
                      {visibleCols.unitCost && <td className="py-4 px-4"><div className="h-4 w-16 bg-line/80" /></td>}
                      {visibleCols.stockValue && <td className="py-4 px-4"><div className="h-4 w-20 bg-line/80" /></td>}
                      {visibleCols.status && <td className="py-4 px-4"><div className="h-5 w-20 bg-line/80 rounded-full" /></td>}
                      {visibleCols.updatedAt && <td className="py-4 px-4"><div className="h-4 w-24 bg-line/80" /></td>}
                      <td className="py-4 px-4"><div className="h-4 w-28 bg-line/80" /></td>
                    </tr>
                  ))
                ) : paged.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-14 px-6 text-center">
                      <p className="font-body text-[17px] font-medium text-espresso">{items.length === 0 ? "No inventory items yet." : "No records found."}</p>
                      <p className="mt-3 font-body text-[15px] text-[#667085]">
                        {items.length === 0 ? "Add your first cafe supply to start tracking stock and forecasting." : "Try a different search or filter."}
                      </p>
                      {items.length > 0 && <button type="button" onClick={clearAllFilters} className="mt-4 font-body text-[15px] text-clay underline underline-offset-4">Clear search and filters</button>}
                    </td>
                  </tr>
                ) : (
                  paged.map((item) => (
                    <tr key={item.id} className="border-b border-line last:border-b-0 hover:bg-[#F9FAFB] transition-colors cursor-pointer" onClick={() => setDetailItem(item)}>
                      <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${item.name}`} checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} /></td>
                      <td className="py-4 px-4">
                        <p className="font-body text-[15px] text-espresso">{item.name}</p>
                        <p className="font-body text-[14px] text-[#667085] mt-1 line-clamp-1 max-w-[260px]">{item.supplier ? `Supplier: ${item.supplier}` : item.notes || "No supplier"}</p>
                      </td>
                      {visibleCols.category && <td className="py-4 px-4 font-body text-[15px] text-[#475467]">{item.category}</td>}
                      {visibleCols.stock && <td className="py-4 px-4 font-body text-[15px] text-[#344054] tabular-nums">{formatStock(item.stock)} <span className="text-[#98A2B3] text-[14px]">{item.unit}</span></td>}
                      {visibleCols.reorderLevel && <td className="py-4 px-4 font-body text-[15px] text-[#475467] tabular-nums">{formatStock(item.reorderLevel)} <span className="text-[#98A2B3] text-[14px]">{item.unit}</span></td>}
                      {visibleCols.unitCost && <td className="py-4 px-4 font-body text-[15px] text-[#344054] tabular-nums">{formatPeso(item.unitCost)}</td>}
                      {visibleCols.stockValue && <td className="py-4 px-4 font-body text-[15px] text-[#344054] tabular-nums">{formatPeso(item.stockValue)}</td>}
                      {visibleCols.status && <td className="py-4 px-4"><span className={`inline-flex items-center px-2.5 py-1 rounded-full font-body text-[13px] ${statusBadge(item.status)}`}>{item.status}</span></td>}
                      {visibleCols.updatedAt && <td className="py-4 px-4 font-body text-[15px] text-[#667085]">{formatDate(item.updatedAt)}</td>}
                      <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-3">
                          <button type="button" title="Record stock in/out" onClick={() => openMove(item, "Stock In")} className="font-body text-[14px] text-moss underline underline-offset-4 hover:opacity-80">Move stock</button>
                          <button type="button" title="Edit item" onClick={() => openEdit(item)} className="font-body text-[14px] text-[#475467] underline underline-offset-4 hover:text-espresso">Edit</button>
                          <button type="button" title="Delete item" onClick={() => askDelete(item)} className="font-body text-[14px] text-[#A04A3A]/80 underline underline-offset-4 hover:text-[#A04A3A]">Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden mt-4 space-y-3">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-xl border border-line bg-white p-4 animate-pulse space-y-3">
                  <div className="h-4 w-2/3 bg-line/80" /><div className="h-3 w-1/2 bg-line/80" /><div className="h-3 w-1/3 bg-line/80" />
                </div>
              ))
            ) : paged.length === 0 ? (
              <div className="py-10 text-center">
                <p className="font-body text-[17px] font-medium text-espresso">{items.length === 0 ? "No inventory items yet." : "No records found."}</p>
                <p className="mt-2 font-body text-[15px] text-[#667085]">{items.length === 0 ? "Add your first cafe supply to get started." : "Try a different search or filter."}</p>
                {items.length > 0 && <button type="button" onClick={clearAllFilters} className="mt-4 font-body text-[15px] text-clay underline underline-offset-4">Clear search and filters</button>}
              </div>
            ) : (
              paged.map((item) => (
                <div key={item.id} className="rounded-xl border border-line bg-white p-4" onClick={() => setDetailItem(item)}>
                  <div className="flex items-start gap-3">
                    <input type="checkbox" aria-label={`Select ${item.name}`} checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} onClick={(e) => e.stopPropagation()} className="mt-1" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-body text-[16px] text-espresso">{item.name}</p>
                          <p className="mt-1 font-body text-[14px] text-[#667085]">{item.category}</p>
                        </div>
                        <span className={`inline-flex px-2.5 py-1 rounded-full font-body text-[13px] ${statusBadge(item.status)}`}>{item.status}</span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 font-body text-[14px] text-[#475467]">
                        <p>Stock: <span className="text-espresso">{formatStock(item.stock)} {item.unit}</span></p>
                        <p>Reorder: <span className="text-espresso">{formatStock(item.reorderLevel)} {item.unit}</span></p>
                        <p>Cost: <span className="text-espresso">{formatPeso(item.unitCost)}</span></p>
                        <p>Value: <span className="text-espresso">{formatPeso(item.stockValue)}</span></p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-4 flex-wrap" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={() => openMove(item, "Stock In")} className="font-body text-[14px] text-moss underline underline-offset-4">Move stock</button>
                    <button type="button" onClick={() => openEdit(item)} className="font-body text-[14px] text-[#475467] underline underline-offset-4">Edit</button>
                    <button type="button" onClick={() => askDelete(item)} className="font-body text-[14px] text-[#A04A3A]/85 underline underline-offset-4">Delete</button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mt-4 pt-4 border-t border-line">
            <p className="font-body text-[15px] text-[#667085]">
              Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length} items
            </p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage === 1} className="rounded-[9px] border border-line bg-white px-3 py-2 font-body text-[14px] text-[#475467] disabled:opacity-40 hover:border-[#98A2B3] hover:text-espresso">Previous</button>
              <span className="font-body text-[15px] text-[#475467] px-2">Page {safePage} of {totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage === totalPages} className="rounded-[9px] border border-line bg-white px-3 py-2 font-body text-[14px] text-[#475467] disabled:opacity-40 hover:border-[#98A2B3] hover:text-espresso">Next</button>
            </div>
          </div>
        </section>

        {/* Movement history */}
        <section className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] p-6 md:p-7">
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <p className="font-body text-[13px] font-medium text-clay mb-1.5">History</p>
              <h2 className="text-[18px] font-semibold leading-snug tracking-[-0.01em] text-espresso">Recent stock movements</h2>
            </div>
            <p className="font-body text-[14px] text-[#667085]">Latest 8 records</p>
          </div>
          {loading ? (
            <div className="space-y-2 animate-pulse">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-10 rounded-lg bg-[#F2F4F7]" />)}</div>
          ) : movements.length === 0 ? (
            <p className="font-body text-[15px] text-[#667085]">No stock movements recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr className="border-b border-line text-left">
                    <th className="py-3 pr-4 font-body text-[13px] font-medium text-[#667085]">Date</th>
                    <th className="py-3 pr-4 font-body text-[13px] font-medium text-[#667085]">Item</th>
                    <th className="py-3 pr-4 font-body text-[13px] font-medium text-[#667085]">Type</th>
                    <th className="py-3 pr-4 font-body text-[13px] font-medium text-[#667085]">Qty</th>
                    <th className="py-3 pr-4 font-body text-[13px] font-medium text-[#667085]">Stock change</th>
                    <th className="py-3 font-body text-[13px] font-medium text-[#667085]">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.slice(0, 8).map((m) => (
                    <tr key={m.id} className="border-b border-line last:border-b-0 hover:bg-[#F9FAFB] transition-colors">
                      <td className="py-3 pr-4 font-body text-[15px] text-[#475467]">{formatDateTime(m.createdAt)}</td>
                      <td className="py-3 pr-4 font-body text-[15px] text-espresso">{m.itemName}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex px-2 py-0.5 rounded-full font-body text-[13px] ${m.type === "Stock In" ? "bg-[#EDF4E8] text-[#557245]" : m.type === "Stock Out" ? "bg-[#F6ECEA] text-[#A04A3A]" : "bg-[#FFFAEB] text-[#B54708]"}`}>{m.type}</span>
                      </td>
                      <td className="py-3 pr-4 font-body text-[15px] text-[#344054] tabular-nums">{formatStock(m.quantity)}</td>
                      <td className="py-3 pr-4 font-body text-[15px] text-[#475467] tabular-nums">{formatStock(m.stockBefore)} → {formatStock(m.stockAfter)}</td>
                      <td className="py-3 font-body text-[15px] text-[#667085]">{m.reason || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Add/Edit Modal */}
      <Modal open={formOpen} title={editing ? "Edit inventory item" : "Add inventory item"} onClose={closeForm} wide>
        <form onSubmit={submitItem} noValidate className="space-y-5">
          {draftNotice && <p className="font-body text-[14px] text-[#B54708] bg-[#FBF8EE] border border-[#E8DCC8] px-3 py-2">{draftNotice}</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="inv-name" className="block mb-2 font-body text-[14px] text-[#475467]">Item name</label>
              <input id="inv-name" value={form.name} onChange={(e) => setField("name", sanitizeNameLike(e.target.value))} onBlur={() => onBlur("name")} className={`${inputBase} ${touched.name && errors.name ? inputErr : inputOk}`} placeholder="e.g. Fresh Milk" />
              {touched.name && errors.name && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="inv-cat" className="block mb-2 font-body text-[14px] text-[#475467]">Category</label>
              <select id="inv-cat" value={form.category} onChange={(e) => setField("category", e.target.value as InventoryCategory | "")} onBlur={() => onBlur("category")} className={`${inputBase} ${touched.category && errors.category ? inputErr : inputOk}`}>
                <option value="">Select category</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              {touched.category && errors.category && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{errors.category}</p>}
            </div>
            <div>
              <label htmlFor="inv-unit" className="block mb-2 font-body text-[14px] text-[#475467]">Unit</label>
              <select id="inv-unit" value={form.unit} onChange={(e) => setField("unit", e.target.value as InventoryUnit | "")} onBlur={() => onBlur("unit")} className={`${inputBase} ${touched.unit && errors.unit ? inputErr : inputOk}`}>
                <option value="">Select unit</option>
                {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
              {touched.unit && errors.unit && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{errors.unit}</p>}
            </div>
            <div>
              <label htmlFor="inv-stock" className="block mb-2 font-body text-[14px] text-[#475467]">Current stock</label>
              <input id="inv-stock" inputMode="decimal" value={form.stock} onChange={(e) => setField("stock", normalizeDecimal(e.target.value))} onBlur={() => onBlur("stock")} className={`${inputBase} ${touched.stock && errors.stock ? inputErr : inputOk}`} placeholder="0" />
              {touched.stock && errors.stock && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{errors.stock}</p>}
            </div>
            <div>
              <label htmlFor="inv-reorder" className="block mb-2 font-body text-[14px] text-[#475467]">Reorder level</label>
              <input id="inv-reorder" inputMode="decimal" value={form.reorderLevel} onChange={(e) => setField("reorderLevel", normalizeDecimal(e.target.value))} onBlur={() => onBlur("reorderLevel")} className={`${inputBase} ${touched.reorderLevel && errors.reorderLevel ? inputErr : inputOk}`} placeholder="0" />
              <p className="mt-2 font-body text-[13px] text-[#98A2B3]">Item is marked low stock when stock is at or below this level.</p>
              {touched.reorderLevel && errors.reorderLevel && <p className="mt-1 font-body text-[14px] text-[#A04A3A]">{errors.reorderLevel}</p>}
            </div>
            <div>
              <label htmlFor="inv-cost" className="block mb-2 font-body text-[14px] text-[#475467]">Unit cost (PHP)</label>
              <input id="inv-cost" inputMode="decimal" value={form.unitCost} onChange={(e) => setField("unitCost", normalizeDecimal(e.target.value))} onBlur={() => onBlur("unitCost")} className={`${inputBase} ${touched.unitCost && errors.unitCost ? inputErr : inputOk}`} placeholder="0.00" />
              {touched.unitCost && errors.unitCost && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{errors.unitCost}</p>}
            </div>
          </div>
          <div>
            <label htmlFor="inv-supplier" className="block mb-2 font-body text-[14px] text-[#475467]">Supplier <span className="normal-case tracking-normal text-[#98A2B3]">(optional)</span></label>
            <input id="inv-supplier" value={form.supplier} onChange={(e) => setField("supplier", e.target.value.replace(/[^A-Za-z0-9\s\-'().,&]/g, "").replace(/\s{2,}/g, " ").replace(/^\s+/, ""))} onBlur={() => onBlur("supplier")} className={`${inputBase} ${touched.supplier && errors.supplier ? inputErr : inputOk}`} placeholder="e.g. Local Dairy Co." />
            {touched.supplier && errors.supplier && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{errors.supplier}</p>}
          </div>
          <div>
            <label htmlFor="inv-notes" className="block mb-2 font-body text-[14px] text-[#475467]">Notes <span className="normal-case tracking-normal text-[#98A2B3]">(optional)</span></label>
            <textarea id="inv-notes" rows={3} value={form.notes} onChange={(e) => setField("notes", e.target.value)} onBlur={() => onBlur("notes")} className={`${inputBase} ${touched.notes && errors.notes ? inputErr : inputOk} resize-y`} placeholder="Any useful detail about this item" />
            <div className="mt-2 flex justify-between gap-4">
              {touched.notes && errors.notes ? <p className="font-body text-[14px] text-[#A04A3A]">{errors.notes}</p> : <span />}
              <p className="font-body text-[13px] text-[#98A2B3]">{form.notes.length}/200</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-line flex-wrap">
            <p className="font-body text-[13px] text-[#98A2B3]">Draft is saved automatically while you type.</p>
            <div className="flex items-center gap-3">
              <button type="button" onClick={closeForm} className="px-5 py-3 font-body text-[14px] text-[#475467] hover:text-espresso transition-colors">Cancel</button>
              <button type="submit" disabled={saving} className="rounded-[10px] bg-moss px-5 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31] transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
                {saving ? "Saving..." : editing ? "Save changes" : "Add item"}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Stock movement modal */}
      <Modal open={moveOpen} title={moveTarget ? `Move stock: ${moveTarget.name}` : "Move stock"} onClose={() => { if (!moving) setMoveOpen(false); }}>
        {moveTarget && (
          <form onSubmit={submitMove} noValidate className="space-y-5">
            <div className="rounded-xl border border-line bg-[#F9FAFB] px-4 py-3 font-body text-[15px] text-[#475467]">
              Current stock: <span className="text-espresso font-medium">{formatStock(moveTarget.stock)} {moveTarget.unit}</span>
            </div>
            <div>
              <label htmlFor="move-type" className="block mb-2 font-body text-[14px] text-[#475467]">Movement type</label>
              <select id="move-type" value={moveForm.type} onChange={(e) => setMoveField("type", e.target.value as MovementType)} className={`${inputBase} ${inputOk}`}>
                <option value="Stock In">Stock In (add stock)</option>
                <option value="Stock Out">Stock Out (used/sold/wasted)</option>
                <option value="Adjustment">Adjustment (set counted stock)</option>
              </select>
              <p className="mt-2 font-body text-[13px] text-[#98A2B3]">
                {moveForm.type === "Adjustment" ? "Enter the actual counted stock level." : moveForm.type === "Stock In" ? "Enter quantity to add." : "Enter quantity to remove."}
              </p>
            </div>
            <div>
              <label htmlFor="move-qty" className="block mb-2 font-body text-[14px] text-[#475467]">{moveForm.type === "Adjustment" ? "Counted stock" : "Quantity"}</label>
              <input id="move-qty" inputMode="decimal" value={moveForm.quantity} onChange={(e) => setMoveField("quantity", normalizeDecimal(e.target.value))} onBlur={() => onMoveBlur("quantity")} className={`${inputBase} ${moveTouched.quantity && moveErrors.quantity ? inputErr : inputOk}`} placeholder="0" />
              {moveTouched.quantity && moveErrors.quantity && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{moveErrors.quantity}</p>}
            </div>
            <div>
              <label htmlFor="move-reason" className="block mb-2 font-body text-[14px] text-[#475467]">Reason <span className="normal-case tracking-normal text-[#98A2B3]">(optional)</span></label>
              <input id="move-reason" value={moveForm.reason} onChange={(e) => setMoveField("reason", e.target.value)} onBlur={() => onMoveBlur("reason")} className={`${inputBase} ${moveTouched.reason && moveErrors.reason ? inputErr : inputOk}`} placeholder={moveForm.type === "Stock In" ? "e.g. Delivery received" : moveForm.type === "Stock Out" ? "e.g. Daily usage" : "e.g. Manual count"} />
              <div className="mt-2 flex justify-between gap-4">
                {moveTouched.reason && moveErrors.reason ? <p className="font-body text-[14px] text-[#A04A3A]">{moveErrors.reason}</p> : <span />}
                <p className="font-body text-[13px] text-[#98A2B3]">{moveForm.reason.length}/120</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-line">
              <button type="button" onClick={() => { if (!moving) setMoveOpen(false); }} className="px-5 py-3 font-body text-[14px] text-[#475467] hover:text-espresso transition-colors">Cancel</button>
              <button type="submit" disabled={moving} className="rounded-[10px] bg-moss px-5 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31] transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
                {moving ? "Saving..." : "Record movement"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Detail modal */}
      <Modal open={!!detailItem} title="Inventory item details" onClose={() => setDetailItem(null)} wide>
        {detailItem && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div>
                <p className="text-[20px] font-semibold leading-snug tracking-[-0.01em] text-espresso">{detailItem.name}</p>
                <p className="mt-2 font-body text-[15px] text-[#667085]">{detailItem.notes || "No notes."}</p>
              </div>
              <span className={`inline-flex self-start px-3 py-1.5 rounded-full font-body text-[14px] ${statusBadge(detailItem.status)}`}>{detailItem.status}</span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-body text-[15px]">
              <div><p className="text-[13px] text-[#667085] mb-0.5">Category</p><p className="text-espresso">{detailItem.category}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Stock</p><p className="text-espresso tabular-nums">{formatStock(detailItem.stock)} {detailItem.unit}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Reorder level</p><p className="text-espresso tabular-nums">{formatStock(detailItem.reorderLevel)} {detailItem.unit}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Unit cost</p><p className="text-espresso tabular-nums">{formatPeso(detailItem.unitCost)}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Stock value</p><p className="text-espresso tabular-nums">{formatPeso(detailItem.stockValue)}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Supplier</p><p className="text-espresso">{detailItem.supplier || "-"}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Last updated</p><p className="text-espresso">{formatDateTime(detailItem.updatedAt)}</p></div>
              <div><p className="text-[13px] text-[#667085] mb-0.5">Date added</p><p className="text-espresso">{formatDate(detailItem.createdAt)}</p></div>
            </div>

            <div className="rounded-xl border border-line bg-[#F9FAFB] p-4">
              <p className="font-body text-[13px] font-medium text-[#667085] mb-3">Forecast snapshot</p>
              {selectedForecast ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-body text-[15px]">
                  <div><p className="text-[#667085]">Avg daily usage</p><p className="text-espresso mt-1">{formatStock(selectedForecast.avgDailyUsage)} {detailItem.unit} / day</p></div>
                  <div><p className="text-[#667085]">Days until stockout</p><p className="text-espresso mt-1">{selectedForecast.daysUntilStockout !== null ? `${formatStock(selectedForecast.daysUntilStockout)} days` : "No usage data"}</p></div>
                  <div><p className="text-[#667085]">Suggested reorder</p><p className="text-espresso mt-1">{selectedForecast.suggestedReorderQty > 0 ? `${formatStock(selectedForecast.suggestedReorderQty)} ${detailItem.unit}` : "No reorder needed"}</p></div>
                  <div><p className="text-[#667085]">Risk level</p><p className="mt-1"><span className={`inline-flex px-2 py-0.5 rounded-full text-[13px] ${riskBadge(selectedForecast.risk)}`}>{selectedForecast.risk}</span></p></div>
                </div>
              ) : (
                <p className="font-body text-[15px] text-[#667085]">Forecast data is not available for this item yet.</p>
              )}
            </div>

            <div>
              <p className="font-body text-[13px] font-medium text-[#667085] mb-3">Recent movements</p>
              {detailMovements.length === 0 ? (
                <p className="font-body text-[15px] text-[#667085]">No movements recorded for this item yet.</p>
              ) : (
                <div className="space-y-2">
                  {detailMovements.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 font-body text-[15px]">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[13px] ${m.type === "Stock In" ? "bg-[#EDF4E8] text-[#557245]" : m.type === "Stock Out" ? "bg-[#F6ECEA] text-[#A04A3A]" : "bg-[#FFFAEB] text-[#B54708]"}`}>{m.type}</span>
                        <span className="text-[#475467]">{m.reason || "-"}</span>
                      </div>
                      <div className="text-[#667085] tabular-nums">{formatStock(m.stockBefore)} → {formatStock(m.stockAfter)} <span className="text-[#98A2B3]">({formatDateTime(m.createdAt)})</span></div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-2 border-t border-line flex-wrap">
              <button type="button" onClick={() => { openMove(detailItem, "Stock In"); setDetailItem(null); }} className="rounded-[10px] bg-moss px-4 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31] transition-colors">Record movement</button>
              <button type="button" onClick={() => { openEdit(detailItem); setDetailItem(null); }} className="rounded-[10px] border border-line bg-white px-4 py-2.5 font-body text-[15px] text-[#475467] hover:border-[#98A2B3] hover:text-espresso transition-colors">Edit</button>
              <button type="button" onClick={() => setDetailItem(null)} className="px-4 py-2.5 font-body text-[15px] text-[#667085] hover:text-espresso">Close</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm modal */}
      <Modal open={confirm.open} title={confirm.title} onClose={() => { if (!confirming) setConfirm((c) => ({ ...c, open: false })); }}>
        <p className="font-body text-[16px] leading-[1.8] text-[#344054]">{confirm.message}</p>
        <div className="mt-8 flex items-center justify-end gap-3">
          <button type="button" onClick={() => setConfirm((c) => ({ ...c, open: false }))} disabled={confirming} className="px-5 py-3 font-body text-[14px] text-[#475467] hover:text-espresso disabled:opacity-50">Cancel</button>
          <button type="button" onClick={runConfirm} disabled={confirming} className="bg-[#A04A3A] px-5 py-3 font-body text-[14px] text-white hover:bg-[#8F3D2E] transition-colors disabled:opacity-60">
            {confirming ? "Processing..." : "Confirm"}
          </button>
        </div>
      </Modal>
    </AdminLayout>
  );
}
