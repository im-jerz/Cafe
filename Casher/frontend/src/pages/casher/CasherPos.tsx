import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { isCasherLoggedIn, logoutCasher } from "../../lib/casherAuth";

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
  status: "Pending" | "Confirmed" | "Completed";
  createdAt: string;
};

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3003";

const FALLBACK: Product[] = [
  { id: "espresso", name: "Espresso", price: 140, category: "Coffee", status: "Available" },
  { id: "latte", name: "Café Latte", price: 170, category: "Coffee", status: "Available" },
  { id: "cappuccino", name: "Cappuccino", price: 165, category: "Coffee", status: "Available" },
  { id: "pour-over", name: "Pour Over", price: 180, category: "Coffee", status: "Available" },
  { id: "spanish-latte", name: "Iced Spanish Latte", price: 190, category: "Coffee", status: "Available" },
  { id: "croissant", name: "Butter Croissant", price: 120, category: "Pastries", status: "Available" },
  { id: "banana-loaf", name: "Banana Walnut Loaf", price: 140, category: "Pastries", status: "Available" },
  { id: "cheesecake", name: "Calamansi Cheesecake", price: 180, category: "Pastries", status: "Available" },
];

export function CasherPos() {
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>(FALLBACK);
  const [order, setOrder] = useState<OrderLine[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [paid, setPaid] = useState(false);
  const [onlineOrders, setOnlineOrders] = useState<OnlineOrder[]>([]);
  const [ordersError, setOrdersError] = useState("");
  const [activeTab, setActiveTab] = useState<"pos" | "online">("pos");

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

  useEffect(() => {
    loadOrders();
    const t = window.setInterval(loadOrders, 3000); // auto-refresh so new orders appear quickly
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
  };

  const updateStatus = async (id: string, status: "Confirmed" | "Completed") => {
    try {
      await fetch(`${API_BASE}/api/orders/${encodeURIComponent(id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      await loadOrders();
    } catch { /* ignore */ }
  };

  const handleLogout = () => {
    logoutCasher();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F6F1E8] text-espresso font-body">
      <header className="border-b border-line/80 bg-cream/90 backdrop-blur-sm sticky top-0 z-20">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-5 md:px-8 py-4">
          <div className="flex items-end gap-4">
            <div>
              <p className="font-display text-[28px] leading-none text-espresso">Hiraya</p>
              <p className="mt-1 text-[10px] tracking-[0.28em] uppercase text-bark/60">Café · POS</p>
            </div>
            <span className="hidden sm:inline-block h-8 w-px bg-line" aria-hidden="true" />
            <p className="hidden sm:block font-body text-[13px] text-bark/70">Cashier: <span className="text-espresso">0x123</span></p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="border border-line px-4 py-2.5 font-body text-[12px] tracking-[0.14em] uppercase text-bark/80 transition-all duration-300 hover:border-bark/40 hover:text-espresso"
          >
            Log out
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1500px] grid-cols-1 lg:grid-cols-[1fr_420px] gap-0">
        <section className="px-5 md:px-8 py-8 md:py-10 lg:border-r border-line/80">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-6">
            <div>
              <p className="font-body text-[11px] tracking-[0.3em] uppercase text-clay mb-3">Point of Sale</p>
              <h1 className="font-display text-[clamp(34px,4vw,52px)] leading-[1.05] tracking-[-0.02em]">Take an order.</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("pos")}
                className={`px-4 py-2 font-body text-[12px] tracking-[0.12em] uppercase transition-all duration-300 border ${activeTab === "pos" ? "bg-espresso text-cream border-espresso" : "bg-transparent text-bark/75 border-line hover:border-bark/40 hover:text-espresso"}`}
              >
                Walk-in POS
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("online")}
                className={`px-4 py-2 font-body text-[12px] tracking-[0.12em] uppercase transition-all duration-300 border flex items-center gap-2 ${activeTab === "online" ? "bg-espresso text-cream border-espresso" : "bg-transparent text-bark/75 border-line hover:border-bark/40 hover:text-espresso"}`}
              >
                <span>Online Orders</span>
                {pendingOnlineCount > 0 && (
                  <span className={`inline-flex min-w-5 h-5 items-center justify-center rounded-full px-1 text-[10px] ${activeTab === "online" ? "bg-cream text-espresso" : "bg-[#C45A4A] text-white"}`}>
                    {pendingOnlineCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {pendingOnlineCount > 0 && activeTab !== "online" && (
            <button type="button" onClick={() => setActiveTab("online")} className="mb-6 w-full border border-[#E3C9A8] bg-[#FBF3E7] px-4 py-3 text-left flex items-center justify-between gap-4 hover:bg-[#F8EEDC] transition-colors">
              <p className="font-body text-[14px] text-[#7A4B2F]">
                <span className="font-medium">{pendingOnlineCount} new online order{pendingOnlineCount > 1 ? "s" : ""}</span> waiting for confirmation.
              </p>
              <span className="font-body text-[12px] tracking-[0.08em] uppercase text-[#7A4B2F]">View</span>
            </button>
          )}

          {activeTab === "pos" && (
            <>
              <div className="flex flex-wrap gap-2 mb-6">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-4 py-2 font-body text-[12px] tracking-[0.12em] uppercase transition-all duration-300 border ${
                      activeCategory === cat
                        ? "bg-espresso text-cream border-espresso"
                        : "bg-transparent text-bark/75 border-line hover:border-bark/40 hover:text-espresso"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => add(product)}
                className="group text-left bg-cream/70 border border-line/80 p-5 transition-all duration-300 hover:bg-white hover:border-bark/25 hover:-translate-y-[2px]"
              >
                <p className="font-body text-[10px] tracking-[0.22em] uppercase text-bark/50 mb-4">{product.category}</p>
                <p className="font-display text-[24px] leading-[1.15] text-espresso group-hover:text-bark transition-colors duration-300">
                  {product.name}
                </p>
                <p className="mt-5 font-body text-[15px] text-bark/75">₱{product.price.toFixed(2)}</p>
              </button>
            ))}
          </div>
            </>
          )}

          {activeTab === "online" && (
          <div className="mt-2">
            <div className="flex items-end justify-between gap-4 mb-5">
              <div>
                <p className="font-body text-[11px] tracking-[0.28em] uppercase text-clay mb-2">Online Orders</p>
                <h2 className="font-display text-[30px] leading-[1.1] text-espresso">Incoming online orders</h2>
                <p className="mt-2 font-body text-[13px] text-bark/60">New client orders appear here automatically (auto-refresh every 3s).</p>
              </div>
              <button type="button" onClick={loadOrders} className="font-body text-[12px] text-bark/65 underline underline-offset-4 hover:text-espresso">Refresh</button>
            </div>
            {ordersError && <p className="font-body text-[13px] text-[#A04A3A] mb-4">{ordersError}</p>}
            {onlineOrders.length === 0 ? (
              <div className="border border-line/70 bg-cream/50 px-5 py-8 text-center">
                <p className="font-display text-[24px] text-bark/45 italic">No online orders yet</p>
              </div>
            ) : (
              <div className="space-y-4">
                {onlineOrders.map((o) => (
                  <div key={o.id} className="border border-line/80 bg-white/55 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-body text-[11px] tracking-[0.16em] uppercase text-bark/50">{o.id} · {new Date(o.createdAt).toLocaleString("en-PH")}</p>
                        <p className="mt-2 font-display text-[24px] text-espresso">{o.customerName}</p>
                        <p className="font-body text-[13px] text-bark/65 mt-1">{o.phone}</p>
                      </div>
                      <span className={`inline-flex px-2.5 py-1 rounded-full font-body text-[11px] ${o.status === "Completed" ? "bg-[#EDF4E8] text-[#557245]" : o.status === "Confirmed" ? "bg-[#F3EEE2] text-[#7A6530]" : "bg-[#F6ECEA] text-[#A04A3A]"}`}>{o.status}</span>
                    </div>
                    <p className="mt-3 font-body text-[13px] leading-[1.7] text-bark/75"><span className="text-bark/50">Address:</span> {o.address}</p>
                    {o.notes && <p className="mt-1 font-body text-[13px] leading-[1.7] text-bark/75"><span className="text-bark/50">Notes:</span> {o.notes}</p>}
                    <div className="mt-3 border-t border-line/60 pt-3 space-y-1">
                      {o.items.map((it, i) => (
                        <div key={i} className="flex justify-between gap-4 font-body text-[13px] text-bark/80">
                          <span>{it.qty}x {it.name}</span>
                          <span className="tabular-nums">₱{(it.price * it.qty).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-3">
                      <div className="font-body text-[13px] text-bark/75">
                        <span className="mr-4">Total: <span className="text-espresso">₱{Number(o.subtotal).toFixed(2)}</span></span>
                        <span className="mr-4">Downpayment: <span className="text-moss">₱{Number(o.downpayment).toFixed(2)}</span></span>
                        <span>Ref: <span className="text-espresso">{o.paymentRef}</span></span>
                      </div>
                      <div className="flex gap-2">
                        {o.status === "Pending" && <button type="button" onClick={() => updateStatus(o.id, "Confirmed")} className="px-3 py-2 border border-line font-body text-[11px] uppercase tracking-[0.08em] hover:border-bark/30">Confirm</button>}
                        {o.status !== "Completed" && <button type="button" onClick={() => updateStatus(o.id, "Completed")} className="px-3 py-2 bg-espresso text-cream font-body text-[11px] uppercase tracking-[0.08em] hover:bg-bark">Complete</button>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}
        </section>

        <aside className="px-5 md:px-8 py-8 md:py-10 bg-[#FBF8F3]">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <p className="font-body text-[11px] tracking-[0.28em] uppercase text-clay mb-2">Current Order</p>
              <p className="font-body text-[13px] text-bark/60">{itemCount} item{itemCount === 1 ? "" : "s"}</p>
            </div>
            <button
              type="button"
              onClick={clear}
              className="font-body text-[12px] tracking-[0.08em] text-bark/55 underline decoration-line underline-offset-4 hover:text-clay transition-colors"
            >
              Clear
            </button>
          </div>

          <div className="border-t border-line/80 min-h-[280px]">
            {order.length === 0 ? (
              <div className="py-14 text-center">
                <p className="font-display text-[26px] text-bark/45 italic">No items yet</p>
                <p className="mt-3 font-body text-[14px] leading-[1.8] text-bark/55">
                  Select a product to start building the order.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-line/70">
                {order.map((line) => (
                  <li key={line.product.id} className="py-4 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-display text-[20px] text-espresso leading-[1.2]">{line.product.name}</p>
                      <p className="mt-1 font-body text-[13px] text-bark/60">₱{line.product.price.toFixed(2)}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => minus(line.product.id)}
                        className="h-8 w-8 border border-line text-bark/70 hover:border-bark/40 hover:text-espresso transition-colors"
                        aria-label={`Decrease ${line.product.name}`}
                      >
                        −
                      </button>
                      <span className="w-5 text-center font-body text-[14px] text-espresso tabular-nums">{line.qty}</span>
                      <button
                        type="button"
                        onClick={() => add(line.product)}
                        className="h-8 w-8 border border-line text-bark/70 hover:border-bark/40 hover:text-espresso transition-colors"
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

          <div className="border-t border-line/80 pt-5 mt-2 space-y-3">
            <div className="flex items-center justify-between font-body text-[14px] text-bark/75">
              <span>Subtotal</span>
              <span className="tabular-nums">₱{total.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between font-display text-[28px] text-espresso pt-2">
              <span>Total</span>
              <span className="tabular-nums">₱{total.toFixed(2)}</span>
            </div>
          </div>

          {paid && (
            <div className="mt-6 border border-[#B9D2AA] bg-[#F3F8F1] px-4 py-3 text-[#3F5A34] font-body text-[14px] leading-[1.7]">
              Order completed successfully.
            </div>
          )}

          <button
            type="button"
            onClick={checkout}
            disabled={order.length === 0}
            className="mt-6 w-full bg-espresso px-6 py-4 font-body text-[13px] tracking-[0.18em] uppercase text-cream transition-all duration-300 hover:bg-bark disabled:cursor-not-allowed disabled:opacity-45"
          >
            Complete order
          </button>
        </aside>
      </main>
    </div>
  );
}


