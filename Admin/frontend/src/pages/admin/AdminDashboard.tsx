import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { isAdminLoggedIn } from "../../lib/adminAuth";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { fetchInventoryForecast, formatPeso, formatStock } from "../../lib/inventoryStore";
import type { ForecastResponse } from "../../lib/inventoryStore";
import { fetchMenuItems } from "../../lib/menuStore";

type OrderRow = { id: string; status?: string; total?: number; createdAt?: string };

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3001";

export function AdminDashboard() {
  const loggedIn = isAdminLoggedIn();
  const [menuCount, setMenuCount] = useState<number | null>(null);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [menu, fc, ordRes] = await Promise.all([
          fetchMenuItems(),
          fetchInventoryForecast(),
          fetch(`${API_BASE}/api/orders`).catch(() => null),
        ]);
        const ord = ordRes && ordRes.ok ? await ordRes.json().catch(() => []) : [];
        if (!alive) return;
        setMenuCount(menu.length);
        setForecast(fc);
        setOrders(Array.isArray(ord) ? ord : []);
      } catch {
        // keep dashboard usable if backend is unavailable
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (!loggedIn) return <Navigate to="/login" replace />;

  const low = (forecast?.summary.lowStock ?? 0) + (forecast?.summary.outOfStock ?? 0);
  const atRisk = forecast?.items.filter((i) => i.risk === "Critical" || i.risk === "High" || i.risk === "Medium").slice(0, 5) ?? [];
  const pendingOrders = orders.filter((o) => String(o.status || "").toLowerCase().includes("pending")).length;

  const stats = [
    { label: "Menu items", value: menuCount === null ? "—" : String(menuCount), note: "Items in the menu", to: "/menu" },
    { label: "Inventory tracked", value: forecast ? String(forecast.summary.totalItems) : "—", note: "Supplies being monitored", to: "/inventory" },
    { label: "Needs restock", value: forecast ? String(low) : "—", note: "Low or out of stock", to: "/inventory" },
    { label: "Pending orders", value: loading ? "—" : String(pendingOrders), note: "Orders waiting for action", to: "/sales" },
  ];

  return (
    <AdminLayout
      title="Dashboard"
      subtitle="See what needs attention first, then jump to the right task."
    >
      <div className="space-y-6">
        <section aria-label="Summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {stats.map((stat) => (
            <Link
              key={stat.label}
              to={stat.to}
              className="rounded-2xl border border-line/80 bg-white p-5 shadow-[0_1px_2px_rgba(47,42,38,0.03)] transition-all hover:border-[#D5CDC2] hover:shadow-[0_4px_16px_rgba(47,42,38,0.05)]"
            >
              <p className="text-[12.5px] font-medium text-bark/70">{stat.label}</p>
              <p className="mt-2.5 text-[30px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-espresso">{stat.value}</p>
              <p className="mt-2.5 text-[12.5px] leading-[1.55] text-bark/60">{stat.note}</p>
            </Link>
          ))}
        </section>

        <section className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-5">
          <div className="rounded-2xl border border-line/80 bg-white p-5 md:p-6 shadow-[0_1px_2px_rgba(47,42,38,0.03)]">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-espresso">Needs attention</h2>
                <p className="mt-1 text-[12.5px] leading-[1.6] text-bark/60">Inventory items that may run out soon, based on recent usage.</p>
              </div>
              <Link to="/inventory" className="text-[12.5px] font-medium text-moss underline underline-offset-4 decoration-[#C9D8C4] hover:decoration-moss shrink-0">Open inventory</Link>
            </div>

            {loading ? (
              <div className="space-y-3 animate-pulse">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-12 rounded-lg bg-[#F3EFE9]" />)}</div>
            ) : atRisk.length === 0 ? (
              <div className="rounded-xl border border-line/70 bg-[#FAF8F4] px-4 py-6">
                <p className="text-[13.5px] font-medium text-espresso">No urgent inventory risks right now.</p>
                <p className="mt-1 text-[12.5px] leading-[1.6] text-bark/60">Record stock movements in Inventory to keep forecasts accurate.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse">
                  <thead>
                    <tr className="border-b border-line/80 text-left">
                      <th className="py-3 pr-4 text-[11.5px] font-medium text-bark/55">Item</th>
                      <th className="py-3 pr-4 text-[11.5px] font-medium text-bark/55">Stock left</th>
                      <th className="py-3 pr-4 text-[11.5px] font-medium text-bark/55">Estimate</th>
                      <th className="py-3 text-[11.5px] font-medium text-bark/55">Suggested action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {atRisk.map((item) => (
                      <tr key={item.itemId} className="border-b border-line/60 last:border-b-0">
                        <td className="py-3 pr-4 text-[13.5px] text-espresso">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{item.name}</span>
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-medium ${
                              item.risk === "Critical" ? "bg-[#F9ECEA] text-[#9A4A3B]" :
                              item.risk === "High" ? "bg-[#FBF4E6] text-[#86652F]" :
                              "bg-[#F2EFEA] text-[#6A5A3A]"
                            }`}>{item.risk}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-[13.5px] text-bark/75 tabular-nums">{formatStock(item.stock)} {item.unit}</td>
                        <td className="py-3 pr-4 text-[13.5px] text-bark/75">{item.daysUntilStockout !== null ? `~${formatStock(item.daysUntilStockout)} days left` : "No usage data"}</td>
                        <td className="py-3 text-[13.5px] font-medium text-moss">{item.suggestedReorderQty > 0 ? `Reorder ${formatStock(item.suggestedReorderQty)} ${item.unit}` : "Check stock"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-line/80 bg-white p-5 md:p-6 shadow-[0_1px_2px_rgba(47,42,38,0.03)]">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-espresso">Quick actions</h2>
            <p className="mt-1 text-[12.5px] leading-[1.6] text-bark/60">Common tasks, one click away.</p>
            <div className="mt-4 space-y-2.5">
              <Link to="/inventory" className="block rounded-xl border border-line/80 px-4 py-3.5 transition-colors hover:border-[#D5CDC2] hover:bg-[#FAF8F4]">
                <p className="text-[13.5px] font-medium text-espresso">Update inventory stock</p>
                <p className="mt-1 text-[12px] leading-[1.55] text-bark/60">Record stock in/out so forecasts stay accurate.</p>
              </Link>
              <Link to="/menu" className="block rounded-xl border border-line/80 px-4 py-3.5 transition-colors hover:border-[#D5CDC2] hover:bg-[#FAF8F4]">
                <p className="text-[13.5px] font-medium text-espresso">Manage menu items</p>
                <p className="mt-1 text-[12px] leading-[1.55] text-bark/60">Add, edit, or update availability and prices.</p>
              </Link>
              <Link to="/sales" className="block rounded-xl border border-line/80 px-4 py-3.5 transition-colors hover:border-[#D5CDC2] hover:bg-[#FAF8F4]">
                <p className="text-[13.5px] font-medium text-espresso">Review sales records</p>
                <p className="mt-1 text-[12px] leading-[1.55] text-bark/60">Check walk-in and online orders in one place.</p>
              </Link>
            </div>

            <div className="mt-5 pt-5 border-t border-line/70">
              <p className="text-[12px] font-medium text-bark/55 mb-1.5">Inventory value on hand</p>
              <p className="text-[26px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-espresso">{forecast ? formatPeso(forecast.summary.totalStockValue) : "—"}</p>
              <p className="mt-2 text-[12px] leading-[1.55] text-bark/60">Estimated from current stock × unit cost.</p>
            </div>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
