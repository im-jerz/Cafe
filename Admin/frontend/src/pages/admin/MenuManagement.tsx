import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { Modal } from "../../components/ui/Modal";
import { ToastViewport, useToast } from "../../components/ui/Toast";
import { isAdminLoggedIn } from "../../lib/adminAuth";
import {
  createMenuItem,
  deleteMenuItem,
  fetchMenuItems,
  formatDate,
  formatPeso,
  resolveMenuImageUrl,
  updateMenuItem,
  uploadMenuImage,
} from "../../lib/menuStore";
import type { MenuCategory, MenuItem, MenuStatus } from "../../lib/menuStore";

type SortKey = "name" | "price" | "status" | "createdAt";
type SortDir = "asc" | "desc";

type FormState = {
  name: string;
  category: MenuCategory | "";
  price: string;
  status: MenuStatus;
  description: string;
  image: string;
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const CATEGORIES: MenuCategory[] = ["Coffee", "Pastries", "Non-Coffee", "Other"];
const PAGE_SIZE_OPTIONS = [5, 10, 20];

const emptyForm = (): FormState => ({
  name: "",
  category: "",
  price: "",
  status: "Available",
  description: "",
  image: "",
});

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  const name = form.name.trim();
  if (!name) errors.name = "Item name is required.";
  else if (name.length < 2) errors.name = "Item name must be at least 2 characters.";
  else if (name.length > 60) errors.name = "Item name must be 60 characters or less.";

  if (!form.category) errors.category = "Please select a category.";

  const price = form.price.trim();
  if (!price) errors.price = "Price is required.";
  else if (!/^\d+(\.\d{1,2})?$/.test(price)) errors.price = "Price must be a valid number with up to 2 decimal places.";
  else if (Number(price) <= 0) errors.price = "Price must be greater than 0.";
  else if (Number(price) > 99999) errors.price = "Price must be 99,999 or less.";

  if (!form.status) errors.status = "Status is required.";

  if (form.description.trim().length > 160) errors.description = "Description must be 160 characters or less.";

  return errors;
}

function normalizePriceInput(value: string) {
  // allow only digits and one dot, max 2 decimals
  let v = value.replace(/[^\d.]/g, "");
  const parts = v.split(".");
  if (parts.length > 2) v = parts[0] + "." + parts.slice(1).join("");
  const [whole, dec] = v.split(".");
  if (dec !== undefined) v = whole + "." + dec.slice(0, 2);
  return v;
}

