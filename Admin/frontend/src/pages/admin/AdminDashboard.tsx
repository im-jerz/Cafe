import { Navigate } from "react-router-dom";
import { isAdminLoggedIn } from "../../lib/adminAuth";
import { AdminLayout } from "../../components/admin/AdminLayout";

const stats = [
  { label: "Today's Orders", value: "24", note: "Orders served today" },
  { label: "Revenue", value: "₱4,280.00", note: "Estimated gross sales" },
  { label: "Menu Items", value: "8", note: "Active items on menu" },
  { label: "Staff on Duty", value: "3", note: "Cashier and barista team" },
];

const recentOrders = [
  { id: "#1048", item: "Iced Spanish Latte", amount: "₱190.00", status: "Completed" },
  { id: "#1047", item: "Café Latte + Croissant", amount: "₱290.00", status: "Completed" },
  { id: "#1046", item: "Pour Over", amount: "₱180.00", status: "Completed" },
  { id: "#1045", item: "Calamansi Cheesecake", amount: "₱180.00", status: "Completed" },
];

export function AdminDashboard() {
  const loggedIn = isAdminLoggedIn();
  if (!loggedIn) return <Navigate to="/login" replace />;

  return (
    <AdminLayout
      title="Dashboard"
      subtitle="A quick overview of today's cafe activity."
    >
      <section aria-label="Summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-cream/70 border border-line/80 p-6">
            <p className="font-body text-[11px] tracking-[0.22em] uppercase text-bark/55 mb-5">{stat.label}</p>
            <p className="font-display text-[42px] leading-none text-espresso">{stat.value}</p>
            <p className="mt-4 font-body text-[13px] leading-[1.7] text-bark/65">{stat.note}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-6">
        <div className="bg-cream/60 border border-line/80 p-6 md:p-8">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <p className="font-body text-[11px] tracking-[0.24em] uppercase text-clay mb-2">Recent activity</p>
              <h2 className="font-display text-[32px] leading-[1.1] text-espresso">Latest orders</h2>
            </div>
            <p className="font-body text-[12px] text-bark/55">Sample overview</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse">
              <thead>
                <tr className="border-b border-line text-left">
                  <th className="py-3 pr-4 font-body text-[11px] tracking-[0.16em] uppercase font-medium text-bark/55">Order</th>
                  <th className="py-3 pr-4 font-body text-[11px] tracking-[0.16em] uppercase font-medium text-bark/55">Item</th>
                  <th className="py-3 pr-4 font-body text-[11px] tracking-[0.16em] uppercase font-medium text-bark/55">Amount</th>
                  <th className="py-3 font-body text-[11px] tracking-[0.16em] uppercase font-medium text-bark/55">Status</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.id} className="border-b border-line/70 hover:bg-white/50 transition-colors">
                    <td className="py-4 pr-4 font-body text-[14px] text-espresso">{order.id}</td>
                    <td className="py-4 pr-4 font-body text-[14px] text-bark/80">{order.item}</td>
                    <td className="py-4 pr-4 font-body text-[14px] text-bark/80 tabular-nums">{order.amount}</td>
                    <td className="py-4 font-body text-[13px] text-moss">{order.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="relative overflow-hidden border border-line/80 min-h-[320px] bg-espresso">
          <img
            src="https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1000&q=80"
            alt="Warm cafe interior with hanging lights"
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-espresso/75 via-espresso/30 to-espresso/10" />
          <div className="relative z-10 flex h-full flex-col justify-end p-7">
            <p className="font-body text-[11px] tracking-[0.24em] uppercase text-cream/65 mb-3">Hiraya Café</p>
            <h2 className="font-display text-[34px] leading-[1.1] text-cream">
              Keep every cup
              <span className="block italic text-[#E8D6C0]">consistent.</span>
            </h2>
          </div>
        </div>
      </section>
    </AdminLayout>
  );
}
