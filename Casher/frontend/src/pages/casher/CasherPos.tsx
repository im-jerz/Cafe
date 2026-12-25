import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { isCasherLoggedIn, logoutCasher } from "../../lib/casherAuth";
import { ToastViewport, useToast } from "../../components/ui/Toast";

type Product = {
  id: string;
  name: string;
  price: number;
  category: string;
  status?: "Available" | "Unavailable";
};

type OrderLine = { product: Product; qty: number };

type OnlineOrder = {
  id: string;
  customerName: string;
  phone: string;
  address: string;
  notes?: string;
  items: Array<{ name: string; price: number; qty: number }>;
  subtotal: number;
  downpayment: number;
  paymentRef: string;
  status: "Pending" | "Confirmed" | "Out for Delivery" | "Completed";
  createdAt: string;
  assignedRiderId?: string;
  assignedRiderName?: string;
  assignedRiderPhone?: string;
  deliveryProof?: string;
  deliveryProofs?: string[];
  deliveredAt?: string;
  deliveredByRiderName?: string;
};

type RiderPresence = {
  riderId: string;
  name: string;
  email: string;
  phone: string;
  status: "online" | "offline";
  lastSeenAt: string;
  loggedInAt: string;
};

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3003";

const FALLBACK: Product[] = [
  { id: "espresso", name: "Espresso", price: 140, category: "Coffee", status: "Available" },
  { id: "latte", name: "Cafe Latte", price: 170, category: "Coffee", status: "Available" },
  { id: "cappuccino", name: "Cappuccino", price: 165, category: "Coffee", status: "Available" },
  { id: "pour-over", name: "Pour Over", price: 180, category: "Coffee", status: "Available" },
  { id: "spanish-latte", name: "Iced Spanish Latte", price: 190, category: "Coffee", status: "Available" },
  { id: "croissant", name: "Butter Croissant", price: 120, category: "Pastries", status: "Available" },
  { id: "banana-loaf", name: "Banana Walnut Loaf", price: 140, category: "Pastries", status: "Available" },
  { id: "cheesecake", name: "Calamansi Cheesecake", price: 180, category: "Pastries", status: "Available" },
];

const peso = (n: number) => `₱${n.toFixed(2)}`;

