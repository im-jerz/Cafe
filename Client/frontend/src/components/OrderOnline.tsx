import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

type MenuItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  status: "Available" | "Unavailable";
  description: string;
  image?: string;
};

type CartItem = { item: MenuItem; qty: number };

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3002";

const fallback: MenuItem[] = [
  { id: "seed-1", name: "Espresso", category: "Coffee", price: 140, status: "Available", description: "Double shot, rich and bold." },
  { id: "seed-2", name: "Café Latte", category: "Coffee", price: 170, status: "Available", description: "Velvety steamed milk with latte art." },
  { id: "seed-3", name: "Cappuccino", category: "Coffee", price: 165, status: "Available", description: "Equal parts espresso, milk, and foam." },
  { id: "seed-5", name: "Iced Spanish Latte", category: "Coffee", price: 190, status: "Available", description: "Sweet, creamy, house-made." },
  { id: "seed-6", name: "Butter Croissant", category: "Pastries", price: 120, status: "Available", description: "Flaky, baked fresh at dawn." },
  { id: "seed-8", name: "Calamansi Cheesecake", category: "Pastries", price: 180, status: "Available", description: "Bright, creamy, local citrus." },
];

type Form = { firstName: string; middleName: string; lastName: string; phone: string; address: string; notes: string; downpayment: string; paymentRef: string };
type Errors = Partial<Record<keyof Form, string>> & { items?: string };

const empty: Form = { firstName: "", middleName: "", lastName: "", phone: "", address: "", notes: "", downpayment: "", paymentRef: "" };