export function MenuManagement() {
  const loggedIn = isAdminLoggedIn();
  const { toasts, show, remove } = useToast();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<MenuItem[]>([]);

  // table controls
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"All" | MenuCategory>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | MenuStatus>("All");
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [pageSize, setPageSize] = useState(5);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [visibleCols, setVisibleCols] = useState({ image: true, category: true, price: true, status: true, createdAt: true });

  // modals/form
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof FormState, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [imageError, setImageError] = useState("");

  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const [confirm, setConfirm] = useState<{ open: boolean; title: string; message: string; action: () => Promise<void> | void }>(
    { open: false, title: "", message: "", action: async () => {} }
  );
  const [confirming, setConfirming] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const refreshItems = async () => {
    const data = await fetchMenuItems();
    setItems(data);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await fetchMenuItems();
        if (alive) setItems(data);
      } catch (err) {
        if (alive) show("error", err instanceof Error ? err.message : "Could not load menu items.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => { setPage(1); }, [search, categoryFilter, statusFilter, pageSize]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = items.filter((it) => {
      const matchQ = !q || it.name.toLowerCase().includes(q) || it.category.toLowerCase().includes(q) || it.description.toLowerCase().includes(q);
      const matchCat = categoryFilter === "All" || it.category === categoryFilter;
      const matchStatus = statusFilter === "All" || it.status === statusFilter;
      return matchQ && matchCat && matchStatus;
    });
    list.sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "name") return a.name.localeCompare(b.name) * dir;
      if (sortKey === "price") return (a.price - b.price) * dir;
      if (sortKey === "status") return a.status.localeCompare(b.status) * dir;
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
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
    else { setSortKey(key); setSortDir(key === "createdAt" ? "desc" : "asc"); }
  };

  const sortMark = (key: SortKey) => sortKey !== key ? "\u2195" : sortDir === "asc" ? "\u2191" : "\u2193";

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm());
    setErrors({});
    setTouched({});
    setImageError("");
    setFormOpen(true);
  };

  const openEdit = (item: MenuItem) => {
    setEditing(item);
    setForm({ name: item.name, category: item.category, price: item.price.toFixed(2), status: item.status, description: item.description, image: item.image });
    setErrors({});
    setTouched({});
    setImageError("");
    setFormOpen(true);
  };

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    const next = { ...form, [key]: value };
    setForm(next);
    if (touched[key]) setErrors(validate(next));
  };

  const onBlur = (key: keyof FormState) => {
    const nextTouched = { ...touched, [key]: true };
    setTouched(nextTouched);
    setErrors(validate(form));
  };

  const onPickImage = async (file: File | null) => {
    if (!file) return;
    setImageError("");
    try {
      const imageUrl = await uploadMenuImage(file);
      const next = { ...form, image: imageUrl };
      setForm(next);
      if (touched.image) setErrors(validate(next));
      show("success", "Image uploaded and compressed successfully.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not upload image.";
      setImageError(msg);
      show("error", msg);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submitForm = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const nextErrors = validate(form);
    setErrors(nextErrors);
    setTouched({ name: true, category: true, price: true, status: true, description: true, image: true });
    if (Object.keys(nextErrors).length > 0) {
      show("error", "Please fix the highlighted fields before saving.");
      return;
    }
    setSaving(true);
    // small delay to show processing / prevent double-submit feel
    await new Promise((r) => setTimeout(r, 350));
    const payload = {
      name: form.name.trim(),
      category: form.category as MenuCategory,
      price: Number(form.price),
      status: form.status,
      description: form.description.trim(),
      image: form.image,
    };
    try {
      if (editing) {
        await updateMenuItem(editing.id, payload);
        show("success", "Menu item updated successfully.");
      } else {
        await createMenuItem(payload);
        show("success", "Menu item added successfully.");
      }
      await refreshItems();
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not save menu item.");
      setSaving(false);
      return;
    }
    setSaving(false);
    setFormOpen(false);
    setEditing(null);
  };

  const askDelete = (item: MenuItem) => {
    setConfirm({
      open: true,
      title: "Delete menu item",
      message: `Are you sure you want to delete "${item.name}"? This action cannot be undone.`,
      action: async () => {
        await deleteMenuItem(item.id);
        await refreshItems();
        setSelectedIds((ids) => ids.filter((id) => id !== item.id));
        show("success", "Menu item deleted successfully.");
      },
    });
  };

  const askBulkDelete = () => {
    if (selectedIds.length === 0) return;
    setConfirm({
      open: true,
      title: "Delete selected items",
      message: `Are you sure you want to delete ${selectedIds.length} selected item(s)? This action cannot be undone.`,
      action: async () => {
        await Promise.all(selectedIds.map((id) => deleteMenuItem(id)));
        await refreshItems();
        setSelectedIds([]);
        show("success", "Selected menu items deleted successfully.");
      },
    });
  };

  const runBulkStatus = async (status: MenuStatus) => {
    if (selectedIds.length === 0) return;
    try {
      const targets = items.filter((it) => selectedIds.includes(it.id));
      await Promise.all(targets.map((it) => updateMenuItem(it.id, {
        name: it.name, category: it.category, price: it.price, status, description: it.description, image: it.image,
      })));
      await refreshItems();
      setSelectedIds([]);
      show("success", `Selected items marked as ${status.toLowerCase()}.`);
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not update selected items.");
    }
  };

  const runConfirm = async () => {
    if (confirming) return;
    setConfirming(true);
    try {
      await confirm.action();
      setConfirm((c) => ({ ...c, open: false }));
    } finally {
      setConfirming(false);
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

  return (
    <AdminLayout title="Menu Management" subtitle="Manage the whole cafe menu — add, edit, organize, and update item availability.">
      <ToastViewport toasts={toasts} onClose={remove} />

      <div className="flex flex-col gap-5">
        <section className="rounded-2xl border border-line bg-white p-4 md:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 flex-1">
              <div>
                <label htmlFor="menu-search" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Search</label>
                <input id="menu-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, category..." className={`${inputBase} ${inputOk}`} />
              </div>
              <div>
                <label htmlFor="filter-category" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Category</label>
                <select id="filter-category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as "All" | MenuCategory)} className={`${inputBase} ${inputOk}`}>
                  <option value="All">All categories</option>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="filter-status" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Status</label>
                <select id="filter-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "All" | MenuStatus)} className={`${inputBase} ${inputOk}`}>
                  <option value="All">All statuses</option>
                  <option value="Available">Available</option>
                  <option value="Unavailable">Unavailable</option>
                </select>
              </div>
              <div>
                <label htmlFor="rows-per-page" className="mb-1.5 block font-body text-[14px] font-medium text-[#667085]">Rows per page</label>
                <select id="rows-per-page" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))} className={`${inputBase} ${inputOk}`}>
                  {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>{n} rows</option>)}
                </select>
              </div>
            </div>
            <button type="button" onClick={openAdd} className="rounded-[10px] bg-moss px-4 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31] transition-colors shrink-0">
              + Add menu item
            </button>
          </div>

          <div className="mt-4 pt-4 border-t border-line flex flex-wrap items-center gap-3 justify-between">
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
              <div className="absolute right-0 mt-2 w-52 rounded-xl border border-line bg-white p-3 shadow-[0_10px_30px_rgba(47,42,38,0.10)] z-20">
                {(Object.keys(visibleCols) as Array<keyof typeof visibleCols>).map((key) => (
                  <label key={key} className="flex items-center gap-2 py-1.5 font-body text-[15px] text-[#344054] capitalize">
                    <input type="checkbox" checked={visibleCols[key]} onChange={() => colToggle(key)} />
                    <span>{key === "createdAt" ? "Date added" : key}</span>
                  </label>
                ))}
              </div>
            </details>
          </div>
        </section>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E4E7EC] bg-[#F2F4F7] px-4 py-3">
            <span className="font-body text-[15px] text-espresso">{selectedIds.length} selected</span>
            <button type="button" onClick={() => runBulkStatus("Available")} className="font-body text-[14px] text-moss hover:underline">Mark available</button>
            <button type="button" onClick={() => runBulkStatus("Unavailable")} className="font-body text-[14px] text-[#475467] hover:underline">Mark unavailable</button>
            <button type="button" onClick={askBulkDelete} className="font-body text-[14px] text-[#A04A3A] hover:underline">Delete selected</button>
            <button type="button" onClick={() => setSelectedIds([])} className="ml-auto font-body text-[14px] text-[#667085] underline">Clear selection</button>
          </div>
        )}

        <div className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left bg-[#F9FAFB]">
                  <th className="py-3 px-4 w-12"><input type="checkbox" aria-label="Select all visible rows" checked={allVisibleSelected} onChange={toggleSelectAllVisible} /></th>
                  <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]">
                    <button type="button" onClick={() => toggleSort("name")} className="inline-flex items-center gap-2 hover:text-espresso">Name <span className="text-[12px]">{sortMark("name")}</span></button>
                  </th>
                  {visibleCols.image && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]">Image</th>}
                  {visibleCols.category && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]">Category</th>}
                  {visibleCols.price && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]">
                    <button type="button" onClick={() => toggleSort("price")} className="inline-flex items-center gap-2 hover:text-espresso">Price <span className="text-[12px]">{sortMark("price")}</span></button>
                  </th>}
                  {visibleCols.status && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]">
                    <button type="button" onClick={() => toggleSort("status")} className="inline-flex items-center gap-2 hover:text-espresso">Status <span className="text-[12px]">{sortMark("status")}</span></button>
                  </th>}
                  {visibleCols.createdAt && <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]">
                    <button type="button" onClick={() => toggleSort("createdAt")} className="inline-flex items-center gap-2 hover:text-espresso">Date added <span className="text-[12px]">{sortMark("createdAt")}</span></button>
                  </th>}
                  <th className="py-3 px-4 font-body text-[13px] font-medium text-[#667085]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-line animate-pulse">
                      <td className="py-4 px-4"><div className="h-4 w-4 bg-line/80" /></td>
                      <td className="py-4 px-4"><div className="h-4 w-40 bg-line/80" /></td>
                      {visibleCols.image && <td className="py-4 px-4"><div className="h-10 w-10 bg-line/80" /></td>}
                      {visibleCols.category && <td className="py-4 px-4"><div className="h-4 w-20 bg-line/80" /></td>}
                      {visibleCols.price && <td className="py-4 px-4"><div className="h-4 w-16 bg-line/80" /></td>}
                      {visibleCols.status && <td className="py-4 px-4"><div className="h-5 w-20 bg-line/80 rounded-full" /></td>}
                      {visibleCols.createdAt && <td className="py-4 px-4"><div className="h-4 w-24 bg-line/80" /></td>}
                      <td className="py-4 px-4"><div className="h-4 w-24 bg-line/80" /></td>
                    </tr>
                  ))
                ) : paged.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-14 px-6 text-center">
                      <p className="font-body text-[17px] font-medium text-espresso">{items.length === 0 ? "No menu items yet." : "No records found."}</p>
                      <p className="mt-3 font-body text-[15px] text-[#667085]">
                        {items.length === 0 ? "Add your first menu item to get started." : "Try a different search or filter."}
                      </p>
                      {items.length > 0 && (
                        <button type="button" onClick={clearAllFilters} className="mt-4 font-body text-[15px] text-clay underline underline-offset-4">Clear search and filters</button>
                      )}
                    </td>
                  </tr>
                ) : (
                  paged.map((item) => (
                    <tr key={item.id} className="border-b border-line last:border-b-0 hover:bg-[#F9FAFB] transition-colors cursor-pointer" onClick={() => setDetailItem(item)}>
                      <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" aria-label={`Select ${item.name}`} checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} />
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-body text-[15px] text-espresso">{item.name}</p>
                        <p className="font-body text-[14px] text-[#667085] mt-1 line-clamp-1 max-w-[260px]">{item.description || "No description"}</p>
                      </td>
                      {visibleCols.image && (
                        <td className="py-4 px-4">
                          {item.image ? (
                            <img src={resolveMenuImageUrl(item.image)} alt={item.name} className="h-11 w-11 rounded-lg object-cover border border-line bg-sand" />
                          ) : (
                            <div className="h-11 w-11 rounded-lg border border-line bg-sand/70 flex items-center justify-center font-body text-[12px] text-[#98A2B3]">No img</div>
                          )}
                        </td>
                      )}
                      {visibleCols.category && <td className="py-4 px-4 font-body text-[15px] text-[#475467]">{item.category}</td>}
                      {visibleCols.price && <td className="py-4 px-4 font-body text-[15px] text-[#344054] tabular-nums">{formatPeso(item.price)}</td>}
                      {visibleCols.status && (
                        <td className="py-4 px-4">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-full font-body text-[13px] ${item.status === "Available" ? "bg-[#EDF4E8] text-[#557245]" : "bg-[#F6ECEA] text-[#A04A3A]"}`}>
                            {item.status}
                          </span>
                        </td>
                      )}
                      {visibleCols.createdAt && <td className="py-4 px-4 font-body text-[15px] text-[#667085]">{formatDate(item.createdAt)}</td>}
                      <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-3">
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
          <div className="md:hidden p-4 space-y-3">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="rounded-xl border border-line bg-white p-4 animate-pulse space-y-3">
                  <div className="h-4 w-2/3 bg-line/80" />
                  <div className="h-3 w-1/2 bg-line/80" />
                  <div className="h-3 w-1/3 bg-line/80" />
                </div>
              ))
            ) : paged.length === 0 ? (
              <div className="py-10 text-center">
                <p className="font-body text-[17px] font-medium text-espresso">{items.length === 0 ? "No menu items yet." : "No records found."}</p>
                <p className="mt-2 font-body text-[15px] text-[#667085]">{items.length === 0 ? "Add your first menu item to get started." : "Try a different search or filter."}</p>
                {items.length > 0 && <button type="button" onClick={clearAllFilters} className="mt-4 font-body text-[15px] text-clay underline underline-offset-4">Clear search and filters</button>}
              </div>
            ) : (
              paged.map((item) => (
                <div key={item.id} className="rounded-xl border border-line bg-white p-4" onClick={() => setDetailItem(item)}>
                  <div className="flex items-start gap-3">
                    <input type="checkbox" aria-label={`Select ${item.name}`} checked={selectedIds.includes(item.id)} onChange={() => toggleSelect(item.id)} onClick={(e) => e.stopPropagation()} className="mt-1" />
                    {visibleCols.image && (item.image ? <img src={resolveMenuImageUrl(item.image)} alt={item.name} className="h-14 w-14 rounded-lg object-cover border border-line" /> : <div className="h-14 w-14 rounded-lg border border-line bg-sand/70 flex items-center justify-center font-body text-[12px] text-[#98A2B3]">No img</div>)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-body text-[16px] text-espresso">{item.name}</p>
                        {visibleCols.price && <span className="font-body text-[15px] text-[#344054] tabular-nums shrink-0">{formatPeso(item.price)}</span>}
                      </div>
                      {visibleCols.category && <p className="mt-1 font-body text-[14px] text-[#667085]">{item.category}</p>}
                      {visibleCols.status && <span className={`inline-flex mt-2 px-2.5 py-1 rounded-full font-body text-[13px] ${item.status === "Available" ? "bg-[#EDF4E8] text-[#557245]" : "bg-[#F6ECEA] text-[#A04A3A]"}`}>{item.status}</span>}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-4" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={() => openEdit(item)} className="font-body text-[14px] text-[#475467] underline underline-offset-4">Edit</button>
                    <button type="button" onClick={() => askDelete(item)} className="font-body text-[14px] text-[#A04A3A]/85 underline underline-offset-4">Delete</button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-b-2xl px-4 py-4 border-t border-line bg-[#F9FAFB]">
            <p className="font-body text-[15px] text-[#667085]">
              Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length} items
            </p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage === 1} className="rounded-[9px] border border-line bg-white px-3 py-2 font-body text-[14px] text-[#475467] disabled:opacity-40 hover:border-[#98A2B3] hover:text-espresso">Previous</button>
              <span className="font-body text-[15px] text-[#475467] px-2">Page {safePage} of {totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage === totalPages} className="rounded-[9px] border border-line bg-white px-3 py-2 font-body text-[14px] text-[#475467] disabled:opacity-40 hover:border-[#98A2B3] hover:text-espresso">Next</button>
            </div>
          </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal open={formOpen} title={editing ? "Edit menu item" : "Add menu item"} onClose={() => { if (!saving) setFormOpen(false); }} wide>
        <form onSubmit={submitForm} noValidate className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="item-name" className="block mb-2 font-body text-[14px] text-[#475467]">Item name</label>
              <input id="item-name" value={form.name} onChange={(e) => setField("name", e.target.value)} onBlur={() => onBlur("name")} className={`${inputBase} ${touched.name && errors.name ? inputErr : inputOk}`} placeholder="e.g. Café Latte" />
              {touched.name && errors.name && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="item-category" className="block mb-2 font-body text-[14px] text-[#475467]">Category</label>
              <select id="item-category" value={form.category} onChange={(e) => setField("category", e.target.value as MenuCategory | "")} onBlur={() => onBlur("category")} className={`${inputBase} ${touched.category && errors.category ? inputErr : inputOk}`}>
                <option value="">Select category</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              {touched.category && errors.category && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{errors.category}</p>}
            </div>
            <div>
              <label htmlFor="item-price" className="block mb-2 font-body text-[14px] text-[#475467]">Price (PHP)</label>
              <input id="item-price" inputMode="decimal" value={form.price} onChange={(e) => setField("price", normalizePriceInput(e.target.value))} onBlur={() => onBlur("price")} className={`${inputBase} ${touched.price && errors.price ? inputErr : inputOk}`} placeholder="0.00" />
              {touched.price && errors.price && <p className="mt-2 font-body text-[14px] text-[#A04A3A]">{errors.price}</p>}
            </div>
            <div>
              <label htmlFor="item-status" className="block mb-2 font-body text-[14px] text-[#475467]">Status</label>
              <select id="item-status" value={form.status} onChange={(e) => setField("status", e.target.value as MenuStatus)} className={`${inputBase} ${inputOk}`}>
                <option value="Available">Available</option>
                <option value="Unavailable">Unavailable</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="item-description" className="block mb-2 font-body text-[14px] text-[#475467]">Description <span className="normal-case tracking-normal text-[#98A2B3]">(optional)</span></label>
            <textarea id="item-description" rows={3} value={form.description} onChange={(e) => setField("description", e.target.value)} onBlur={() => onBlur("description")} className={`${inputBase} ${touched.description && errors.description ? inputErr : inputOk} resize-y`} placeholder="Short description of the item" />
            <div className="mt-2 flex justify-between gap-4">
              {touched.description && errors.description ? <p className="font-body text-[14px] text-[#A04A3A]">{errors.description}</p> : <span />}
              <p className="font-body text-[13px] text-[#98A2B3]">{form.description.length}/160</p>
            </div>
          </div>

          <div>
            <label className="block mb-2 font-body text-[14px] text-[#475467]">Image <span className="normal-case tracking-normal text-[#98A2B3]">(optional, JPG/PNG/WEBP, max 2MB)</span></label>
            <div className="flex items-start gap-4 flex-wrap">
              {form.image ? (
                <img src={resolveMenuImageUrl(form.image)} alt="Preview" className="h-24 w-24 rounded-xl object-cover border border-line bg-sand" />
              ) : (
                <div className="h-24 w-24 rounded-xl border border-line bg-sand/60 flex items-center justify-center font-body text-[13px] text-[#98A2B3]">No image</div>
              )}
              <div className="space-y-2">
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onPickImage(e.target.files?.[0] ?? null)} className="block font-body text-[15px] text-[#475467]" />
                {form.image && <button type="button" onClick={() => setForm((f) => ({ ...f, image: "" }))} className="font-body text-[14px] text-[#A04A3A] underline underline-offset-4">Remove image</button>}
                <p className="font-body text-[13px] text-[#98A2B3]">Image is compressed before saving.</p>
                {imageError && <p className="font-body text-[14px] text-[#A04A3A]">{imageError}</p>}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-line">
            <button type="button" onClick={() => { if (!saving) setFormOpen(false); }} className="px-5 py-3 font-body text-[14px] text-[#475467] hover:text-espresso transition-colors">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-[10px] bg-moss px-5 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31] transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
              {saving ? "Saving..." : editing ? "Save changes" : "Add item"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal open={!!detailItem} title="Menu item details" onClose={() => setDetailItem(null)}>
        {detailItem && (
          <div className="space-y-5">
            {detailItem.image ? (
              <img src={resolveMenuImageUrl(detailItem.image)} alt={detailItem.name} className="w-full max-h-[280px] rounded-xl object-cover border border-line" />
            ) : (
              <div className="w-full h-[180px] rounded-xl border border-line bg-sand/60 flex items-center justify-center font-body text-[15px] text-[#98A2B3]">No image</div>
            )}
            <div>
              <p className="text-[20px] font-semibold leading-snug tracking-[-0.01em] text-espresso">{detailItem.name}</p>
              <p className="mt-2 font-body text-[15px] text-[#667085]">{detailItem.description || "No description."}</p>
            </div>
            <div className="grid grid-cols-2 gap-4 font-body text-[15px]">
              <div><p className="text-[13px] text-[#98A2B3] mb-1">Category</p><p className="text-espresso">{detailItem.category}</p></div>
              <div><p className="text-[13px] text-[#98A2B3] mb-1">Price</p><p className="text-espresso tabular-nums">{formatPeso(detailItem.price)}</p></div>
              <div><p className="text-[13px] text-[#98A2B3] mb-1">Status</p><p className={detailItem.status === "Available" ? "text-moss" : "text-[#A04A3A]"}>{detailItem.status}</p></div>
              <div><p className="text-[13px] text-[#98A2B3] mb-1">Date added</p><p className="text-espresso">{formatDate(detailItem.createdAt)}</p></div>
            </div>
            <div className="flex gap-3 pt-2 border-t border-line">
              <button type="button" onClick={() => { openEdit(detailItem); setDetailItem(null); }} className="rounded-[10px] bg-moss px-4 py-2.5 font-body text-[15px] font-medium text-white hover:bg-[#844C31] transition-colors">Edit</button>
              <button type="button" onClick={() => setDetailItem(null)} className="px-5 py-3 font-body text-[14px] text-[#475467] hover:text-espresso">Close</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Modal */}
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






