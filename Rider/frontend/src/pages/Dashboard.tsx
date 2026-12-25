import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE, clearSession, getStoredRider, getToken } from "../lib/auth";
import type { Rider } from "../lib/auth";
import { ChangePasswordCard } from "../components/ChangePasswordCard";
import { ToastViewport } from "../components/ui/Toast";
import type { ToastItem, ToastKind } from "../components/ui/Toast";

type Presence = {
  riderId: string;
  status: "online" | "offline";
  lastSeenAt: string;
};

type AssignedOrder = {
  id: string;
  customerName: string;
  phone: string;
  address: string;
  notes?: string;
  items: Array<{ name: string; price: number; qty: number }>;
  subtotal: number;
  status: string;
  createdAt: string;
  deliveryProof?: string;
  deliveryProofs?: string[];
  deliveredAt?: string;
};

const PROOF_MAX_INPUT_BYTES = 10 * 1024 * 1024; // allow larger pick, then compress
const PROOF_ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the selected image."));
    };
    img.src = url;
  });
}

async function getGeoTag(): Promise<string> {
  if (!("geolocation" in navigator)) return "Location: unavailable";
  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60000,
      });
    });
    const lat = pos.coords.latitude.toFixed(6);
    const lng = pos.coords.longitude.toFixed(6);
    return `Location: ${lat}, ${lng}`;
  } catch {
    return "Location: unavailable";
  }
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lines: string[],
) {
  const padding = Math.round(Math.max(10, width * 0.018));
  const fontSize = Math.max(12, Math.round(width * 0.028));
  const lineHeight = Math.round(fontSize * 1.35);
  const boxHeight = padding * 2 + lineHeight * lines.length;

  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fillRect(0, height - boxHeight, width, boxHeight);

  ctx.font = `${fontSize}px Arial, sans-serif`;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#FFFFFF";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 2;

  lines.forEach((line, i) => {
    ctx.fillText(line, padding, height - boxHeight + padding + i * lineHeight);
  });
  ctx.restore();
}

async function compressImageToDataUrl(file: File, watermarkLines: string[]): Promise<string> {
  if (!PROOF_ALLOWED_TYPES.has(file.type)) {
    throw new Error("Only JPG, PNG, or WEBP images are allowed.");
  }
  if (file.size > PROOF_MAX_INPUT_BYTES) {
    throw new Error("Image is too large. Please choose an image up to 10MB.");
  }

  const img = await loadImageFromFile(file);
  const maxDim = 1600;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the image.");
  ctx.drawImage(img, 0, 0, width, height);
  drawWatermark(ctx, width, height, watermarkLines);

  // Compress to JPEG (good size/quality for proof photos). Try a few qualities.
  const qualities = [0.82, 0.72, 0.62, 0.52];
  let out = "";
  for (const q of qualities) {
    out = canvas.toDataURL("image/jpeg", q);
    // Rough base64 size estimate
    const bytes = Math.ceil((out.length - "data:image/jpeg;base64,".length) * 3 / 4);
    if (bytes <= 2 * 1024 * 1024) return out;
  }
  // Last resort: shrink further
  const smallW = Math.round(width * 0.75);
  const smallH = Math.round(height * 0.75);
  canvas.width = smallW;
  canvas.height = smallH;
  const ctx2 = canvas.getContext("2d");
  if (!ctx2) throw new Error("Could not process the image.");
  ctx2.drawImage(img, 0, 0, smallW, smallH);
  drawWatermark(ctx2, smallW, smallH, watermarkLines);
  out = canvas.toDataURL("image/jpeg", 0.6);
  const bytes = Math.ceil((out.length - "data:image/jpeg;base64,".length) * 3 / 4);
  if (bytes > 2 * 1024 * 1024) {
    throw new Error("Image is still too large after compression. Please take a closer or lower-resolution photo.");
  }
  return out;
}

function formatMoney(value: number) {
  return `₱${Number(value || 0).toFixed(2)}`;
}