function capFirst(value: string) {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function sanitizeNameInput(value: string) {
  // allow letters, spaces, single quote, period only
  let v = value.replace(/[^A-Za-z'\. ]/g, "");
  // no leading space
  v = v.replace(/^ +/, "");
  // only one space total
  const parts = v.split(" ");
  if (parts.length > 2) v = parts[0] + " " + parts.slice(1).join("");
  // only one single quote and one period total
  let quote = 0;
  let dot = 0;
  v = v.split("").filter((ch) => {
    if (ch === "'") { quote++; return quote <= 1; }
    if (ch === ".") { dot++; return dot <= 1; }
    return true;
  }).join("");
  // max 30 chars
  v = v.slice(0, 30);
  return capFirst(v);
}

function validateName(value: string, label: string, required: boolean): string | undefined {
  const v = value.trim();
  if (!required && !v) return undefined;
  if (required && !v) return `${label} is required.`;
  if (v.length <= 3) return `${label} must be more than 3 characters.`;
  if (v.length > 30) return `${label} must be 30 characters or less.`;
  if (/^[ ]/.test(value)) return `${label} cannot start with a space.`;
  if (/\s{2,}/.test(value) || (value.match(/ /g) || []).length > 1) return `${label} can contain only one space.`;
  if (/[0-9]/.test(v)) return `${label} cannot contain numbers.`;
  if (/[^A-Za-z'\. ]/.test(v)) return `${label} can only contain letters, a single quote, or a period.`;
  if ((v.match(/'/g) || []).length > 1) return `${label} can contain only one single quote.`;
  if ((v.match(/\./g) || []).length > 1) return `${label} can contain only one period.`;
  if (!/^[A-Z]/.test(v)) return `${label} must start with a capital letter.`;
  return undefined;
}

function validate(form: Form, cart: CartItem[], total: number): Errors {
  const e: Errors = {};
  const fn = validateName(form.firstName, "First name", true);
  const mn = validateName(form.middleName, "Middle name", false);
  const ln = validateName(form.lastName, "Last name", true);
  if (fn) e.firstName = fn;
  if (mn) e.middleName = mn;
  if (ln) e.lastName = ln;
  if (!/^\+?\d[\d\s-]{6,14}$/.test(form.phone.trim())) e.phone = "Please enter a valid phone number.";
  if (form.address.trim().length < 10) e.address = "Please enter your complete delivery address.";
  if (cart.length === 0) e.items = "Please select at least one item to order.";
  const dp = Number(form.downpayment);
  const min = Math.ceil(total * 0.5);
  if (!form.downpayment.trim()) e.downpayment = "Downpayment amount is required.";
  else if (!/^\d+(\.\d{1,2})?$/.test(form.downpayment.trim())) e.downpayment = "Enter a valid amount (up to 2 decimals).";
  else if (dp < min) e.downpayment = `Downpayment must be at least 50% of total (₱${min.toFixed(2)}).`;
  else if (dp > total) e.downpayment = "Downpayment cannot be greater than the total.";
  if (form.paymentRef.trim().length < 4) e.paymentRef = "Payment reference is required (e.g. GCash reference number).";
  return e;
}

export function OrderOnline() {
  const [menu, setMenu] = useState<MenuItem[]>(fallback);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [form, setForm] = useState<Form>(empty);
  const [touched, setTouched] = useState<Partial<Record<keyof Form, boolean>>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<{ id: string; total: number; downpayment: number } | null>(null);
  const [serverError, setServerError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/menu`);
        if (!res.ok) return;
        const data = (await res.json()) as MenuItem[];
        if (alive && Array.isArray(data)) setMenu(data.filter((m) => m.status !== "Unavailable"));
      } catch { /* fallback */ }
    })();
    return () => { alive = false; };
  }, []);

  const total = useMemo(() => cart.reduce((s, c) => s + c.item.price * c.qty, 0), [cart]);
  const minDown = Math.ceil(total * 0.5);

  useEffect(() => {
    if (Object.keys(touched).length > 0 || errors.items) {
      setErrors(validate(form, cart, total));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, cart, total]);

  const add = (item: MenuItem) => {
    setSuccess(null);
    setCart((prev) => {
      const f = prev.find((p) => p.item.id === item.id);
      if (f) return prev.map((p) => p.item.id === item.id ? { ...p, qty: p.qty + 1 } : p);
      return [...prev, { item, qty: 1 }];
    });
  };
  const dec = (id: string) => setCart((prev) => prev.map((p) => p.item.id === id ? { ...p, qty: p.qty - 1 } : p).filter((p) => p.qty > 0));

  const set = (k: keyof Form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
  };
  const blur = (k: keyof Form) => setTouched((t) => ({ ...t, [k]: true }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setServerError("");
    setTouched({ firstName: true, middleName: true, lastName: true, phone: true, address: true, notes: true, downpayment: true, paymentRef: true });
    const next = validate(form, cart, total);
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: [form.firstName.trim(), form.middleName.trim(), form.lastName.trim()].filter(Boolean).join(" "),
          firstName: form.firstName.trim(),
          middleName: form.middleName.trim(),
          lastName: form.lastName.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          notes: form.notes.trim(),
          downpayment: Number(form.downpayment),
          paymentRef: form.paymentRef.trim(),
          items: cart.map((c) => ({ id: c.item.id, name: c.item.name, price: c.item.price, qty: c.qty, category: c.item.category })),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error((data && (data.message || data.error)) || "Could not place order.");
      setSuccess({ id: data.order.id, total: data.order.subtotal, downpayment: data.order.downpayment });
      setCart([]);
      setForm(empty);
      setTouched({});
      setErrors({});
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Could not place order.");
    } finally {
      setSubmitting(false);
    }
  };

  const input = "w-full border bg-white/75 px-4 py-3 font-body text-[14px] text-espresso outline-none transition-all duration-300 placeholder:text-bark/35 focus:border-bark focus:bg-white";
  const ok = "border-line";
  const bad = "border-[#D86A5A] bg-[#FFF8F7]";

  return (
    <section id="order" className="bg-cream text-espresso">
      <div className="mx-auto max-w-[1600px]">
        <div className="grid grid-cols-1 lg:grid-cols-2 min-h-[700px]">
          <div className="relative min-h-[52vh] lg:min-h-full overflow-hidden reveal">
            <img
              src="https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80"
              alt="Coffee cups prepared on a wooden table"
              className="absolute inset-0 img-cover"
              loading="lazy"
              decoding="async"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-espresso/65 via-espresso/25 to-espresso/10" />
            <div className="absolute bottom-0 left-0 p-8 md:p-12 z-10 max-w-[560px]">
              <p className="font-body text-[11px] tracking-[0.3em] uppercase text-cream/70 mb-4">05 / Order Online</p>
              <h2 className="font-display text-cream text-[clamp(36px,5vw,68px)] leading-[0.95] tracking-[-0.02em]">
                Your favorite cup,
                <span className="block italic text-[#E8D6C0]">ready for you.</span>
              </h2>
              <p className="mt-6 font-body text-[16px] leading-[1.9] text-cream/78">
                Pick your order, leave your details, and pay a downpayment to confirm. No account needed.
              </p>
            </div>
          </div>

          <div className="px-6 md:px-12 lg:px-14 py-14 md:py-18 bg-[#FBF8F3]">
            <div className="reveal">
              <p className="font-body text-[11px] tracking-[0.28em] uppercase text-clay mb-3">Online Order</p>
              <h3 className="font-display text-[36px] leading-[1.1] text-espresso">Place an order</h3>
              <p className="mt-3 font-body text-[14px] leading-[1.8] text-bark/70 max-w-[520px]">
                Select items, fill in your details, and submit. Your order will be sent to our cashier for confirmation.
              </p>
            </div>

            {success && (
              <div className="mt-8 border border-[#B9D2AA] bg-[#F3F8F1] px-5 py-4 text-[#3F5A34]">
                <p className="font-body text-[14px] leading-[1.8]">
                  <span className="font-medium">Order placed successfully!</span> Order ID: <span className="font-mono">{success.id}</span>.
                  {" "}Downpayment received: ₱{success.downpayment.toFixed(2)} / Total: ₱{success.total.toFixed(2)}. We&apos;ll confirm your order shortly.
                </p>
              </div>
            )}

            <form onSubmit={submit} className="mt-8 space-y-8" noValidate>
              <div>
                <div className="flex items-center justify-between gap-4 mb-4">
                  <p className="font-body text-[12px] tracking-[0.18em] uppercase text-bark/70">1. Choose items</p>
                  {cart.length > 0 && <span className="font-body text-[12px] text-bark/55">{cart.reduce((s,c)=>s+c.qty,0)} item(s)</span>}
                </div>
                <div className="space-y-2 max-h-[280px] overflow-auto pr-1">
                  {menu.map((item) => {
                    const inCart = cart.find((c) => c.item.id === item.id);
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-4 border-b border-line/70 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.image ? (
                            <img src={item.image} alt={item.name} className="h-14 w-14 object-cover border border-line/70 bg-sand shrink-0" loading="lazy" />
                          ) : (
                            <div className="h-14 w-14 border border-line/70 bg-sand/70 flex items-center justify-center font-body text-[10px] text-bark/40 shrink-0">No img</div>
                          )}
                          <div className="min-w-0">
                            <p className="font-display text-[18px] text-espresso leading-[1.2]">{item.name}</p>
                            <p className="font-body text-[12px] text-bark/55 mt-1">₱{item.price.toFixed(2)}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {inCart ? (
                            <>
                              <button type="button" onClick={() => dec(item.id)} className="h-8 w-8 border border-line text-bark/70 hover:border-bark/40">−</button>
                              <span className="w-5 text-center font-body text-[13px] tabular-nums">{inCart.qty}</span>
                              <button type="button" onClick={() => add(item)} className="h-8 w-8 border border-line text-bark/70 hover:border-bark/40">+</button>
                            </>
                          ) : (
                            <button type="button" onClick={() => add(item)} className="px-3 py-2 border border-line font-body text-[11px] tracking-[0.1em] uppercase text-bark/75 hover:border-bark/40 hover:text-espresso">Add</button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {errors.items && <p className="mt-2 font-body text-[12px] text-[#A04A3A]">{errors.items}</p>}
                <div className="mt-4 flex items-center justify-between font-body text-[14px] text-bark/75 border-t border-line/70 pt-3">
                  <span>Total</span>
                  <span className="font-display text-[24px] text-espresso">₱{total.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-4">
                <p className="font-body text-[12px] tracking-[0.18em] uppercase text-bark/70">2. Your details</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block mb-2 font-body text-[12px] tracking-[0.1em] uppercase text-bark/65" htmlFor="o-first">First name</label>
                    <input id="o-first" className={`${input} ${touched.firstName && errors.firstName ? bad : ok}`} value={form.firstName} onChange={(e)=>set("firstName",sanitizeNameInput(e.target.value))} onBlur={()=>blur("firstName")} placeholder="Juan" maxLength={30} />
                    {touched.firstName && errors.firstName && <p className="mt-2 font-body text-[12px] text-[#A04A3A]">{errors.firstName}</p>}
                  </div>
                  <div>
                    <label className="block mb-2 font-body text-[12px] tracking-[0.1em] uppercase text-bark/65" htmlFor="o-middle">Middle name <span className="normal-case tracking-normal text-bark/40">(optional)</span></label>
                    <input id="o-middle" className={`${input} ${touched.middleName && errors.middleName ? bad : ok}`} value={form.middleName} onChange={(e)=>set("middleName",sanitizeNameInput(e.target.value))} onBlur={()=>blur("middleName")} placeholder="Santos" maxLength={30} />
                    {touched.middleName && errors.middleName && <p className="mt-2 font-body text-[12px] text-[#A04A3A]">{errors.middleName}</p>}
                  </div>
                  <div>
                    <label className="block mb-2 font-body text-[12px] tracking-[0.1em] uppercase text-bark/65" htmlFor="o-last">Last name</label>
                    <input id="o-last" className={`${input} ${touched.lastName && errors.lastName ? bad : ok}`} value={form.lastName} onChange={(e)=>set("lastName",sanitizeNameInput(e.target.value))} onBlur={()=>blur("lastName")} placeholder="Dela Cruz" maxLength={30} />
                    {touched.lastName && errors.lastName && <p className="mt-2 font-body text-[12px] text-[#A04A3A]">{errors.lastName}</p>}
                  </div>
                </div>
                <div>
                  <label className="block mb-2 font-body text-[12px] tracking-[0.1em] uppercase text-bark/65" htmlFor="o-phone">Phone number</label>
                  <input id="o-phone" className={`${input} ${touched.phone && errors.phone ? bad : ok}`} value={form.phone} onChange={(e)=>set("phone",e.target.value)} onBlur={()=>blur("phone")} placeholder="09XX XXX XXXX" />
                  {touched.phone && errors.phone && <p className="mt-2 font-body text-[12px] text-[#A04A3A]">{errors.phone}</p>}
                </div>
                <div>
                  <label className="block mb-2 font-body text-[12px] tracking-[0.1em] uppercase text-bark/65" htmlFor="o-address">Delivery address</label>
                  <textarea id="o-address" rows={3} className={`${input} ${touched.address && errors.address ? bad : ok} resize-y`} value={form.address} onChange={(e)=>set("address",e.target.value)} onBlur={()=>blur("address")} placeholder="House no., street, barangay, city" />
                  {touched.address && errors.address && <p className="mt-2 font-body text-[12px] text-[#A04A3A]">{errors.address}</p>}
                </div>
                <div>
                  <label className="block mb-2 font-body text-[12px] tracking-[0.1em] uppercase text-bark/65" htmlFor="o-notes">Notes <span className="normal-case tracking-normal text-bark/40">(optional)</span></label>
                  <input id="o-notes" className={`${input} ${ok}`} value={form.notes} onChange={(e)=>set("notes",e.target.value)} placeholder="e.g. less ice, no sugar" />
                </div>
              </div>

              <div className="space-y-4">
                <p className="font-body text-[12px] tracking-[0.18em] uppercase text-bark/70">3. Downpayment</p>
                <p className="font-body text-[13px] leading-[1.8] text-bark/65">A minimum 50% downpayment is required to confirm your order. Pay via GCash and enter the reference number.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block mb-2 font-body text-[12px] tracking-[0.1em] uppercase text-bark/65" htmlFor="o-dp">Downpayment amount (PHP)</label>
                    <input id="o-dp" inputMode="decimal" className={`${input} ${touched.downpayment && errors.downpayment ? bad : ok}`} value={form.downpayment} onChange={(e)=>set("downpayment", e.target.value.replace(/[^\d.]/g, ""))} onBlur={()=>blur("downpayment")} placeholder={total > 0 ? `Min ₱${minDown.toFixed(2)}` : "0.00"} />
                    {touched.downpayment && errors.downpayment && <p className="mt-2 font-body text-[12px] text-[#A04A3A]">{errors.downpayment}</p>}
                  </div>
                  <div>
                    <label className="block mb-2 font-body text-[12px] tracking-[0.1em] uppercase text-bark/65" htmlFor="o-ref">GCash reference no.</label>
                    <input id="o-ref" className={`${input} ${touched.paymentRef && errors.paymentRef ? bad : ok}`} value={form.paymentRef} onChange={(e)=>set("paymentRef",e.target.value)} onBlur={()=>blur("paymentRef")} placeholder="e.g. 1002345678901" />
                    {touched.paymentRef && errors.paymentRef && <p className="mt-2 font-body text-[12px] text-[#A04A3A]">{errors.paymentRef}</p>}
                  </div>
                </div>
              </div>

              {serverError && <p className="font-body text-[13px] text-[#A04A3A]">{serverError}</p>}

              <button type="submit" disabled={submitting} className="w-full bg-espresso px-6 py-4 font-body text-[13px] tracking-[0.18em] uppercase text-cream transition-all duration-300 hover:bg-bark disabled:cursor-not-allowed disabled:opacity-60">
                {submitting ? "Placing order..." : "Place order & confirm downpayment"}
              </button>
              <p className="font-body text-[11px] leading-[1.7] text-bark/50">No account needed. By placing an order, you confirm your details and downpayment are correct.</p>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
