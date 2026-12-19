import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { Modal } from "../../components/ui/Modal";
import { isAdminLoggedIn } from "../../lib/adminAuth";

type SaleRow = {
  id: string;
  source: "Walk-in" | "Online";
  customer: string;
  itemsSummary: string;
  total: number;
  downpayment: number;
  status: string;
  createdAt: string;
  raw: any;
};

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001";

function peso(n: number) { return `₱${Number(n || 0).toFixed(2)}`; }
function fmtDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-PH", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

type SortKey = "createdAt" | "total" | "customer" | "status" | "source";
type SortDir = "asc" | "desc";

export function SalesMonitoring() {
  const loggedIn = isAdminLoggedIn();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<SaleRow[]>([]);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"All" | "Walk-in" | "Online">("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [pageSize, setPageSize] = useState(8);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [visibleCols, setVisibleCols] = useState({ customer: true, items: true, total: true, downpayment: true, status: true, createdAt: true });
  const [detail, setDetail] = useState<SaleRow | null>(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [salesRes, ordersRes] = await Promise.all([
        fetch(`${API_BASE}/api/sales`),
        fetch(`${API_BASE}/api/orders`),
      ]);
      const sales = salesRes.ok ? await salesRes.json() : [];
      const orders = ordersRes.ok ? await ordersRes.json() : [];
      const mappedSales: SaleRow[] = (Array.isArray(sales) ? sales : []).map((s: any) => ({
        id: String(s.id),
        source: "Walk-in",
        customer: String(s.cashier || "Walk-in customer"),
        itemsSummary: Array.isArray(s.items) ? s.items.map((i: any) => `${i.qty}x ${i.name}`).join(", ") : "-",
        total: Number(s.total || 0),
        downpayment: Number(s.total || 0),
        status: String(s.status || "Completed"),
        createdAt: String(s.createdAt || ""),
        raw: s,
      }));
      const mappedOrders: SaleRow[] = (Array.isArray(orders) ? orders : []).map((o: any) => ({
        id: String(o.id),
        source: "Online",
        customer: String(o.customerName || "Online customer"),
        itemsSummary: Array.isArray(o.items) ? o.items.map((i: any) => `${i.qty}x ${i.name}`).join(", ") : "-",
        total: Number(o.subtotal || 0),
        downpayment: Number(o.downpayment || 0),
        status: String(o.status || "Pending"),
        createdAt: String(o.createdAt || ""),
        raw: o,
      }));
      setRows([...mappedOrders, ...mappedSales].sort((a,b)=> +new Date(b.createdAt) - +new Date(a.createdAt)));
    } catch (e) {
      setError("Could not load sales data. Make sure Admin backend is running.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);
  useEffect(() => { setPage(1); }, [search, sourceFilter, statusFilter, pageSize]);

  const statuses = useMemo(() => ["All", ...Array.from(new Set(rows.map(r => r.status)))], [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows.filter((r) => {
      const matchQ = !q || [r.id, r.customer, r.itemsSummary, r.status, r.source].join(" ").toLowerCase().includes(q);
      const matchSource = sourceFilter === "All" || r.source === sourceFilter;
      const matchStatus = statusFilter === "All" || r.status === statusFilter;
      return matchQ && matchSource && matchStatus;
    });
    list.sort((a,b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "total") return (a.total - b.total) * dir;
      if (sortKey === "createdAt") return (+new Date(a.createdAt) - +new Date(b.createdAt)) * dir;
      return String(a[sortKey]).localeCompare(String(b[sortKey])) * dir;
    });
    return list;
  }, [rows, search, sourceFilter, statusFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  useEffect(() => { if (page !== safePage) setPage(safePage); }, [page, safePage]);

  const activeFilters = [
    search.trim() ? { key: "search", label: `Search: "${search.trim()}"`, clear: () => setSearch("") } : null,
    sourceFilter !== "All" ? { key: "source", label: `Type: ${sourceFilter}`, clear: () => setSourceFilter("All") } : null,
    statusFilter !== "All" ? { key: "status", label: `Status: ${statusFilter}`, clear: () => setStatusFilter("All") } : null,
  ].filter(Boolean) as Array<{key:string;label:string;clear:()=>void}>;

  if (!loggedIn) return <Navigate to="/login" replace />;

  const totalSales = filtered.reduce((s,r)=>s+r.total,0);
  const walkInTotal = filtered.filter(r=>r.source==="Walk-in").reduce((s,r)=>s+r.total,0);
  const onlineTotal = filtered.filter(r=>r.source==="Online").reduce((s,r)=>s+r.total,0);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(k); setSortDir(k === "createdAt" ? "desc" : "asc"); }
  };
  const mark = (k: SortKey) => sortKey !== k ? "↕" : (sortDir === "asc" ? "↑" : "↓");
  const allVisibleSelected = paged.length > 0 && paged.every(r => selected.includes(r.id));
  const toggleAll = () => setSelected(allVisibleSelected ? selected.filter(id => !paged.some(p=>p.id===id)) : Array.from(new Set([...selected, ...paged.map(p=>p.id)])));
  const toggleOne = (id: string) => setSelected(s => s.includes(id) ? s.filter(x=>x!==id) : [...s, id]);
  const clearFilters = () => { setSearch(""); setSourceFilter("All"); setStatusFilter("All"); };

  const exportCsv = () => {
    const list = selected.length ? filtered.filter(r=>selected.includes(r.id)) : filtered;
    const header = ["ID","Type","Customer","Items","Total","Downpayment","Status","Date"];
    const lines = list.map(r => [r.id,r.source,r.customer,`"${r.itemsSummary.replace(/"/g,'""')}"`,r.total.toFixed(2),r.downpayment.toFixed(2),r.status,fmtDate(r.createdAt)].join(","));
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {type:"text/csv;charset=utf-8;"});
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href=url; a.download="sales-report.csv"; a.click(); URL.revokeObjectURL(url);
  };

  const input = "w-full border bg-white/75 px-4 py-3 font-body text-[14px] text-espresso outline-none transition-all duration-300 placeholder:text-bark/35 focus:border-bark focus:bg-white border-line";

  return (
    <AdminLayout title="Sales Monitoring" subtitle="Monitor POS sales (walk-in/manual) and online orders in one place.">
      <div className="flex flex-col gap-5">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-cream/70 border border-line/80 p-5"><p className="font-body text-[11px] tracking-[0.2em] uppercase text-bark/55 mb-3">Total Sales</p><p className="font-display text-[36px] text-espresso">{peso(totalSales)}</p><p className="mt-2 font-body text-[12px] text-bark/55">{filtered.length} record(s)</p></div>
          <div className="bg-cream/70 border border-line/80 p-5"><p className="font-body text-[11px] tracking-[0.2em] uppercase text-bark/55 mb-3">Walk-in / Manual POS</p><p className="font-display text-[36px] text-espresso">{peso(walkInTotal)}</p><p className="mt-2 font-body text-[12px] text-bark/55">Completed at POS</p></div>
          <div className="bg-cream/70 border border-line/80 p-5"><p className="font-body text-[11px] tracking-[0.2em] uppercase text-bark/55 mb-3">Online Orders</p><p className="font-display text-[36px] text-espresso">{peso(onlineTotal)}</p><p className="mt-2 font-body text-[12px] text-bark/55">Client online orders</p></div>
        </section>

        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 flex-1">
            <div><label className="block mb-2 font-body text-[11px] tracking-[0.16em] uppercase text-bark/60">Search</label><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search order, customer, item..." className={input} /></div>
            <div><label className="block mb-2 font-body text-[11px] tracking-[0.16em] uppercase text-bark/60">Type</label><select value={sourceFilter} onChange={e=>setSourceFilter(e.target.value as any)} className={input}><option value="All">All types</option><option value="Walk-in">Walk-in (Manual POS)</option><option value="Online">Online Order</option></select></div>
            <div><label className="block mb-2 font-body text-[11px] tracking-[0.16em] uppercase text-bark/60">Status</label><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className={input}>{statuses.map(s=><option key={s} value={s}>{s === "All" ? "All statuses" : s}</option>)}</select></div>
            <div><label className="block mb-2 font-body text-[11px] tracking-[0.16em] uppercase text-bark/60">Rows per page</label><select value={pageSize} onChange={e=>setPageSize(Number(e.target.value))} className={input}>{[5,8,10,20].map(n=><option key={n} value={n}>{n} rows</option>)}</select></div>
          </div>
          <button type="button" onClick={load} className="border border-line px-5 py-3.5 font-body text-[12px] tracking-[0.14em] uppercase text-bark/75 hover:border-bark/30">Refresh</button>
        </div>

        <div className="flex flex-wrap items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {activeFilters.length ? (<><span className="font-body text-[12px] text-bark/55 mr-1">Active filters:</span>{activeFilters.map(f=>(<button key={f.key} type="button" onClick={f.clear} className="inline-flex items-center gap-2 border border-line bg-cream/70 px-3 py-1.5 font-body text-[12px] text-bark/75 hover:border-bark/30"><span>{f.label}</span><span aria-hidden="true">×</span></button>))}<button type="button" onClick={clearFilters} className="font-body text-[12px] text-clay underline decoration-line underline-offset-4 ml-1">Clear all</button></>) : <span className="font-body text-[12px] text-bark/45">No active filters.</span>}
          </div>
          <details className="relative">
            <summary className="list-none cursor-pointer border border-line bg-cream/60 px-4 py-2 font-body text-[12px] tracking-[0.08em] text-bark/75 hover:border-bark/30">Columns</summary>
            <div className="absolute right-0 mt-2 w-52 border border-line bg-[#FBF8F3] p-3 shadow-lg z-20">
              {(Object.keys(visibleCols) as Array<keyof typeof visibleCols>).map((key) => (
                <label key={key} className="flex items-center gap-2 py-1.5 font-body text-[13px] text-bark/80 capitalize"><input type="checkbox" checked={visibleCols[key]} onChange={()=>setVisibleCols(v=>({...v,[key]:!v[key]}))} /><span>{key === "createdAt" ? "Date" : key}</span></label>
              ))}
            </div>
          </details>
        </div>

        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border border-[#D8CCBA] bg-[#F3EBDD] px-4 py-3">
            <span className="font-body text-[13px] text-espresso">{selected.length} selected</span>
            <button type="button" onClick={exportCsv} className="font-body text-[12px] tracking-[0.06em] uppercase text-moss hover:underline">Export selected (CSV)</button>
            <button type="button" onClick={()=>setSelected([])} className="ml-auto font-body text-[12px] text-bark/55 underline">Clear selection</button>
          </div>
        )}

        {error && <p className="font-body text-[13px] text-[#A04A3A]">{error}</p>}

        <div className="bg-cream/60 border border-line/80">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left bg-[#F5EFE5]">
                  <th className="py-3 px-4 w-12"><input type="checkbox" aria-label="Select all visible rows" checked={allVisibleSelected} onChange={toggleAll} /></th>
                  <th className="py-3 px-4 font-body text-[11px] tracking-[0.14em] uppercase font-medium text-bark/55">ID</th>
                  <th className="py-3 px-4 font-body text-[11px] tracking-[0.14em] uppercase font-medium text-bark/55"><button type="button" onClick={()=>toggleSort("source")} className="inline-flex items-center gap-2 hover:text-espresso">Type <span className="text-[10px]">{mark("source")}</span></button></th>
                  {visibleCols.customer && <th className="py-3 px-4 font-body text-[11px] tracking-[0.14em] uppercase font-medium text-bark/55"><button type="button" onClick={()=>toggleSort("customer")} className="inline-flex items-center gap-2 hover:text-espresso">Customer/Cashier <span className="text-[10px]">{mark("customer")}</span></button></th>}
                  {visibleCols.items && <th className="py-3 px-4 font-body text-[11px] tracking-[0.14em] uppercase font-medium text-bark/55">Items</th>}
                  {visibleCols.total && <th className="py-3 px-4 font-body text-[11px] tracking-[0.14em] uppercase font-medium text-bark/55"><button type="button" onClick={()=>toggleSort("total")} className="inline-flex items-center gap-2 hover:text-espresso">Total <span className="text-[10px]">{mark("total")}</span></button></th>}
                  {visibleCols.downpayment && <th className="py-3 px-4 font-body text-[11px] tracking-[0.14em] uppercase font-medium text-bark/55">Downpayment</th>}
                  {visibleCols.status && <th className="py-3 px-4 font-body text-[11px] tracking-[0.14em] uppercase font-medium text-bark/55"><button type="button" onClick={()=>toggleSort("status")} className="inline-flex items-center gap-2 hover:text-espresso">Status <span className="text-[10px]">{mark("status")}</span></button></th>}
                  {visibleCols.createdAt && <th className="py-3 px-4 font-body text-[11px] tracking-[0.14em] uppercase font-medium text-bark/55"><button type="button" onClick={()=>toggleSort("createdAt")} className="inline-flex items-center gap-2 hover:text-espresso">Date <span className="text-[10px]">{mark("createdAt")}</span></button></th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({length:6}).map((_,i)=>(
                    <tr key={i} className="border-b border-line/60 animate-pulse">{Array.from({length:9}).map((__,j)=><td key={j} className="py-4 px-4"><div className="h-4 bg-line/80 w-24" /></td>)}</tr>
                  ))
                ) : paged.length === 0 ? (
                  <tr><td colSpan={9} className="py-14 px-6 text-center"><p className="font-display text-[28px] text-bark/45 italic">{rows.length===0?"No sales records yet.":"No records found."}</p><p className="mt-3 font-body text-[14px] text-bark/60">{rows.length===0?"Completed walk-in and online orders will appear here.":"Try a different search or filter."}</p>{rows.length>0 && <button type="button" onClick={clearFilters} className="mt-4 font-body text-[13px] text-clay underline underline-offset-4">Clear search and filters</button>}</td></tr>
                ) : paged.map(r => (
                  <tr key={r.id} className="border-b border-line/70 hover:bg-white/60 transition-colors cursor-pointer" onClick={()=>setDetail(r)} title="Click to view details">
                    <td className="py-4 px-4" onClick={e=>e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.id}`} checked={selected.includes(r.id)} onChange={()=>toggleOne(r.id)} /></td>
                    <td className="py-4 px-4 font-body text-[13px] text-espresso">{r.id}</td>
                    <td className="py-4 px-4"><span className={`inline-flex px-2.5 py-1 rounded-full font-body text-[11px] ${r.source==="Online"?"bg-[#F3EEE2] text-[#7A6530]":"bg-[#EDF4E8] text-[#557245]"}`}>{r.source}</span></td>
                    {visibleCols.customer && <td className="py-4 px-4 font-body text-[14px] text-bark/80">{r.customer}</td>}
                    {visibleCols.items && <td className="py-4 px-4 font-body text-[13px] text-bark/70 max-w-[260px] truncate" title={r.itemsSummary}>{r.itemsSummary}</td>}
                    {visibleCols.total && <td className="py-4 px-4 font-body text-[14px] text-espresso tabular-nums">{peso(r.total)}</td>}
                    {visibleCols.downpayment && <td className="py-4 px-4 font-body text-[14px] text-bark/75 tabular-nums">{peso(r.downpayment)}</td>}
                    {visibleCols.status && <td className="py-4 px-4"><span className={`inline-flex px-2.5 py-1 rounded-full font-body text-[11px] ${r.status==="Completed"?"bg-[#EDF4E8] text-[#557245]":r.status==="Confirmed"?"bg-[#F3EEE2] text-[#7A6530]":"bg-[#F6ECEA] text-[#A04A3A]"}`}>{r.status}</span></td>}
                    {visibleCols.createdAt && <td className="py-4 px-4 font-body text-[13px] text-bark/65">{fmtDate(r.createdAt)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden p-4 space-y-3">
            {loading ? Array.from({length:4}).map((_,i)=><div key={i} className="border border-line/70 bg-white/50 p-4 animate-pulse h-28" />) : paged.length===0 ? (
              <div className="py-10 text-center"><p className="font-display text-[26px] text-bark/45 italic">{rows.length===0?"No sales records yet.":"No records found."}</p><p className="mt-2 font-body text-[14px] text-bark/60">{rows.length===0?"Completed walk-in and online orders will appear here.":"Try a different search or filter."}</p>{rows.length>0 && <button type="button" onClick={clearFilters} className="mt-4 font-body text-[13px] text-clay underline underline-offset-4">Clear search and filters</button>}</div>
            ) : paged.map(r => (
              <div key={r.id} className="border border-line/70 bg-white/55 p-4" onClick={()=>setDetail(r)}>
                <div className="flex items-start justify-between gap-3">
                  <div><p className="font-body text-[12px] text-bark/50">{r.id}</p><p className="font-body text-[15px] text-espresso mt-1">{r.customer}</p></div>
                  <span className={`inline-flex px-2.5 py-1 rounded-full font-body text-[11px] ${r.source==="Online"?"bg-[#F3EEE2] text-[#7A6530]":"bg-[#EDF4E8] text-[#557245]"}`}>{r.source}</span>
                </div>
                <p className="mt-2 font-body text-[13px] text-bark/65 line-clamp-2">{r.itemsSummary}</p>
                <div className="mt-3 flex items-center justify-between gap-3"><span className="font-body text-[15px] text-espresso">{peso(r.total)}</span><span className="font-body text-[12px] text-bark/55">{r.status}</span></div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-4 py-4 border-t border-line/80 bg-[#F7F2E9]">
            <p className="font-body text-[13px] text-bark/65">Showing {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length} records</p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={()=>setPage(p=>Math.max(1,p-1))} disabled={safePage===1} className="px-3 py-2 border border-line font-body text-[12px] text-bark/75 disabled:opacity-40 hover:border-bark/30">Previous</button>
              <span className="font-body text-[13px] text-bark/70 px-2">Page {safePage} of {totalPages}</span>
              <button type="button" onClick={()=>setPage(p=>Math.min(totalPages,p+1))} disabled={safePage===totalPages} className="px-3 py-2 border border-line font-body text-[12px] text-bark/75 disabled:opacity-40 hover:border-bark/30">Next</button>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={exportCsv} className="font-body text-[12px] tracking-[0.08em] uppercase text-bark/65 underline underline-offset-4 hover:text-espresso">Export CSV ({selected.length ? "selected" : "filtered"})</button>
        </div>
      </div>

      <Modal open={!!detail} title="Sale details" onClose={()=>setDetail(null)} wide>
        {detail && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 font-body text-[14px]">
              <div><p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-1">ID</p><p className="text-espresso">{detail.id}</p></div>
              <div><p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-1">Type</p><p className="text-espresso">{detail.source}</p></div>
              <div><p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-1">Customer/Cashier</p><p className="text-espresso">{detail.customer}</p></div>
              <div><p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-1">Status</p><p className="text-espresso">{detail.status}</p></div>
              <div><p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-1">Total</p><p className="text-espresso">{peso(detail.total)}</p></div>
              <div><p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-1">Downpayment</p><p className="text-espresso">{peso(detail.downpayment)}</p></div>
              <div className="col-span-2"><p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-1">Date</p><p className="text-espresso">{fmtDate(detail.createdAt)}</p></div>
              {detail.raw?.address && <div className="col-span-2"><p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-1">Address</p><p className="text-espresso">{detail.raw.address}</p></div>}
              {detail.raw?.paymentRef && <div className="col-span-2"><p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-1">Payment Ref</p><p className="text-espresso">{detail.raw.paymentRef}</p></div>}
            </div>
            <div className="border-t border-line/70 pt-4">
              <p className="text-[11px] tracking-[0.14em] uppercase text-bark/50 mb-3 font-body">Items</p>
              <div className="space-y-2">
                {(detail.raw?.items || []).map((it:any, i:number) => (
                  <div key={i} className="flex justify-between gap-4 font-body text-[14px] text-bark/80"><span>{it.qty}x {it.name}</span><span>{peso(Number(it.price)*Number(it.qty))}</span></div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </AdminLayout>
  );
}
