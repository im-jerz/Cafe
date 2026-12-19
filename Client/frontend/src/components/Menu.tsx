import { useEffect, useMemo, useState } from "react";

type MenuItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  status: "Available" | "Unavailable";
  description: string;
};

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || "http://localhost:3002";

const fallback: MenuItem[] = [
  { id: "f1", name: "Espresso", category: "Coffee", price: 140, status: "Available", description: "double shot, rich & bold" },
  { id: "f2", name: "Café Latte", category: "Coffee", price: 170, status: "Available", description: "velvety steamed milk, latte art" },
  { id: "f3", name: "Cappuccino", category: "Coffee", price: 165, status: "Available", description: "equal parts espresso, milk, foam" },
  { id: "f4", name: "Pour Over", category: "Coffee", price: 180, status: "Available", description: "single origin, hand-brewed" },
  { id: "f5", name: "Iced Spanish Latte", category: "Coffee", price: 190, status: "Available", description: "sweet, creamy, house-made" },
  { id: "f6", name: "Butter Croissant", category: "Pastries", price: 120, status: "Available", description: "flaky, baked fresh at dawn" },
  { id: "f7", name: "Banana Walnut Loaf", category: "Pastries", price: 140, status: "Available", description: "toasted, with whipped butter" },
  { id: "f8", name: "Calamansi Cheesecake", category: "Pastries", price: 180, status: "Available", description: "bright, creamy, local citrus" },
];

export function Menu() {
  const [items, setItems] = useState<MenuItem[]>(fallback);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/menu`);
        if (!res.ok) return;
        const data = (await res.json()) as MenuItem[];
        if (alive && Array.isArray(data)) {
          setItems(data.filter((i) => i.status === "Available"));
        }
      } catch {
        // keep fallback
      }
    })();
    return () => { alive = false; };
  }, []);

  const groups = useMemo(() => {
    const order = ["Coffee", "Non-Coffee", "Pastries", "Other"];
    const map = new Map<string, MenuItem[]>();
    for (const item of items) {
      const key = item.category || "Other";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return Array.from(map.entries()).sort((a, b) => {
      const ai = order.indexOf(a[0]);
      const bi = order.indexOf(b[0]);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
  }, [items]);

  return (
    <section id="menu" className="bg-[#F2EBE0] text-espresso">
      <div className="mx-auto max-w-[1600px]">
        <div className="grid grid-cols-1 lg:grid-cols-2 min-h-[720px]">
          <div className="relative min-h-[60vh] lg:min-h-full overflow-hidden reveal">
            <img
              src="https://images.unsplash.com/photo-1498804103079-a6351b050096?auto=format&fit=crop&w=1200&q=80"
              alt="Fresh coffee being poured into a ceramic cup"
              className="absolute inset-0 img-cover"
              loading="lazy"
              decoding="async"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-espresso/50 via-espresso/10 to-transparent" />
            <div className="absolute bottom-0 left-0 p-8 md:p-12 z-10">
              <p className="font-display italic text-cream text-[clamp(28px,4vw,48px)] leading-[1.2] max-w-[420px]">
                Made by hand,
                <span className="block">savored slowly.</span>
              </p>
            </div>
          </div>

          <div className="px-6 md:px-12 lg:px-16 xl:px-20 py-16 md:py-24 flex flex-col justify-center">
            <div className="reveal">
              <div className="flex items-center gap-6 mb-10">
                <span className="font-body text-[11px] tracking-[0.3em] uppercase text-bark/60">02 / The Menu</span>
                <span className="h-px flex-1 bg-line/80 line-grow" />
              </div>
              <h2 className="font-display text-[clamp(36px,4.5vw,64px)] leading-[1.05] tracking-[-0.02em] mb-4">
                Simple. <span className="italic text-bark/80">Considered.</span>
              </h2>
              <p className="font-body text-bark/75 text-[15px] leading-[1.8] max-w-[420px] mb-12">
                A small menu, done well. We focus on what we love and make it
                with care, every single time.
              </p>
            </div>

            {groups.map((group, idx) => (
              <div key={group[0]} className={`reveal ${idx === 0 ? "reveal-delay-1" : "reveal-delay-2"} ${idx > 0 ? "mt-12" : ""}`}>
                <p className="font-body text-[11px] tracking-[0.28em] uppercase text-clay mb-6">{group[0] === "Pastries" ? "From the oven" : group[0]}</p>
                <ul className="space-y-0">
                  {group[1].map((item) => (
                    <li key={item.id} className="menu-row border-b border-line/70 py-4 flex items-baseline justify-between gap-6">
                      <div>
                        <span className="font-display text-[20px] md:text-[22px] text-espresso">{item.name}</span>
                        <p className="font-body text-[13px] text-bark/60 mt-1 tracking-[0.01em]">{item.description}</p>
                      </div>
                      <span className="font-body text-[14px] text-bark/70 tracking-[0.04em] tabular-nums shrink-0">₱{item.price.toFixed(0)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            <p className="reveal reveal-delay-3 mt-10 font-body text-[12px] text-bark/55 tracking-[0.02em] leading-[1.8]">
              * Prices in PHP. Ask our barista about seasonal specials and
              plant-based milk options.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