function formatDateTime(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function statusTone(status: string) {
  if (status === "Completed") return "border-[#B9D2AA] bg-[#F3F8F1] text-[#3F5A34]";
  if (status === "Out for Delivery") return "border-[#C9D8E8] bg-[#F3F7FB] text-[#3F5E7A]";
  if (status === "Confirmed") return "border-[#E6D3A8] bg-[#FBF6E8] text-[#7A5A1A]";
  return "border-[#DDB9AE] bg-[#FDF4F2] text-[#8F3D2E]";
}

export function Dashboard() {
  const navigate = useNavigate();
  const [rider, setRider] = useState<Rider | null>(getStoredRider());
  const [presence, setPresence] = useState<Presence | null>(null);
  const [orders, setOrders] = useState<AssignedOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [proofByOrder, setProofByOrder] = useState<Record<string, [({ dataUrl: string; name: string } | null), ({ dataUrl: string; name: string } | null)]>>({});
  const [proofErrorByOrder, setProofErrorByOrder] = useState<Record<string, string>>({});
  const [completingOrderId, setCompletingOrderId] = useState<string>("");

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const el = menuRef.current;
      if (el && !el.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  const show = (kind: ToastKind, message: string, _ms?: number) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, kind, message }]);
  };

  const remove = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    const token = getToken();
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    let alive = true;
    const headers = { Authorization: `Bearer ${token}` };

    const loadMe = async () => {
      const res = await fetch(`${API_BASE}/api/rider/auth/me`, { headers });
      if (!res.ok) throw new Error("unauthorized");
      const data = await res.json();
      if (!alive) return;
      setRider(data.rider);
      setPresence(data.presence ?? null);
    };

    const sendHeartbeat = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/rider/auth/heartbeat`, { method: "POST", headers });
        if (!res.ok) throw new Error("unauthorized");
        const data = await res.json();
        if (alive) setPresence(data.presence ?? null);
      } catch {
        // ignore transient errors; next tick will retry
      }
    };

    const loadOrders = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/rider/auth/my-orders`, { headers });
        if (!res.ok) throw new Error("failed");
        const data = await res.json();
        if (alive) {
          setOrders(Array.isArray(data.orders) ? data.orders : []);
          setOrdersError("");
        }
      } catch {
        if (alive) setOrdersError("Could not load assigned deliveries.");
      }
    };

    (async () => {
      try {
        await loadMe();
        await sendHeartbeat(); // mark online immediately so cashier can see this rider
        await loadOrders();
      } catch {
        clearSession();
        navigate("/login", { replace: true });
      } finally {
        if (alive) setLoading(false);
      }
    })();

    // Keep presence fresh so cashier sees the rider as online automatically.
    const t = window.setInterval(() => {
      void sendHeartbeat();
      void loadOrders();
    }, 15000);

    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [navigate]);

  const handleProofSelect = async (order: AssignedOrder, slot: 0 | 1, file: File | null) => {
    const orderId = order.id;
    setProofErrorByOrder((prev) => ({ ...prev, [orderId]: "" }));

    setProofByOrder((prev) => {
      const current = prev[orderId] || [null, null];
      const nextSlots: [({ dataUrl: string; name: string } | null), ({ dataUrl: string; name: string } | null)] = [...current];
      nextSlots[slot] = null;
      return { ...prev, [orderId]: nextSlots };
    });

    if (!file) return;

    try {
      const geo = await getGeoTag();
      const now = new Date().toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "medium" });
      const watermarkLines = [
        `Hiraya Cafe Delivery Proof • ${orderId}`,
        `Time: ${now}`,
        geo,
        `Rider: ${rider?.name || "-"} • Customer: ${order.customerName || "-"}`,
      ];
      const dataUrl = await compressImageToDataUrl(file, watermarkLines);
      setProofByOrder((prev) => {
        const current = prev[orderId] || [null, null];
        const nextSlots: [({ dataUrl: string; name: string } | null), ({ dataUrl: string; name: string } | null)] = [...current];
        nextSlots[slot] = { dataUrl, name: file.name };
        return { ...prev, [orderId]: nextSlots };
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not process the image.";
      setProofErrorByOrder((prev) => ({ ...prev, [orderId]: message }));
    }
  };

  const markDelivered = async (orderId: string) => {
    if (completingOrderId) return;
    const slots = proofByOrder[orderId] || [null, null];
    const images = slots.map((s) => s?.dataUrl).filter(Boolean) as string[];
    if (images.length < 2) {
      setProofErrorByOrder((prev) => ({ ...prev, [orderId]: "Please upload or take 2 delivery proof photos." }));
      return;
    }

    const token = getToken();
    if (!token) {
      show("error", "Your session has expired. Please log in again.");
      return;
    }

    setCompletingOrderId(orderId);
    setProofErrorByOrder((prev) => ({ ...prev, [orderId]: "" }));
    try {
      const res = await fetch(`${API_BASE}/api/rider/auth/orders/${encodeURIComponent(orderId)}/complete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ proofImages: images }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || (data && data.ok === false)) {
        throw new Error((data && (data.message || data.error)) || "Could not mark the order as delivered.");
      }

      // Refresh orders list
      const ordersRes = await fetch(`${API_BASE}/api/rider/auth/my-orders`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (ordersRes.ok) {
        const ordersData = await ordersRes.json().catch(() => null);
        if (ordersData && Array.isArray(ordersData.orders)) setOrders(ordersData.orders);
      }

      setProofByOrder((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      show("success", "Order marked as delivered.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not mark the order as delivered.";
      setProofErrorByOrder((prev) => ({ ...prev, [orderId]: message }));
      show("error", message);
    } finally {
      setCompletingOrderId("");
    }
  };

  const logout = async () => {
    const token = getToken();
    try {
      await fetch(`${API_BASE}/api/rider/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {}
    clearSession();
    navigate("/login", { replace: true });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-cream flex items-center justify-center px-6">
        <div className="text-center">
          <p className="font-display text-[28px] text-espresso">Hiraya <span className="italic text-clay">Café</span></p>
          <p className="mt-3 font-body text-[14px] tracking-[0.08em] uppercase text-muted">Loading your shift...</p>
        </div>
      </div>
    );
  }

  if (!rider) return null;

  const isOnline = presence?.status === "online";
  const activeOrders = orders.filter((o) => o.status !== "Completed");
  const completedOrders = orders.filter((o) => o.status === "Completed");

  return (
    <div className="min-h-screen bg-cream text-espresso">
      <ToastViewport items={toasts} onDismiss={remove} />

      {/* Floating rider menu (replaces top navbar) */}
      <div ref={menuRef} className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
        {menuOpen && (
          <div
            id="rider-menu-panel"
            className="w-[min(320px,calc(100vw-3rem))] border border-line bg-paper shadow-[0_18px_50px_rgba(44,30,18,0.18)]"
            role="menu"
            aria-label="Rider menu"
          >
            <div className="px-5 py-4 border-b border-line bg-espresso text-cream grain">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-cream/25 bg-cream/10 font-display text-[18px] text-cream shrink-0">
                  H
                </span>
                <div className="min-w-0">
                  <p className="font-display text-[20px] leading-none tracking-[-0.01em] text-cream">
                    Hiraya <span className="italic text-[#E8C9A8]">Café</span>
                  </p>
                  <p className="mt-1 font-body text-[10px] tracking-[0.2em] uppercase text-cream/55">
                    Rider portal
                  </p>
                </div>
              </div>
            </div>

            <div className="px-5 py-4 border-b border-line">
              <p className="font-body text-[11px] tracking-[0.12em] uppercase text-muted">Signed in as</p>
              <p className="mt-1.5 font-body text-[15px] text-espresso break-words">{rider.name}</p>
              <div className="mt-3">
                <span
                  className={`inline-flex items-center gap-2 border px-2.5 py-1 font-body text-[11px] tracking-[0.06em] uppercase ${
                    isOnline
                      ? "border-[#B9D2AA] bg-[#F3F8F1] text-[#3F5A34]"
                      : "border-line bg-sand/60 text-muted"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${isOnline ? "bg-[#5E8A4A]" : "bg-[#A89A8C]"}`} aria-hidden="true" />
                  {isOnline ? "On duty" : "Off duty"}
                </span>
              </div>
            </div>

            <div className="p-2">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setShowChangePassword(true);
                }}
                className="w-full flex items-center justify-between gap-3 px-3 py-3 font-body text-[14px] text-espresso hover:bg-sand/60 transition-colors duration-150"
                role="menuitem"
              >
                <span>Change password</span>
                <span className="text-muted" aria-hidden="true">›</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void logout();
                }}
                className="w-full flex items-center justify-between gap-3 px-3 py-3 font-body text-[14px] text-espresso hover:bg-sand/60 transition-colors duration-150"
                role="menuitem"
              >
                <span>Log out</span>
                <span className="text-muted" aria-hidden="true">↗</span>
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="inline-flex h-14 w-14 items-center justify-center rounded-full border border-espresso bg-espresso text-cream shadow-[0_10px_28px_rgba(44,30,18,0.28)] hover:bg-bark transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-clay focus:ring-offset-2 focus:ring-offset-cream"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="rider-menu-panel"
        >
          {menuOpen ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          )}
        </button>
      </div>

      <main className="max-w-[1280px] mx-auto px-5 md:px-8 py-7 md:py-10">
        {/* Shift status */}
        <section className="border border-line bg-paper p-5 md:p-7 fade-up">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="max-w-[720px]">
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <span
                  className={`inline-flex items-center gap-2 border px-3 py-1.5 font-body text-[12px] tracking-[0.08em] uppercase ${
                    isOnline
                      ? "border-[#B9D2AA] bg-[#F3F8F1] text-[#3F5A34]"
                      : "border-line bg-sand/60 text-muted"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${isOnline ? "bg-[#5E8A4A]" : "bg-[#A89A8C]"}`}
                    aria-hidden="true"
                  />
                  {isOnline ? "On duty" : "Off duty"}
                </span>
                <span className="font-body text-[12px] text-muted">
                  {isOnline ? "Visible to the cashier for delivery assignment" : "Not currently visible to the cashier"}
                </span>
              </div>

              <p className="font-body text-[11px] tracking-[0.24em] uppercase text-clay mb-2">Your shift</p>
              <h1 className="font-display text-[clamp(34px,5vw,52px)] leading-[1.02] tracking-[-0.02em] text-espresso">
                Good day, {rider.name.split(" ")[0] || rider.name}.
              </h1>
              <p className="mt-4 font-body text-[15px] leading-[1.85] text-muted max-w-[620px]">
                Keep this page open while you&apos;re on duty. New deliveries assigned by the cashier will appear below automatically.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4 min-w-0 lg:min-w-[280px]">
              <div className="border border-line bg-cream px-4 py-4">
                <p className="font-body text-[11px] tracking-[0.14em] uppercase text-muted">Active</p>
                <p className="mt-2 font-display text-[34px] leading-none text-espresso tabular-nums">{activeOrders.length}</p>
                <p className="mt-2 font-body text-[12px] text-muted">deliveries</p>
              </div>
              <div className="border border-line bg-cream px-4 py-4">
                <p className="font-body text-[11px] tracking-[0.14em] uppercase text-muted">Completed</p>
                <p className="mt-2 font-display text-[34px] leading-none text-espresso tabular-nums">{completedOrders.length}</p>
                <p className="mt-2 font-body text-[12px] text-muted">this session</p>
              </div>
            </div>
          </div>
        </section>

        <div className="mt-6 grid grid-cols-1 xl:grid-cols-[1.35fr_0.65fr] gap-6 items-start">
          {/* Deliveries */}
          <section className="border border-line bg-paper fade-up fade-up-delay-1">
            <div className="px-5 md:px-7 py-5 border-b border-line flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-body text-[11px] tracking-[0.24em] uppercase text-clay mb-2">Deliveries</p>
                <h2 className="font-display text-[30px] md:text-[34px] leading-[1.1] text-espresso">Assigned to you</h2>
              </div>
              <p className="font-body text-[12px] text-muted">Updates every 15 seconds</p>
            </div>

            <div className="p-5 md:p-7">
              {ordersError && (
                <p className="mb-5 border border-[#D89A8C] bg-[#FDF4F2] px-4 py-3 font-body text-[14px] leading-[1.7] text-[#8F3D2E]" role="alert">
                  {ordersError}
                </p>
              )}

              {orders.length === 0 ? (
                <div className="border border-dashed border-[#D6CABB] bg-cream/70 px-6 py-12 text-center">
                  <p className="font-display text-[28px] leading-[1.2] text-espresso">No deliveries yet</p>
                  <p className="mt-3 font-body text-[14px] leading-[1.8] text-muted max-w-[360px] mx-auto">
                    When the cashier assigns an order to you, the details will show up here. Stay on this page so you remain visible.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {orders.map((o) => (
                    <article key={o.id} className="border border-line bg-cream/40">
                      <div className="px-5 py-5 md:px-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-body text-[11px] tracking-[0.14em] uppercase text-muted">
                              {o.id} <span className="mx-2 text-line">|</span> {formatDateTime(o.createdAt)}
                            </p>
                            <h3 className="mt-3 font-display text-[28px] leading-[1.1] text-espresso break-words">
                              {o.customerName}
                            </h3>
                            <p className="mt-2 font-body text-[14px] text-bark">{o.phone}</p>
                          </div>
                          <span className={`inline-flex px-3 py-1.5 border font-body text-[12px] tracking-[0.04em] ${statusTone(o.status)}`}>
                            {o.status}
                          </span>
                        </div>

                        <div className="mt-5 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-5 border-t border-line pt-5">
                          <div>
                            <p className="font-body text-[11px] tracking-[0.14em] uppercase text-muted mb-2">Delivery address</p>
                            <p className="font-body text-[16px] leading-[1.8] text-espresso">{o.address}</p>
                            {o.notes && (
                              <p className="mt-3 font-body text-[14px] leading-[1.8] text-muted">
                                <span className="text-bark">Note:</span> {o.notes}
                              </p>
                            )}
                          </div>
                          <div className="md:text-right">
                            <p className="font-body text-[11px] tracking-[0.14em] uppercase text-muted mb-2">Total to collect</p>
                            <p className="font-display text-[28px] leading-none text-espresso tabular-nums">{formatMoney(o.subtotal)}</p>
                          </div>
                        </div>

                        <div className="mt-5 border-t border-line pt-4">
                          <p className="font-body text-[11px] tracking-[0.14em] uppercase text-muted mb-3">Items</p>
                          <div className="space-y-2">
                            {o.items.map((it, i) => (
                              <div key={`${o.id}-${i}`} className="flex items-baseline justify-between gap-4 font-body text-[14px] text-bark">
                                <span className="min-w-0">
                                  <span className="text-espresso tabular-nums">{it.qty}×</span> {it.name}
                                </span>
                                <span className="tabular-nums text-muted shrink-0">{formatMoney(it.price * it.qty)}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="mt-5 border-t border-line pt-4">
                          {o.status === "Completed" ? (
                            <div>
                              <p className="font-body text-[11px] tracking-[0.14em] uppercase text-muted mb-2">Delivery proof</p>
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
                                            className="h-28 w-28 border border-line object-cover bg-sand/40"
                                          />
                                        </a>
                                      ))}
                                    </div>
                                    <p className="font-body text-[13px] text-muted">
                                      Delivered{o.deliveredAt ? ` on ${formatDateTime(o.deliveredAt)}` : ""}.
                                    </p>
                                  </div>
                                ) : (
                                  <p className="font-body text-[14px] text-muted">Completed (no proof image attached).</p>
                                );
                              })()}
                            </div>
                          ) : (o.status === "Out for Delivery" || o.status === "Confirmed") ? (
                            <div>
                              <p className="font-body text-[11px] tracking-[0.14em] uppercase text-muted mb-2">Mark as delivered</p>
                              <p className="font-body text-[13px] leading-[1.7] text-muted mb-3">
                                Upload or take <span className="text-espresso font-medium">2 photos</span> as delivery proof. Each photo is watermarked with time, location, rider, and order details.
                              </p>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {[0, 1].map((slot) => {
                                  const s = (proofByOrder[o.id] || [null, null])[slot as 0 | 1];
                                  return (
                                    <div key={slot} className="border border-line bg-cream/40 p-3">
                                      <p className="font-body text-[12px] tracking-[0.06em] uppercase text-muted mb-2">Photo {slot + 1}</p>
                                      {s ? (
                                        <div className="space-y-2">
                                          <img
                                            src={s.dataUrl}
                                            alt={`Selected delivery proof ${slot + 1}`}
                                            className="h-36 w-full border border-line object-cover bg-sand/40"
                                          />
                                          <div className="flex items-center justify-between gap-2">
                                            <p className="font-body text-[12px] text-espresso truncate min-w-0">{s.name}</p>
                                            <button
                                              type="button"
                                              onClick={() => void handleProofSelect(o, slot as 0 | 1, null)}
                                              className="font-body text-[12px] text-[#8F3D2E] underline underline-offset-2 shrink-0"
                                              disabled={completingOrderId === o.id}
                                            >
                                              Remove
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        <label className="flex min-h-[144px] cursor-pointer flex-col items-center justify-center border border-dashed border-[#D6CABB] bg-paper px-4 py-5 text-center hover:bg-sand/30 transition-colors">
                                          <input
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            capture="environment"
                                            className="sr-only"
                                            onChange={(e) => {
                                              const f = e.target.files?.[0] || null;
                                              void handleProofSelect(o, slot as 0 | 1, f);
                                              e.currentTarget.value = "";
                                            }}
                                            disabled={completingOrderId === o.id}
                                          />
                                          <span className="font-body text-[13px] font-medium text-espresso">Take / upload photo</span>
                                          <span className="mt-1 font-body text-[12px] text-muted">JPG, PNG, or WEBP</span>
                                        </label>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>

                              {proofErrorByOrder[o.id] && (
                                <p className="mt-3 border border-[#D89A8C] bg-[#FDF4F2] px-3 py-2.5 font-body text-[13px] leading-[1.7] text-[#8F3D2E]" role="alert">
                                  {proofErrorByOrder[o.id]}
                                </p>
                              )}

                              <div className="mt-4">
                                <button
                                  type="button"
                                  onClick={() => void markDelivered(o.id)}
                                  disabled={completingOrderId === o.id || !((proofByOrder[o.id] || [null, null])[0] && (proofByOrder[o.id] || [null, null])[1])}
                                  className="inline-flex items-center justify-center rounded-none border border-espresso bg-espresso px-5 py-3 font-body text-[12px] tracking-[0.14em] uppercase text-cream transition-colors duration-200 hover:bg-bark disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {completingOrderId === o.id ? "Submitting..." : "Mark as delivered"}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="font-body text-[13px] leading-[1.7] text-muted">
                              Waiting for the cashier to confirm this order before delivery.
                            </p>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Rider details */}
          <aside className="border border-line bg-paper fade-up fade-up-delay-2">
            <div className="px-5 md:px-6 py-5 border-b border-line">
              <p className="font-body text-[11px] tracking-[0.24em] uppercase text-clay mb-2">Rider details</p>
              <h2 className="font-display text-[28px] leading-[1.1] text-espresso">Your account</h2>
            </div>
            <div className="px-5 md:px-6 py-5 space-y-0">
              <div className="py-4 border-b border-line">
                <p className="font-body text-[11px] tracking-[0.12em] uppercase text-muted">Name</p>
                <p className="mt-2 font-body text-[16px] text-espresso">{rider.name}</p>
              </div>
              <div className="py-4 border-b border-line">
                <p className="font-body text-[11px] tracking-[0.12em] uppercase text-muted">Email</p>
                <p className="mt-2 font-body text-[15px] text-espresso break-words">{rider.email}</p>
              </div>
              <div className="py-4 border-b border-line">
                <p className="font-body text-[11px] tracking-[0.12em] uppercase text-muted">Phone</p>
                <p className="mt-2 font-body text-[16px] text-espresso">{rider.phone || "—"}</p>
              </div>
              <div className="py-4 border-b border-line">
                <p className="font-body text-[11px] tracking-[0.12em] uppercase text-muted">Account status</p>
                <p className="mt-2 font-body text-[15px] text-[#3F5A34]">{rider.status}</p>
              </div>
              <div className="py-4">
                <p className="font-body text-[11px] tracking-[0.12em] uppercase text-muted">Rider ID</p>
                <p className="mt-2 font-body text-[13px] text-muted break-all">{rider.id}</p>
              </div>
            </div>
            <div className="px-5 md:px-6 py-5 border-t border-line bg-cream/50">
              <p className="font-body text-[13px] leading-[1.8] text-muted">
                Need to update your details? Contact the Hiraya Café admin.
              </p>
            </div>
          </aside>
        </div>

      </main>

      <ChangePasswordCard
        open={showChangePassword}
        onClose={() => setShowChangePassword(false)}
        onNotify={show}
      />
    </div>
  );
}
