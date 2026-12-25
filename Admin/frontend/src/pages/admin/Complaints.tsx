import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { Modal } from "../../components/ui/Modal";
import { ToastViewport, useToast } from "../../components/ui/Toast";
import { isAdminLoggedIn } from "../../lib/adminAuth";

type Complaint = {
  id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  fullName: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: "New" | "Reviewed" | "Resolved";
  createdAt: string;
  updatedAt?: string;
  adminNote?: string;
};

type SortKey = "createdAt" | "fullName" | "status";
type SortDir = "asc" | "desc";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001";
const PAGE_SIZE = 10;

function fmtDate(iso?: string) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-PH", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function statusBadge(status: Complaint["status"]) {
  const base = "inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium border";
  if (status === "Resolved") return `${base} bg-[#ECF7EE] text-[#2F6B3F] border-[#CFE3D2]`;
  if (status === "Reviewed") return `${base} bg-[#FFF8E8] text-[#8A6508] border-[#F0E1A8]`;
  return `${base} bg-[#EEF4FF] text-[#3D5A99] border-[#D6E2F5]`;
}

export function Complaints() {
  const loggedIn = isAdminLoggedIn();
  const { toasts, show, remove } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<Complaint[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | Complaint["status"]>("All");
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<{ row: Complaint; next: Complaint["status"] } | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/complaints`);
      if (!res.ok) throw new Error("Could not load complaints.");
      const data = (await res.json()) as Complaint[];
      setRows(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load complaints.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const hay = [r.id, r.fullName, r.firstName, r.middleName, r.lastName, r.email, r.phone, r.subject, r.message, r.status]
        .join(" ")
        .toLowerCase();
      const matchQ = !q || hay.includes(q);
      const matchStatus = statusFilter === "All" || r.status === statusFilter;
      return matchQ && matchStatus;
    });
  }, [rows, search, statusFilter]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      let av: string | number = "";
      let bv: string | number = "";
      if (sortKey === "createdAt") { av = +new Date(a.createdAt); bv = +new Date(b.createdAt); }
      if (sortKey === "fullName") { av = (a.fullName || "").toLowerCase(); bv = (b.fullName || "").toLowerCase(); }
      if (sortKey === "status") { av = a.status; bv = b.status; }
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return copy;
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [search, statusFilter]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir(key === "createdAt" ? "desc" : "asc"); }
  };

  const sortMark = (key: SortKey) => sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : "";

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setPage(1);
  };

  const hasActiveFilters = search.trim() !== "" || statusFilter !== "All";

  const doUpdateStatus = async () => {
    if (!confirmStatus || savingStatus) return;
    setSavingStatus(true);
    try {
      const res = await fetch(`${API_BASE}/api/complaints/${encodeURIComponent(confirmStatus.row.id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: confirmStatus.next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error((data && (data.message || data.error)) || "Could not update status.");
      const updated = (data?.complaint || { ...confirmStatus.row, status: confirmStatus.next, updatedAt: new Date().toISOString() }) as Complaint;
      setRows((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
      setSelected((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
      show("success", `Complaint marked as ${confirmStatus.next}.`);
      setConfirmStatus(null);
    } catch (err) {
      show("error", err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setSavingStatus(false);
    }
  };

  if (!loggedIn) return <Navigate to="/login" replace />;

  const counts = {
    total: rows.length,
    new: rows.filter((r) => r.status === "New").length,
    reviewed: rows.filter((r) => r.status === "Reviewed").length,
    resolved: rows.filter((r) => r.status === "Resolved").length,
  };

  return (
    <AdminLayout title="Customer Feedback" subtitle="Review complaints and feedback submitted by clients.">
      <ToastViewport toasts={toasts} onClose={remove} />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4 mb-5">
        {[
          { label: "Total", value: counts.total, tone: "text-espresso" },
          { label: "New", value: counts.new, tone: "text-[#3D5A99]" },
          { label: "Reviewed", value: counts.reviewed, tone: "text-[#8A6508]" },
          { label: "Resolved", value: counts.resolved, tone: "text-[#2F6B3F]" },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl border border-line bg-white px-4 py-4">
            <p className="text-[13px] text-bark">{c.label}</p>
            <p className={`mt-1 text-[28px] font-semibold ${c.tone}`}>{c.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-line bg-white p-4 md:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            <div>
              <label htmlFor="complaint-search" className="block mb-1.5 text-[13px] font-medium text-espresso">Search</label>
              <input id="complaint-search" type="text" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, subject, message..."
                className="w-full rounded-lg border border-line bg-white px-3.5 py-3 text-[14px] text-espresso outline-none focus:border-moss" />
            </div>
            <div>
              <label htmlFor="complaint-status" className="block mb-1.5 text-[13px] font-medium text-espresso">Status</label>
              <select id="complaint-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "All" | Complaint["status"])}
                className="w-full rounded-lg border border-line bg-white px-3.5 py-3 text-[14px] text-espresso outline-none focus:border-moss">
                <option value="All">All statuses</option>
                <option value="New">New</option>
                <option value="Reviewed">Reviewed</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {hasActiveFilters && (
              <button type="button" onClick={clearFilters} className="rounded-lg border border-line px-4 py-3 text-[14px] text-bark hover:bg-sand/60">Clear filters</button>
            )}
            <button type="button" onClick={() => void load()} className="rounded-lg border border-line px-4 py-3 text-[14px] text-bark hover:bg-sand/60">Refresh</button>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
            {search.trim() && <span className="rounded-full bg-sand px-2.5 py-1 text-bark">Search: "{search.trim()}"</span>}
            {statusFilter !== "All" && <span className="rounded-full bg-sand px-2.5 py-1 text-bark">Status: {statusFilter}</span>}
          </div>
        )}

        {error && <p className="mt-4 rounded-lg border border-[#F3D2CD] bg-[#FDF4F3] px-3 py-2.5 text-[14px] text-[#A63A2B]">{error}</p>}

        {/* Desktop table */}
        <div className="mt-4 hidden md:block overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead>
              <tr className="border-b border-line text-[13px] text-bark">
                <th className="py-3 pr-3 font-medium"><button type="button" onClick={() => toggleSort("createdAt")} className="hover:text-espresso">Date{sortMark("createdAt")}</button></th>
                <th className="py-3 pr-3 font-medium"><button type="button" onClick={() => toggleSort("fullName")} className="hover:text-espresso">Client{sortMark("fullName")}</button></th>
                <th className="py-3 pr-3 font-medium">Subject</th>
                <th className="py-3 pr-3 font-medium"><button type="button" onClick={() => toggleSort("status")} className="hover:text-espresso">Status{sortMark("status")}</button></th>
                <th className="py-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-line/70">
                    {Array.from({ length: 5 }).map((__, j) => (
                      <td key={j} className="py-4 pr-3"><div className="h-4 w-full max-w-[180px] rounded bg-sand animate-pulse" /></td>
                    ))}
                  </tr>
                ))
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                    <p className="text-[16px] font-medium text-espresso">{rows.length === 0 ? "No feedback yet." : "No results found."}</p>
                    <p className="mt-1 text-[14px] text-bark">{rows.length === 0 ? "Client complaints and feedback will appear here." : "Try a different search or clear the filters."}</p>
                    {rows.length > 0 && hasActiveFilters && <button type="button" onClick={clearFilters} className="mt-3 text-[14px] text-moss underline underline-offset-4">Clear filters</button>}
                  </td>
                </tr>
              ) : (
                pageRows.map((r) => (
                  <tr key={r.id} className="border-b border-line/70 hover:bg-sand/30 cursor-pointer" onClick={() => setSelected(r)}>
                    <td className="py-3.5 pr-3 text-[14px] text-bark whitespace-nowrap">{fmtDate(r.createdAt)}</td>
                    <td className="py-3.5 pr-3">
                      <p className="text-[14px] font-medium text-espresso">{r.fullName}</p>
                      <p className="text-[13px] text-bark">{r.email}</p>
                    </td>
                    <td className="py-3.5 pr-3 text-[14px] text-espresso max-w-[320px]"><p className="truncate">{r.subject}</p></td>
                    <td className="py-3.5 pr-3"><span className={statusBadge(r.status)}>{r.status}</span></td>
                    <td className="py-3.5">
                      <div className="flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={() => setSelected(r)} className="rounded-lg border border-line px-3 py-2 text-[13px] text-bark hover:bg-sand/60">View</button>
                        {r.status !== "Reviewed" && r.status !== "Resolved" && (
                          <button type="button" onClick={() => setConfirmStatus({ row: r, next: "Reviewed" })} className="rounded-lg border border-[#F0E1A8] bg-[#FFF8E8] px-3 py-2 text-[13px] text-[#8A6508] hover:bg-[#FFF2CC]">Mark Reviewed</button>
                        )}
                        {r.status !== "Resolved" && (
                          <button type="button" onClick={() => setConfirmStatus({ row: r, next: "Resolved" })} className="rounded-lg border border-[#CFE3D2] bg-[#F3FAF4] px-3 py-2 text-[13px] text-[#2F6B3F] hover:bg-[#EAF6EC]">Resolve</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile cards */}
        <div className="mt-4 md:hidden space-y-3">
          {loading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-line p-4 space-y-3">
                <div className="h-4 w-2/3 rounded bg-sand animate-pulse" />
                <div className="h-4 w-1/2 rounded bg-sand animate-pulse" />
                <div className="h-16 w-full rounded bg-sand animate-pulse" />
              </div>
            ))
          ) : pageRows.length === 0 ? (
            <div className="rounded-xl border border-line p-6 text-center">
              <p className="text-[16px] font-medium text-espresso">{rows.length === 0 ? "No feedback yet." : "No results found."}</p>
              <p className="mt-1 text-[14px] text-bark">{rows.length === 0 ? "Client complaints and feedback will appear here." : "Try a different search or clear the filters."}</p>
              {rows.length > 0 && hasActiveFilters && <button type="button" onClick={clearFilters} className="mt-3 text-[14px] text-moss underline underline-offset-4">Clear filters</button>}
            </div>
          ) : (
            pageRows.map((r) => (
              <div key={r.id} className="rounded-xl border border-line p-4 bg-white" onClick={() => setSelected(r)}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium text-espresso">{r.fullName}</p>
                    <p className="text-[13px] text-bark truncate">{r.email}</p>
                  </div>
                  <span className={statusBadge(r.status)}>{r.status}</span>
                </div>
                <p className="mt-3 text-[14px] font-medium text-espresso">{r.subject}</p>
                <p className="mt-1 text-[13px] text-bark line-clamp-2">{r.message}</p>
                <p className="mt-3 text-[12px] text-bark/70">{fmtDate(r.createdAt)}</p>
                <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                  <button type="button" onClick={() => setSelected(r)} className="rounded-lg border border-line px-3 py-2 text-[13px] text-bark">View</button>
                  {r.status === "New" && <button type="button" onClick={() => setConfirmStatus({ row: r, next: "Reviewed" })} className="rounded-lg border border-[#F0E1A8] bg-[#FFF8E8] px-3 py-2 text-[13px] text-[#8A6508]">Mark Reviewed</button>}
                  {r.status !== "Resolved" && <button type="button" onClick={() => setConfirmStatus({ row: r, next: "Resolved" })} className="rounded-lg border border-[#CFE3D2] bg-[#F3FAF4] px-3 py-2 text-[13px] text-[#2F6B3F]">Resolve</button>}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pagination */}
        {!loading && sorted.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] text-bark">
              Showing {(safePage - 1) * PAGE_SIZE + 1}-{Math.min(safePage * PAGE_SIZE, sorted.length)} of {sorted.length} (10 per page)
            </p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={safePage <= 1}
                className="rounded-lg border border-line px-3 py-2 text-[13px] text-bark disabled:opacity-50 hover:bg-sand/60">Previous</button>
              <span className="text-[13px] text-espresso px-2">Page {safePage} of {totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}
                className="rounded-lg border border-line px-3 py-2 text-[13px] text-bark disabled:opacity-50 hover:bg-sand/60">Next</button>
            </div>
          </div>
        )}
      </div>

      {/* Detail modal */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title="Feedback details" panelClassName="max-w-[760px]">
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[20px] font-semibold text-espresso">{selected.subject}</p>
                <p className="mt-1 text-[14px] text-bark">{fmtDate(selected.createdAt)}</p>
              </div>
              <span className={statusBadge(selected.status)}>{selected.status}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-line bg-sand/30 px-4 py-3">
                <p className="text-[12px] text-bark">Client name</p>
                <p className="mt-1 text-[15px] font-medium text-espresso">{selected.fullName}</p>
              </div>
              <div className="rounded-xl border border-line bg-sand/30 px-4 py-3">
                <p className="text-[12px] text-bark">Email</p>
                <p className="mt-1 text-[15px] text-espresso break-words">{selected.email}</p>
              </div>
              <div className="rounded-xl border border-line bg-sand/30 px-4 py-3">
                <p className="text-[12px] text-bark">Phone</p>
                <p className="mt-1 text-[15px] text-espresso">{selected.phone || "-"}</p>
              </div>
              <div className="rounded-xl border border-line bg-sand/30 px-4 py-3">
                <p className="text-[12px] text-bark">Reference</p>
                <p className="mt-1 text-[15px] text-espresso">{selected.id}</p>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-white px-4 py-4">
              <p className="text-[12px] text-bark mb-2">Message</p>
              <p className="text-[15px] leading-[1.8] text-espresso whitespace-pre-wrap">{selected.message}</p>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {selected.status === "New" && (
                <button type="button" onClick={() => setConfirmStatus({ row: selected, next: "Reviewed" })} className="rounded-lg border border-[#F0E1A8] bg-[#FFF8E8] px-4 py-2.5 text-[14px] font-medium text-[#8A6508] hover:bg-[#FFF2CC]">Mark as Reviewed</button>
              )}
              {selected.status !== "Resolved" && (
                <button type="button" onClick={() => setConfirmStatus({ row: selected, next: "Resolved" })} className="rounded-lg bg-[#2F6B3F] px-4 py-2.5 text-[14px] font-medium text-white hover:bg-[#275A35]">Mark as Resolved</button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Confirmation modal */}
      <Modal open={!!confirmStatus} onClose={() => { if (!savingStatus) setConfirmStatus(null); }} title="Confirm status update" panelClassName="max-w-[520px]">
        {confirmStatus && (
          <div>
            <p className="text-[15px] leading-[1.8] text-bark">
              Are you sure you want to mark <span className="font-medium text-espresso">"{confirmStatus.row.subject}"</span> as <span className="font-medium text-espresso">{confirmStatus.next}</span>?
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button type="button" disabled={savingStatus} onClick={() => setConfirmStatus(null)}
                className="rounded-lg border border-line px-4 py-2.5 text-[14px] text-bark hover:bg-sand/60 disabled:opacity-60">Cancel</button>
              <button type="button" disabled={savingStatus} onClick={() => void doUpdateStatus()}
                className="inline-flex items-center gap-2 rounded-lg bg-espresso px-4 py-2.5 text-[14px] font-medium text-white hover:bg-bark disabled:opacity-60">
                {savingStatus && <span className="inline-block h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" aria-hidden="true" />}
                {savingStatus ? "Updating..." : "Confirm"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