export function CasherPos() {
  const navigate = useNavigate();
  const { toasts, show, remove } = useToast();
  const [products, setProducts] = useState<Product[]>(FALLBACK);
  const [order, setOrder] = useState<OrderLine[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [paid, setPaid] = useState(false);
  const [onlineOrders, setOnlineOrders] = useState<OnlineOrder[]>([]);
  const [ordersError, setOrdersError] = useState("");
  const [activeTab, setActiveTab] = useState<"pos" | "online">("pos");
  const [riders, setRiders] = useState<RiderPresence[]>([]);
  const [ridersError, setRidersError] = useState("");
  const [assigningId, setAssigningId] = useState<string>("");

  const loggedIn = isCasherLoggedIn();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/menu`);
        if (!res.ok) return;
        const data = (await res.json()) as Product[];
        if (alive && Array.isArray(data)) {
          setProducts(data.filter((p) => p.status !== "Unavailable"));
        }
      } catch {
        // keep fallback
      }
    })();
    return () => { alive = false; };
  }, []);

  const loadOrders = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/orders`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as OnlineOrder[];
      if (Array.isArray(data)) {
        setOnlineOrders(data);
        setOrdersError("");
      }
    } catch {
      setOrdersError("Could not load online orders.");
    }
  };

  const loadRiders = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/riders`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as RiderPresence[];
      if (Array.isArray(data)) {
        setRiders(data);
        setRidersError("");
      }
    } catch {
      setRidersError("Could not load riders.");
    }
  };

  useEffect(() => {
    loadOrders();
    loadRiders();
    const t = window.setInterval(() => {
      loadOrders();
      loadRiders();
    }, 3000); // auto-refresh so new orders and rider logins appear quickly
    return () => window.clearInterval(t);
  }, []);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return ["All", ...Array.from(set)];
  }, [products]);

  const filtered = useMemo(
    () => (activeCategory === "All" ? products : products.filter((p) => p.category === activeCategory)),
    [activeCategory, products]
  );

  const total = useMemo(() => order.reduce((sum, line) => sum + line.product.price * line.qty, 0), [order]);
  const itemCount = useMemo(() => order.reduce((sum, line) => sum + line.qty, 0), [order]);
  const pendingOnlineCount = useMemo(() => onlineOrders.filter((o) => o.status === "Pending").length, [onlineOrders]);
  const onlineRiders = useMemo(() => riders.filter((r) => r.status === "online"), [riders]);

  if (!loggedIn) {
    return <Navigate to="/login" replace />;
  }

  const add = (product: Product) => {
    setPaid(false);
    setOrder((prev) => {
      const found = prev.find((l) => l.product.id === product.id);
      if (found) return prev.map((l) => (l.product.id === product.id ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { product, qty: 1 }];
    });
  };

  const minus = (id: string) => {
    setOrder((prev) =>
      prev
        .map((l) => (l.product.id === id ? { ...l, qty: l.qty - 1 } : l))
        .filter((l) => l.qty > 0)
    );
  };

  const clear = () => {
    setOrder([]);
    setPaid(false);
  };

  const checkout = async () => {
    if (order.length === 0) return;
    const payload = {
      cashier: "0x123",
      items: order.map((l) => ({ name: l.product.name, price: l.product.price, qty: l.qty, category: l.product.category })),
    };
    try {
      await fetch(`${API_BASE}/api/sales`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      // still clear locally; backend may be offline
    }
    setPaid(true);
    setOrder([]);
    show("success", "Order completed successfully.");
  };

  const updateStatus = async (id: string, status: "Confirmed" | "Out for Delivery") => {
    try {
      const res = await fetch(`${API_BASE}/api/orders/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) {
        show("error", (data && data.message) || "Could not update the order status.");
        return;
      }
      await loadOrders();
      show("success", `Order marked as ${status.toLowerCase()}.`);
    } catch {
      show("error", "Could not update the order status.");
    }
  };

  const assignRider = async (orderId: string, riderId: string) => {
    setAssigningId(orderId);
    try {
      const res = await fetch(`${API_BASE}/api/orders/${encodeURIComponent(orderId)}/assign-rider`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ riderId: riderId || null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) {
        show("error", (data && data.message) || "Could not assign rider.");
      } else {
        show("success", riderId ? "Rider assigned to the order." : "Rider unassigned from the order.");
      }
      await Promise.all([loadOrders(), loadRiders()]);
    } catch {
      show("error", "Could not assign rider.");
    } finally {
      setAssigningId("");
    }
  };

  const handleLogout = () => {
    logoutCasher();
    navigate("/login", { replace: true });
  };

  const statusBadge = (status: OnlineOrder["status"]) => {
    const base = "inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium border";
    if (status === "Completed") return `${base} bg-[#ECF7EE] text-[#2F6B3F] border-[#CFE3D2]`;
    if (status === "Out for Delivery") return `${base} bg-[#EEF5FC] text-[#2F5F8F] border-[#D5E4F3]`;
    if (status === "Confirmed") return `${base} bg-[#FFF8E8] text-[#8A6508] border-[#F0E1A8]`;
    return `${base} bg-[#FDECEC] text-[#A63A2B] border-[#F3D2CD]`;
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#2C1E12] font-body">
      <ToastViewport toasts={toasts} onClose={remove} />

      <header className="sticky top-0 z-20 border-b border-[#E6E1DA] bg-[#FCFCFA]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1520px] items-center justify-between gap-4 px-4 md:px-6 py-3.5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="min-w-0">
              <p className="font-display text-[26px] leading-none text-[#2C1E12]">Hiraya</p>
              <p className="mt-1 text-[11px] tracking-[0.22em] uppercase text-[#7A6A5A]">Cafe POS</p>
            </div>
            <span className="hidden sm:inline-block h-8 w-px bg-[#E6E1DA]" aria-hidden="true" />
            <p className="hidden sm:block text-[14px] text-[#6B5C4D]">Cashier: <span className="font-medium text-[#2C1E12]">0x123</span></p>
            <span className="hidden md:inline-block h-8 w-px bg-[#E6E1DA]" aria-hidden="true" />
            <div className="hidden md:flex items-center gap-2 text-[14px] text-[#5F5143]">
              <span className={`h-2.5 w-2.5 rounded-full ${onlineRiders.length > 0 ? "bg-[#4F8A4A]" : "bg-[#B9AEA3]"}`} aria-hidden="true" />
              <span>{onlineRiders.length} rider{onlineRiders.length === 1 ? "" : "s"} online</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden lg:flex items-center gap-2 rounded-full border border-[#E6E1DA] bg-white px-3 py-1.5 text-[13px] text-[#5F5143]">
              <span className="text-[#7A6A5A]">Pending online:</span>
              <span className={`font-semibold ${pendingOnlineCount > 0 ? "text-[#A63A2B]" : "text-[#2C1E12]"}`}>{pendingOnlineCount}</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-[#DCD5CB] bg-white px-4 py-2.5 text-[13px] font-medium text-[#4F4135] transition-colors hover:bg-[#F8F6F2] hover:text-[#2C1E12]"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1520px] grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-0">
        <section className="px-4 md:px-6 py-6 xl:border-r border-[#E6E1DA] min-w-0">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between mb-5">
            <div>
              <p className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[#9A5A3A] mb-2">Point of Sale</p>
              <h1 className="font-display text-[clamp(30px,3.5vw,42px)] leading-[1.1] tracking-[-0.01em] text-[#2C1E12]">Take an order</h1>
              <p className="mt-2 text-[14px] text-[#6B5C4D]">Select items, review the order, then complete the sale.</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("pos")}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-[14px] font-medium border transition-colors ${
                  activeTab === "pos"
                    ? "bg-[#2C1E12] text-[#FAF7F2] border-[#2C1E12]"
                    : "bg-white text-[#4F4135] border-[#DCD5CB] hover:bg-[#F8F6F2]"
                }`}
              >
                Walk-in POS
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("online")}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-[14px] font-medium border transition-colors ${
                  activeTab === "online"
                    ? "bg-[#2C1E12] text-[#FAF7F2] border-[#2C1E12]"
                    : "bg-white text-[#4F4135] border-[#DCD5CB] hover:bg-[#F8F6F2]"
                }`}
              >
                <span>Online Orders</span>
                {pendingOnlineCount > 0 && (
                  <span className={`inline-flex min-w-5 h-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold ${
                    activeTab === "online" ? "bg-[#FAF7F2] text-[#2C1E12]" : "bg-[#D94A3A] text-white"
                  }`}>
                    {pendingOnlineCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {pendingOnlineCount > 0 && activeTab !== "online" && (
            <button
              type="button"
              onClick={() => setActiveTab("online")}
              className="mb-5 w-full rounded-xl border border-[#F0D9B5] bg-[#FFF8E9] px-4 py-3 text-left flex items-center justify-between gap-4 hover:bg-[#FFF3D8] transition-colors"
            >
              <p className="text-[14px] text-[#7A4B1F]">
                <span className="font-semibold">{pendingOnlineCount} new online order{pendingOnlineCount > 1 ? "s" : ""}</span> waiting for confirmation.
              </p>
              <span className="text-[13px] font-medium text-[#7A4B1F]">View orders →</span>
            </button>
          )}

          {activeTab === "pos" && (
            <>
              <div className="flex flex-wrap gap-2 mb-5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`rounded-full px-4 py-2 text-[13px] font-medium border transition-colors ${
                      activeCategory === cat
                        ? "bg-[#2C1E12] text-[#FAF7F2] border-[#2C1E12]"
                        : "bg-white text-[#5F5143] border-[#DCD5CB] hover:bg-[#F8F6F2] hover:text-[#2C1E12]"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-4 gap-3">
                {filtered.map((product) => {
                  const inOrder = order.find((l) => l.product.id === product.id);
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => add(product)}
                      className={`group text-left rounded-xl border p-4 transition-all duration-150 hover:-translate-y-[1px] hover:shadow-[0_4px_14px_rgba(44,30,18,0.06)] ${
                        inOrder ? "bg-[#FFF9F5] border-[#D8B9A8]" : "bg-white border-[#E3DDD5] hover:border-[#CDBFB0]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <p className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#7A6A5A]">{product.category}</p>
                        {inOrder && (
                          <span className="inline-flex min-w-6 h-6 items-center justify-center rounded-full bg-[#9A5A3A] px-1.5 text-[11px] font-semibold text-white">
                            {inOrder.qty}
                          </span>
                        )}
                      </div>
                      <p className="font-display text-[18px] leading-[1.25] text-[#2C1E12] group-hover:text-[#5C3D2E]">
                        {product.name}
                      </p>
                      <p className="mt-4 text-[15px] font-semibold text-[#5C3D2E]">{peso(product.price)}</p>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {activeTab === "online" && (
            <div className="mt-1">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-5">
                <div>
                  <p className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[#9A5A3A] mb-2">Online Orders</p>
                  <h2 className="font-display text-[28px] leading-[1.15] text-[#2C1E12]">Incoming online orders</h2>
                  <p className="mt-1.5 text-[14px] text-[#6B5C4D]">New client orders and rider availability appear automatically (every 3 seconds).</p>
                </div>
                <button
                  type="button"
                  onClick={() => { loadOrders(); loadRiders(); }}
                  className="self-start rounded-lg border border-[#DCD5CB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#4F4135] hover:bg-[#F8F6F2]"
                >
                  Refresh
                </button>
              </div>

              <div className="mb-5 rounded-xl border border-[#E3DDD5] bg-white p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-semibold tracking-[0.16em] uppercase text-[#9A5A3A] mb-1">Delivery Riders</p>
                    <p className="text-[22px] font-semibold text-[#2C1E12] leading-tight">
                      {onlineRiders.length} online <span className="text-[14px] font-normal text-[#7A6A5A]">/ {riders.length} total</span>
                    </p>
                    <p className="mt-1.5 text-[13px] text-[#6B5C4D]">When a rider logs in, they appear here automatically so you can assign an order.</p>
                  </div>
                  <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[13px] font-medium ${onlineRiders.length > 0 ? "border-[#CFE3D2] bg-[#F3FAF4] text-[#2F6B3F]" : "border-[#E3DDD5] bg-[#FAFAF8] text-[#6B5C4D]"}`}>
                    <span className={`h-2 w-2 rounded-full ${onlineRiders.length > 0 ? "bg-[#4F8A4A]" : "bg-[#B9AEA3]"}`} aria-hidden="true" />
                    {onlineRiders.length > 0 ? "Riders available" : "No rider online"}
                  </span>
                </div>
                {ridersError && <p className="mt-3 text-[13px] text-[#B42318]">{ridersError}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  {riders.length === 0 ? (
                    <p className="text-[13px] text-[#7A6A5A]">No rider accounts have logged in yet.</p>
                  ) : (
                    riders.map((r) => (
                      <div key={r.riderId} className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${r.status === "online" ? "border-[#D7E6D8] bg-[#F8FCF8]" : "border-[#E6E1DA] bg-[#FAFAF8]"}`}>
                        <span className={`h-2 w-2 rounded-full ${r.status === "online" ? "bg-[#4F8A4A]" : "bg-[#B9AEA3]"}`} aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#2C1E12] leading-tight truncate">{r.name}</p>
                          <p className="text-[12px] text-[#7A6A5A] leading-tight">{r.status === "online" ? "Online now" : "Offline"}</p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {ordersError && <p className="mb-4 rounded-lg border border-[#F3D2CD] bg-[#FDF4F3] px-3 py-2.5 text-[14px] text-[#A63A2B]">{ordersError}</p>}

              {onlineOrders.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D8D2CA] bg-white px-6 py-10 text-center">
                  <p className="font-display text-[24px] text-[#7A6A5A]">No online orders yet</p>
                  <p className="mt-2 text-[14px] text-[#7A6A5A]">New customer orders will appear here automatically.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {onlineOrders.map((o) => (
                    <div key={o.id} className="rounded-xl border border-[#E3DDD5] bg-white p-4 md:p-5 shadow-[0_1px_2px_rgba(44,30,18,0.03)]">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[12px] tracking-[0.08em] uppercase text-[#7A6A5A]">{o.id} · {new Date(o.createdAt).toLocaleString("en-PH")}</p>
                          <p className="mt-1.5 font-display text-[24px] leading-tight text-[#2C1E12]">{o.customerName}</p>
                          <p className="mt-1 text-[14px] text-[#5F5143]">{o.phone}</p>
                        </div>
                        <span className={statusBadge(o.status)}>{o.status}</span>
                      </div>

                      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-[14px]">
                        <div className="rounded-lg bg-[#FAFAF8] border border-[#EFEBE5] px-3 py-2.5">
                          <p className="text-[12px] text-[#7A6A5A] mb-1">Address</p>
                          <p className="leading-[1.65] text-[#3F3328]">{o.address}</p>
                        </div>
                        <div className="rounded-lg bg-[#FAFAF8] border border-[#EFEBE5] px-3 py-2.5">
                          <p className="text-[12px] text-[#7A6A5A] mb-1">Notes</p>
                          <p className="leading-[1.65] text-[#3F3328]">{o.notes || "No notes."}</p>
                        </div>
                      </div>

                      <div className="mt-4 border-t border-[#EBE6DF] pt-3 space-y-1.5">
                        {o.items.map((it, i) => (
                          <div key={i} className="flex justify-between gap-4 text-[14px] text-[#4F4135]">
                            <span>{it.qty}x {it.name}</span>
                            <span className="tabular-nums font-medium text-[#2C1E12]">{peso(it.price * it.qty)}</span>
                          </div>
                        ))}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#EBE6DF] pt-3">
                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-[#5F5143]">
                          <span>Total: <span className="font-semibold text-[#2C1E12]">{peso(Number(o.subtotal))}</span></span>
                          <span>Downpayment: <span className="font-semibold text-[#3F7A45]">{peso(Number(o.downpayment))}</span></span>
                          <span>Ref: <span className="font-medium text-[#2C1E12]">{o.paymentRef}</span></span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {o.status === "Pending" && (
                            <button type="button" onClick={() => updateStatus(o.id, "Confirmed")} className="rounded-lg border border-[#DCD5CB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#4F4135] hover:bg-[#F8F6F2]">
                              Confirm
                            </button>
                          )}
                          {o.status === "Confirmed" && (
                            <button type="button" onClick={() => updateStatus(o.id, "Out for Delivery")} className="rounded-lg border border-[#C9DAEA] bg-[#F3F8FC] px-3.5 py-2 text-[13px] font-medium text-[#2F5F8F] hover:bg-[#EBF3FA]">
                              Out for Delivery
                            </button>
                          )}
                          {o.status === "Out for Delivery" && (
                            <span className="text-[13px] text-[#6B5C4D]">Waiting for rider to mark as delivered with proof.</span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 border-t border-[#EBE6DF] pt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold tracking-[0.08em] uppercase text-[#7A6A5A] mb-1">Assigned Rider</p>
                          {o.assignedRiderName ? (
                            <p className="text-[14px] text-[#2C1E12]">
                              <span className="font-medium">{o.assignedRiderName}</span>
                              {o.assignedRiderPhone ? <span className="text-[#6B5C4D]"> · {o.assignedRiderPhone}</span> : null}
                            </p>
                          ) : (
                            <p className="text-[14px] text-[#7A6A5A]">No rider assigned yet.</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="sr-only" htmlFor={`rider-${o.id}`}>Assign rider</label>
                          <select
                            id={`rider-${o.id}`}
                            value={o.assignedRiderId || ""}
                            onChange={(e) => assignRider(o.id, e.target.value)}
                            disabled={assigningId === o.id || o.status === "Completed"}
                            className="min-w-[220px] rounded-lg border border-[#DCD5CB] bg-white px-3 py-2.5 text-[14px] text-[#2C1E12] outline-none focus:border-[#9A5A3A] focus:ring-2 focus:ring-[#9A5A3A]/10 disabled:opacity-60"
                          >
                            <option value="">Unassigned</option>
                            {onlineRiders.map((r) => (
                              <option key={r.riderId} value={r.riderId}>{r.name} (Online)</option>
                            ))}
                            {o.assignedRiderId && !onlineRiders.some((r) => r.riderId === o.assignedRiderId) && (
                              <option value={o.assignedRiderId}>{o.assignedRiderName || "Assigned rider"} (Offline)</option>
                            )}
                          </select>
                          {assigningId === o.id && <span className="text-[13px] text-[#7A6A5A]">Saving...</span>}
                        </div>
                      </div>

                      {o.status === "Completed" && (
                        <div className="mt-4 border-t border-[#EBE6DF] pt-4">
                          <p className="text-[12px] font-semibold tracking-[0.08em] uppercase text-[#7A6A5A] mb-2">Delivery proof</p>
                          {(() => {
                            const proofs = Array.isArray(o.deliveryProofs) && o.deliveryProofs.length > 0
                              ? o.deliveryProofs
                              : (o.deliveryProof ? [o.deliveryProof] : []);
                            return proofs.length > 0 ? (
                              <div className="space-y-2">
                                <div className="flex flex-wrap gap-3">
                                  {proofs.map((p, idx) => (
                                    <a key={`${o.id}-proof-${idx}`} href={`${API_BASE}${p}`} target="_blank" rel="noreferrer" className="inline-block">
                                      <img
                                        src={`${API_BASE}${p}`}
                                        alt={`Delivery proof ${idx + 1}`}
                                        className="h-28 w-28 rounded-lg border border-[#E6E1DA] object-cover bg-[#F7F7F5]"
                                      />
                                    </a>
                                  ))}
                                </div>
                                <p className="text-[13px] text-[#6B5C4D]">
                                  Marked delivered by {o.deliveredByRiderName || o.assignedRiderName || "rider"}
                                  {o.deliveredAt ? ` on ${new Date(o.deliveredAt).toLocaleString("en-PH")}` : ""}.
                                </p>
                              </div>
                            ) : (
                              <p className="text-[14px] text-[#7A6A5A]">No proof image attached.</p>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="px-4 md:px-6 py-6 bg-[#FCFCFA] xl:min-h-[calc(100vh-73px)]">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <p className="text-[12px] font-semibold tracking-[0.18em] uppercase text-[#9A5A3A] mb-1">Current Order</p>
              <p className="text-[14px] text-[#6B5C4D]">{itemCount} item{itemCount === 1 ? "" : "s"}</p>
            </div>
            <button
              type="button"
              onClick={clear}
              className="rounded-lg px-3 py-2 text-[13px] font-medium text-[#7A5A4A] hover:bg-[#F5F1EC] hover:text-[#A63A2B] transition-colors"
            >
              Clear order
            </button>
          </div>

          <div className="rounded-xl border border-[#E3DDD5] bg-white min-h-[280px] overflow-hidden">
            {order.length === 0 ? (
              <div className="py-14 px-6 text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#F7F4F0] text-[#8A7668]">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M6 7V6a4 4 0 118 0v1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    <path d="M3.5 7h17l-1 14H4.5l-1-14z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                  </svg>
                </div>
                <p className="text-[18px] font-semibold text-[#4F4135]">No items yet</p>
                <p className="mt-2 text-[14px] leading-[1.7] text-[#7A6A5A]">
                  Select a product to start building the order.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#EBE6DF]">
                {order.map((line) => (
                  <li key={line.product.id} className="px-4 py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-medium text-[#2C1E12] leading-[1.35]">{line.product.name}</p>
                      <p className="mt-1 text-[13px] text-[#7A6A5A]">{peso(line.product.price)} each</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => minus(line.product.id)}
                        className="h-9 w-9 rounded-lg border border-[#DCD5CB] bg-white text-[#5F5143] hover:bg-[#F8F6F2] hover:text-[#2C1E12] transition-colors"
                        aria-label={`Decrease ${line.product.name}`}
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-[15px] font-semibold text-[#2C1E12] tabular-nums">{line.qty}</span>
                      <button
                        type="button"
                        onClick={() => add(line.product)}
                        className="h-9 w-9 rounded-lg border border-[#D8B9A8] bg-[#FFF9F5] text-[#9A5A3A] hover:bg-[#FBEFE8] transition-colors"
                        aria-label={`Increase ${line.product.name}`}
                      >
                        +
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 rounded-xl border border-[#E3DDD5] bg-white px-4 py-4 space-y-3">
            <div className="flex items-center justify-between text-[14px] text-[#5F5143]">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium">{peso(total)}</span>
            </div>
            <div className="flex items-center justify-between text-[14px] text-[#5F5143]">
              <span>Items</span>
              <span className="tabular-nums font-medium">{itemCount}</span>
            </div>
            <div className="border-t border-[#EBE6DF] pt-3 flex items-center justify-between">
              <span className="text-[16px] font-semibold text-[#2C1E12]">Total</span>
              <span className="text-[24px] font-semibold text-[#2C1E12] tabular-nums">{peso(total)}</span>
            </div>
          </div>

          {paid && (
            <div className="mt-4 rounded-lg border border-[#CFE3D2] bg-[#F3FAF4] px-4 py-3 text-[#2F6B3F] text-[14px] leading-[1.6]">
              Order completed successfully.
            </div>
          )}

          <button
            type="button"
            onClick={checkout}
            disabled={order.length === 0}
            className="mt-4 w-full rounded-xl bg-[#2C1E12] px-6 py-4 text-[15px] font-semibold text-[#FAF7F2] transition-colors hover:bg-[#4A3427] disabled:cursor-not-allowed disabled:opacity-45"
          >
            Complete order
          </button>
          <p className="mt-3 text-[12px] leading-[1.6] text-[#7A6A5A] text-center">
            Review items before completing the order.
          </p>
        </aside>
      </main>
    </div>
  );
}
