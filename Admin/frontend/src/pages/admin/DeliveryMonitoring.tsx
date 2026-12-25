import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { Modal } from "../../components/ui/Modal";
import { ToastViewport, useToast } from "../../components/ui/Toast";
import { isAdminLoggedIn } from "../../lib/adminAuth";

type DeliveryOrder = {
  id: string;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  notes?: string;
  items: Array<{ name: string; price: number; qty: number }>;
  subtotal: number;
  status: "Pending" | "Confirmed" | "Out for Delivery" | "Completed" | string;
  assignedRiderId?: string;
  assignedRiderName?: string;
  assignedRiderPhone?: string;
  deliveryProof?: string;
  deliveryProofs?: string[];
  deliveredAt?: string;
  deliveredByRiderName?: string;
};

type SortKey = "createdAt" | "customerName" | "status" | "subtotal" | "assignedRiderName";
type SortDir = "asc" | "desc";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001";

function peso(n: number) {
  return `PHP ${Number(n || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDate(iso?: string) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusBadge(status: string) {
  const base = "inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium border";
  if (status === "Completed") return `${base} bg-[#ECF7EE] text-[#2F6B3F] border-[#CFE3D2]`;
  if (status === "Out for Delivery") return `${base} bg-[#EEF5FC] text-[#2F5F8F] border-[#D5E4F3]`;
  if (status === "Confirmed") return `${base} bg-[#FFF8E8] text-[#8A6508] border-[#F0E1A8]`;
  return `${base} bg-[#FDECEC] text-[#A63A2B] border-[#F3D2CD]`;
}

function itemsSummary(items: DeliveryOrder["items"]) {
  if (!Array.isArray(items) || items.length === 0) return "-";
  return items.map((i) => `${i.qty}x ${i.name}`).join(", ");
}

function getProofs(r: DeliveryOrder): string[] {
  if (Array.isArray(r.deliveryProofs) && r.deliveryProofs.length > 0) return r.deliveryProofs;
  if (r.deliveryProof) return [r.deliveryProof];
  return [];
}

export function DeliveryMonitoring() {
  const loggedIn = isAdminLoggedIn();
  const { toasts, show, remove } = useToast();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<DeliveryOrder[]>([]);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [riderFilter, setRiderFilter] = useState("All");

  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<string[]>([]);
  const [detail, setDetail] = useState<DeliveryOrder | null>(null);
  const [proofPreview, setProofPreview] = useState<{ urls: string[]; index: number; title: string } | null>(null);
  const [visibleCols, setVisibleCols] = useState({
    customer: true,
    rider: true,
    total: true,
    status: true,
    createdAt: true,
    deliveredAt: true,
  });

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/orders`);
      if (!res.ok) throw new Error("failed");
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setRows(list as DeliveryOrder[]);
    } catch {
      setError("Could not load delivery data. Make sure the Admin backend is running.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, riderFilter, pageSize]);

  const riderOptions = useMemo(() => {
    const names = Array.from(
      new Set(rows.map((r) => (r.assignedRiderName || "").trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));
    return ["All", ...names, "Unassigned"];
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows.filter((r) => {
      const hay = [
        r.id,
        r.customerName,
        r.phone,
        r.address,
        r.status,
        r.assignedRiderName || "",
        r.deliveredByRiderName || "",
        itemsSummary(r.items),
      ]
        .join(" ")
        .toLowerCase();
      const matchQ = !q || hay.includes(q);
      const matchStatus = statusFilter === "All" || r.status === statusFilter;
      const riderName = (r.assignedRiderName || "").trim();
      const matchRider =
        riderFilter === "All" ||
        (riderFilter === "Unassigned" ? !riderName : riderName === riderFilter);
      return matchQ && matchStatus && matchRider;
    });

    list.sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "subtotal") return (Number(a.subtotal) - Number(b.subtotal)) * dir;
      if (sortKey === "createdAt") return (+new Date(a.createdAt || 0) - +new Date(b.createdAt || 0)) * dir;
      const av = String(a[sortKey] || "").toLowerCase();
      const bv = String(b[sortKey] || "").toLowerCase();
      return av.localeCompare(bv) * dir;
    });
    return list;
  }, [rows, search, statusFilter, riderFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  useEffect(() => {
    // drop selections that no longer exist in filtered set
    setSelected((prev) => prev.filter((id) => filtered.some((r) => r.id === id)));
  }, [filtered]);

  const activeFilters = [
    search.trim()
      ? { key: "search", label: `Search: "${search.trim()}"`, clear: () => setSearch("") }
      : null,
    statusFilter !== "All"
      ? { key: "status", label: `Status: ${statusFilter}`, clear: () => setStatusFilter("All") }
      : null,
    riderFilter !== "All"
      ? { key: "rider", label: `Rider: ${riderFilter}`, clear: () => setRiderFilter("All") }
      : null,
  ].filter(Boolean) as Array<{ key: string; label: string; clear: () => void }>;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir(key === "createdAt" ? "desc" : "asc");
    }
  };

  const sortMark = (key: SortKey) =>
    sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : "";

  const allPagedSelected = paged.length > 0 && paged.every((r) => selected.includes(r.id));

  const toggleSelectAllPaged = () => {
    if (allPagedSelected) {
      setSelected((prev) => prev.filter((id) => !paged.some((r) => r.id === id)));
    } else {
      setSelected((prev) => Array.from(new Set([...prev, ...paged.map((r) => r.id)])));
    }
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const exportSelectedCsv = () => {
    const rowsToExport = filtered.filter((r) => selected.includes(r.id));
    if (rowsToExport.length === 0) {
      show("warning", "Select at least one delivery to export.");
      return;
    }
    const header = ["Order ID", "Customer", "Phone", "Address", "Rider", "Status", "Total", "Created At", "Delivered At", "Proof"];
    const escape = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = rowsToExport.map((r) =>
      [
        r.id,
        r.customerName,
        r.phone,
        r.address,
        r.assignedRiderName || "",
        r.status,
        Number(r.subtotal || 0).toFixed(2),
        fmtDate(r.createdAt),
        fmtDate(r.deliveredAt),
        getProofs(r).map((p) => `${API_BASE}${p}`).join(" | "),
      ]
        .map((v) => escape(String(v)))
        .join(","),
    );
    const csv = [header.map(escape).join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `deliveries-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    show("success", `Exported ${rowsToExport.length} delivery record(s).`);
  };

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setRiderFilter("All");
  };

  if (!loggedIn) return <Navigate to="/login" replace />;

  const counts = {
    total: rows.length,
    pending: rows.filter((r) => r.status === "Pending").length,
    outForDelivery: rows.filter((r) => r.status === "Out for Delivery").length,
    completed: rows.filter((r) => r.status === "Completed").length,
  };

  return (
    <AdminLayout
      title="Delivery Monitoring"
      subtitle="Track delivery status, assigned riders, and proof of delivery."
      actions={
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-[#DCD5CB] bg-white px-4 py-2.5 text-[14px] font-medium text-[#4F4135] hover:bg-[#F8F6F2]"
        >
          Refresh
        </button>
      }
    >
      <ToastViewport toasts={toasts} onClose={remove} />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <SummaryCard label="Total orders" value={String(counts.total)} />
        <SummaryCard label="Pending" value={String(counts.pending)} tone="warn" />
        <SummaryCard label="Out for delivery" value={String(counts.outForDelivery)} tone="info" />
        <SummaryCard label="Completed" value={String(counts.completed)} tone="ok" />
      </div>

      <div className="rounded-2xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="p-4 md:p-5 border-b border-line space-y-4">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-end">
            <div className="flex-1">
              <label htmlFor="delivery-search" className="block mb-1.5 text-[13px] font-medium text-[#344054]">Search</label>
              <input
                id="delivery-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order ID, customer, phone, address, rider..."
                className="w-full rounded-lg border border-[#DCD5CB] bg-white px-3.5 py-2.5 text-[14px] text-[#2C1E12] outline-none focus:border-[#9A5A3A]"
              />
            </div>
            <div className="w-full lg:w-[220px]">
              <label htmlFor="delivery-status" className="block mb-1.5 text-[13px] font-medium text-[#344054]">Status</label>
              <select
                id="delivery-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-lg border border-[#DCD5CB] bg-white px-3.5 py-2.5 text-[14px] text-[#2C1E12] outline-none focus:border-[#9A5A3A]"
              >
                {["All", "Pending", "Confirmed", "Out for Delivery", "Completed"].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="w-full lg:w-[220px]">
              <label htmlFor="delivery-rider" className="block mb-1.5 text-[13px] font-medium text-[#344054]">Rider</label>
              <select
                id="delivery-rider"
                value={riderFilter}
                onChange={(e) => setRiderFilter(e.target.value)}
                className="w-full rounded-lg border border-[#DCD5CB] bg-white px-3.5 py-2.5 text-[14px] text-[#2C1E12] outline-none focus:border-[#9A5A3A]"
              >
                {riderOptions.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="w-full lg:w-[140px]">
              <label htmlFor="delivery-page-size" className="block mb-1.5 text-[13px] font-medium text-[#344054]">Rows per page</label>
              <select
                id="delivery-page-size"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DCD5CB] bg-white px-3.5 py-2.5 text-[14px] text-[#2C1E12] outline-none focus:border-[#9A5A3A]"
              >
                {[10, 20, 50].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {activeFilters.length > 0 ? (
                <>
                  <span className="text-[13px] text-[#667085]">Active filters:</span>
                  {activeFilters.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={f.clear}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#E6D9D2] bg-[#FBF6F3] px-2.5 py-1 text-[12px] text-[#7A4A38]"
                      title="Remove filter"
                    >
                      <span>{f.label}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                  <button type="button" onClick={clearFilters} className="text-[13px] font-medium text-[#9A5A3A] hover:underline">
                    Clear all
                  </button>
                </>
              ) : (
                <span className="text-[13px] text-[#667085]">Showing all deliveries.</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <details className="relative">
                <summary className="list-none cursor-pointer rounded-lg border border-[#DCD5CB] bg-white px-3 py-2 text-[13px] font-medium text-[#4F4135] hover:bg-[#F8F6F2]">
                  Columns
                </summary>
                <div className="absolute right-0 mt-2 z-10 w-52 rounded-xl border border-line bg-white p-3 shadow-lg">
                  {([
                    ["customer", "Customer"],
                    ["rider", "Rider"],
                    ["total", "Total"],
                    ["status", "Status"],
                    ["createdAt", "Placed at"],
                    ["deliveredAt", "Delivered at"],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 py-1.5 text-[13px] text-[#344054]">
                      <input
                        type="checkbox"
                        checked={visibleCols[key]}
                        onChange={(e) => setVisibleCols((p) => ({ ...p, [key]: e.target.checked }))}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </details>

              <button
                type="button"
                onClick={exportSelectedCsv}
                className="rounded-lg border border-[#DCD5CB] bg-white px-3 py-2 text-[13px] font-medium text-[#4F4135] hover:bg-[#F8F6F2]"
                title="Export selected rows as CSV"
              >
                Export selected ({selected.length})
              </button>
            </div>
          </div>
        </div>

        {error && <p className="px-5 py-4 text-[14px] text-[#B42318] border-b border-line bg-[#FEF3F2]">{error}</p>}

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="bg-[#FCFAF8] border-b border-line">
              <tr className="text-[12px] uppercase tracking-[0.08em] text-[#667085]">
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={allPagedSelected}
                    onChange={toggleSelectAllPaged}
                    aria-label="Select all rows on this page"
                    title="Select all on this page"
                  />
                </th>
                <th className="px-4 py-3 font-semibold">Order</th>
                {visibleCols.customer && <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => toggleSort("customerName")} className="hover:text-[#2C1E12]" title="Sort by customer">Customer{sortMark("customerName")}</button></th>}
                {visibleCols.rider && <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => toggleSort("assignedRiderName")} className="hover:text-[#2C1E12]" title="Sort by rider">Rider{sortMark("assignedRiderName")}</button></th>}
                {visibleCols.total && <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => toggleSort("subtotal")} className="hover:text-[#2C1E12]" title="Sort by total">Total{sortMark("subtotal")}</button></th>}
                {visibleCols.status && <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => toggleSort("status")} className="hover:text-[#2C1E12]" title="Sort by status">Status{sortMark("status")}</button></th>}
                {visibleCols.createdAt && <th className="px-4 py-3 font-semibold"><button type="button" onClick={() => toggleSort("createdAt")} className="hover:text-[#2C1E12]" title="Sort by placed date">Placed at{sortMark("createdAt")}</button></th>}
                {visibleCols.deliveredAt && <th className="px-4 py-3 font-semibold">Delivered at</th>}
                <th className="px-4 py-3 font-semibold">Proof</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b border-line animate-pulse">
                    <td className="px-4 py-4"><div className="h-4 w-4 rounded bg-[#ECE7E1]" /></td>
                    <td className="px-4 py-4"><div className="h-4 w-24 rounded bg-[#ECE7E1]" /></td>
                    {visibleCols.customer && <td className="px-4 py-4"><div className="h-4 w-32 rounded bg-[#ECE7E1]" /></td>}
                    {visibleCols.rider && <td className="px-4 py-4"><div className="h-4 w-28 rounded bg-[#ECE7E1]" /></td>}
                    {visibleCols.total && <td className="px-4 py-4"><div className="h-4 w-20 rounded bg-[#ECE7E1]" /></td>}
                    {visibleCols.status && <td className="px-4 py-4"><div className="h-6 w-24 rounded-full bg-[#ECE7E1]" /></td>}
                    {visibleCols.createdAt && <td className="px-4 py-4"><div className="h-4 w-28 rounded bg-[#ECE7E1]" /></td>}
                    {visibleCols.deliveredAt && <td className="px-4 py-4"><div className="h-4 w-28 rounded bg-[#ECE7E1]" /></td>}
                    <td className="px-4 py-4"><div className="h-10 w-10 rounded bg-[#ECE7E1]" /></td>
                  </tr>
                ))
              ) : paged.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-14 text-center">
                    <p className="text-[16px] font-medium text-[#344054]">
                      {rows.length === 0 ? "No delivery records found." : "No results match your search or filters."}
                    </p>
                    <p className="mt-2 text-[14px] text-[#667085]">
                      {rows.length === 0
                        ? "Delivery orders will appear here once customers place orders."
                        : "Try adjusting your search or filters."}
                    </p>
                    {rows.length > 0 && (
                      <button type="button" onClick={clearFilters} className="mt-4 rounded-lg border border-[#DCD5CB] bg-white px-4 py-2 text-[14px] font-medium text-[#4F4135] hover:bg-[#F8F6F2]">
                        Clear search & filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                paged.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b border-line hover:bg-[#FCFAF8] cursor-pointer"
                    onClick={() => setDetail(r)}
                  >
                    <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.includes(r.id)}
                        onChange={() => toggleSelect(r.id)}
                        aria-label={`Select order ${r.id}`}
                      />
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-[14px] font-medium text-[#2C1E12]">{r.id}</p>
                      <p className="mt-0.5 text-[12px] text-[#667085] line-clamp-1 max-w-[220px]">{itemsSummary(r.items)}</p>
                    </td>
                    {visibleCols.customer && (
                      <td className="px-4 py-4">
                        <p className="text-[14px] text-[#344054]">{r.customerName || "-"}</p>
                        <p className="mt-0.5 text-[12px] text-[#667085]">{r.phone || "-"}</p>
                      </td>
                    )}
                    {visibleCols.rider && (
                      <td className="px-4 py-4 text-[14px] text-[#344054]">
                        {r.assignedRiderName || <span className="text-[#98A2B3]">Unassigned</span>}
                      </td>
                    )}
                    {visibleCols.total && <td className="px-4 py-4 text-[14px] text-[#344054] tabular-nums">{peso(Number(r.subtotal || 0))}</td>}
                    {visibleCols.status && (
                      <td className="px-4 py-4">
                        <span className={statusBadge(r.status)}>{r.status}</span>
                      </td>
                    )}
                    {visibleCols.createdAt && <td className="px-4 py-4 text-[14px] text-[#667085] whitespace-nowrap">{fmtDate(r.createdAt)}</td>}
                    {visibleCols.deliveredAt && <td className="px-4 py-4 text-[14px] text-[#667085] whitespace-nowrap">{fmtDate(r.deliveredAt)}</td>}
                    <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                      {(() => {
                        const proofs = getProofs(r);
                        if (proofs.length === 0) return <span className="text-[13px] text-[#98A2B3]">—</span>;
                        return (
                          <button
                            type="button"
                            onClick={() => setProofPreview({ urls: proofs, index: 0, title: `Delivery proof • ${r.id}` })}
                            className="inline-flex items-center gap-2"
                            title="View delivery proof"
                          >
                            <img src={`${API_BASE}${proofs[0]}`} alt="Delivery proof" className="h-10 w-10 rounded-md border border-[#E6E1DA] object-cover bg-[#F7F7F5]" />
                            {proofs.length > 1 && <span className="text-[12px] text-[#667085]">+{proofs.length - 1}</span>}
                          </button>
                        );
                      })()}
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
              <div key={i} className="rounded-xl border border-line p-4 animate-pulse space-y-3">
                <div className="h-4 w-28 bg-[#ECE7E1] rounded" />
                <div className="h-4 w-40 bg-[#ECE7E1] rounded" />
                <div className="h-4 w-24 bg-[#ECE7E1] rounded" />
              </div>
            ))
          ) : paged.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-[15px] font-medium text-[#344054]">
                {rows.length === 0 ? "No delivery records found." : "No results match your search or filters."}
              </p>
              <p className="mt-2 text-[14px] text-[#667085]">
                {rows.length === 0 ? "Delivery orders will appear here once customers place orders." : "Try adjusting your search or filters."}
              </p>
              {rows.length > 0 && (
                <button type="button" onClick={clearFilters} className="mt-4 rounded-lg border border-[#DCD5CB] bg-white px-4 py-2 text-[14px] font-medium text-[#4F4135]">
                  Clear search & filters
                </button>
              )}
            </div>
          ) : (
            paged.map((r) => (
              <div key={r.id} className="rounded-xl border border-line p-4 bg-white" onClick={() => setDetail(r)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={selected.includes(r.id)}
                      onChange={() => toggleSelect(r.id)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Select order ${r.id}`}
                      className="mt-1"
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#2C1E12]">{r.id}</p>
                      <p className="mt-1 text-[14px] text-[#344054]">{r.customerName || "-"}</p>
                      <p className="mt-0.5 text-[13px] text-[#667085]">{r.assignedRiderName || "Unassigned rider"}</p>
                    </div>
                  </div>
                  <span className={statusBadge(r.status)}>{r.status}</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[13px] text-[#667085]">
                  <p><span className="text-[#98A2B3]">Total:</span> <span className="text-[#344054]">{peso(Number(r.subtotal || 0))}</span></p>
                  <p><span className="text-[#98A2B3]">Placed:</span> <span className="text-[#344054]">{fmtDate(r.createdAt)}</span></p>
                </div>
                {(() => {
                  const proofs = getProofs(r);
                  if (proofs.length === 0) return null;
                  return (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setProofPreview({ urls: proofs, index: 0, title: `Delivery proof • ${r.id}` }); }}
                        className="inline-flex items-center gap-2 text-[13px] font-medium text-[#9A5A3A] underline underline-offset-2"
                      >
                        View proof photo{proofs.length > 1 ? "s" : ""}
                      </button>
                    </div>
                  );
                })()}
              </div>
            ))
          )}
        </div>

        {/* Footer / pagination */}
        <div className="px-4 md:px-5 py-4 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-[13px] text-[#667085]">
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length} deliveries
            {selected.length > 0 ? ` • ${selected.length} selected` : ""}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="rounded-lg border border-[#DCD5CB] bg-white px-3 py-2 text-[13px] font-medium text-[#4F4135] disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-[13px] text-[#667085] min-w-[90px] text-center">Page {safePage} of {totalPages}</span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="rounded-lg border border-[#DCD5CB] bg-white px-3 py-2 text-[13px] font-medium text-[#4F4135] disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `Delivery ${detail.id}` : "Delivery"}
        wide
      >
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <span className={statusBadge(detail.status)}>{detail.status}</span>
              <span className="text-[13px] text-[#667085]">Placed: {fmtDate(detail.createdAt)}</span>
              {detail.deliveredAt && <span className="text-[13px] text-[#667085]">Delivered: {fmtDate(detail.deliveredAt)}</span>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Info label="Customer" value={detail.customerName || "-"} />
              <Info label="Phone" value={detail.phone || "-"} />
              <Info label="Assigned rider" value={detail.assignedRiderName || "Unassigned"} />
              <Info label="Delivered by" value={detail.deliveredByRiderName || (detail.status === "Completed" ? (detail.assignedRiderName || "-") : "-")} />
            </div>

            <div>
              <p className="text-[12px] font-semibold tracking-[0.08em] uppercase text-[#667085] mb-1.5">Delivery address</p>
              <p className="text-[14px] leading-[1.7] text-[#344054]">{detail.address || "-"}</p>
            </div>

            {detail.notes && (
              <div>
                <p className="text-[12px] font-semibold tracking-[0.08em] uppercase text-[#667085] mb-1.5">Notes</p>
                <p className="text-[14px] leading-[1.7] text-[#344054]">{detail.notes}</p>
              </div>
            )}

            <div>
              <p className="text-[12px] font-semibold tracking-[0.08em] uppercase text-[#667085] mb-2">Items</p>
              <div className="rounded-xl border border-line overflow-hidden">
                {Array.isArray(detail.items) && detail.items.length > 0 ? (
                  detail.items.map((it, i) => (
                    <div key={i} className="flex items-center justify-between gap-4 px-4 py-3 border-b border-line last:border-b-0 text-[14px]">
                      <span className="text-[#344054]">{it.qty}x {it.name}</span>
                      <span className="text-[#667085] tabular-nums">{peso(Number(it.price || 0) * Number(it.qty || 0))}</span>
                    </div>
                  ))
                ) : (
                  <p className="px-4 py-3 text-[14px] text-[#667085]">No items.</p>
                )}
                <div className="flex items-center justify-between gap-4 px-4 py-3 bg-[#FCFAF8] text-[14px]">
                  <span className="font-medium text-[#344054]">Total</span>
                  <span className="font-semibold text-[#2C1E12] tabular-nums">{peso(Number(detail.subtotal || 0))}</span>
                </div>
              </div>
            </div>

            <div>
              <p className="text-[12px] font-semibold tracking-[0.08em] uppercase text-[#667085] mb-2">Delivery proof</p>
              {(() => {
                const proofs = getProofs(detail);
                if (proofs.length === 0) {
                  return (
                    <p className="text-[14px] text-[#667085]">
                      {detail.status === "Completed"
                        ? "No proof image attached."
                        : "No delivery proof yet. The rider will upload proof when marking this order as delivered."}
                    </p>
                  );
                }
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-3">
                      {proofs.map((p, idx) => (
                        <button
                          key={`${detail.id}-modal-proof-${idx}`}
                          type="button"
                          onClick={() => setProofPreview({ urls: proofs, index: idx, title: `Delivery proof • ${detail.id}` })}
                          className="inline-block rounded-xl focus:outline-none focus:ring-2 focus:ring-[#9A5A3A]/40"
                          title="View proof"
                        >
                          <img
                            src={`${API_BASE}${p}`}
                            alt={`Delivery proof ${idx + 1}`}
                            className="h-40 w-40 rounded-xl border border-[#E6E1DA] object-cover bg-[#F7F7F5] hover:opacity-95 transition"
                          />
                        </button>
                      ))}
                    </div>
                    <p className="text-[13px] text-[#667085]">
                      Marked delivered by {detail.deliveredByRiderName || detail.assignedRiderName || "rider"}
                      {detail.deliveredAt ? ` on ${fmtDate(detail.deliveredAt)}` : ""}. Click a photo to view larger.
                    </p>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!proofPreview}
        onClose={() => setProofPreview(null)}
        title={proofPreview?.title || "Delivery proof"}
        wide
      >
        {proofPreview && proofPreview.urls.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-center bg-[#F7F7F5] rounded-xl border border-[#E6E1DA] min-h-[280px] p-3">
              <img
                src={`${API_BASE}${proofPreview.urls[proofPreview.index]}`}
                alt={`Delivery proof ${proofPreview.index + 1}`}
                className="max-h-[70vh] w-auto max-w-full object-contain rounded-lg"
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] text-[#667085]">
                Photo {proofPreview.index + 1} of {proofPreview.urls.length}
              </p>
              {proofPreview.urls.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setProofPreview((p) =>
                        p ? { ...p, index: (p.index - 1 + p.urls.length) % p.urls.length } : p,
                      )
                    }
                    className="rounded-lg border border-[#DCD5CB] bg-white px-3 py-2 text-[13px] font-medium text-[#4F4135] hover:bg-[#F8F6F2]"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setProofPreview((p) => (p ? { ...p, index: (p.index + 1) % p.urls.length } : p))
                    }
                    className="rounded-lg border border-[#DCD5CB] bg-white px-3 py-2 text-[13px] font-medium text-[#4F4135] hover:bg-[#F8F6F2]"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}

function SummaryCard({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "warn" | "info" | "ok" }) {
  const toneClass =
    tone === "ok"
      ? "text-[#2F6B3F]"
      : tone === "warn"
      ? "text-[#8A6508]"
      : tone === "info"
      ? "text-[#2F5F8F]"
      : "text-[#2C1E12]";
  return (
    <div className="rounded-2xl border border-line bg-white p-4 md:p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <p className="text-[13px] font-medium text-[#667085]">{label}</p>
      <p className={`mt-2 text-[28px] font-semibold tracking-[-0.02em] ${toneClass}`}>{value}</p>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[12px] font-semibold tracking-[0.08em] uppercase text-[#667085] mb-1.5">{label}</p>
      <p className="text-[14px] leading-[1.7] text-[#344054] break-words">{value}</p>
    </div>
  );
}
