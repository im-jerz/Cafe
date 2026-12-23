import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ADMIN_EMAIL, logoutAdmin } from "../../lib/adminAuth";

type Props = {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
};

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: DashboardIcon, note: "Overview" },
  { to: "/menu", label: "Menu", icon: MenuIcon, note: "Products & prices" },
  { to: "/inventory", label: "Inventory", icon: InventoryIcon, note: "Stock & forecast" },
  { to: "/sales", label: "Sales", icon: SalesIcon, note: "Orders & records" },
];

export function AdminLayout({ title, subtitle, actions, children }: Props) {
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logoutAdmin();
    navigate("/login", { replace: true });
  };

  const today = new Date().toLocaleDateString("en-PH", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  return (
    <div className="min-h-screen bg-cream text-espresso font-body lg:grid lg:grid-cols-[252px_1fr]">
      {/* Mobile top bar */}
      <div className="lg:hidden sticky top-0 z-30 bg-cream/95 backdrop-blur border-b border-line/70 px-4 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex items-center justify-center w-10 h-10 rounded-[10px] border border-line/80 bg-white text-bark/75 hover:text-espresso"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="admin-sidebar"
        >
          {mobileOpen ? <CloseIcon /> : <MenuToggleIcon />}
        </button>
        <div className="min-w-0 text-center">
          <p className="font-display text-[22px] leading-none text-espresso">Hiraya</p>
          <p className="mt-1 text-[10.5px] text-bark/55">Cafe admin</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center justify-center w-10 h-10 rounded-[10px] border border-line/80 bg-white text-bark/65 hover:text-espresso"
          aria-label="Log out"
          title="Log out"
        >
          <LogoutIcon />
        </button>
      </div>

      {/* Mobile overlay */}
      {mobileOpen && (
        <button
          type="button"
          className="lg:hidden fixed inset-0 z-20 rounded-none bg-[#2F2A26]/25 backdrop-blur-[1px]"
          aria-label="Close menu"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="admin-sidebar"
        className={`bg-[#EFEBE4] border-r border-line/70 z-30 lg:sticky lg:top-0 lg:h-screen lg:self-start lg:overflow-y-auto ${mobileOpen ? "fixed inset-y-0 left-0 w-[272px] block overflow-y-auto shadow-[8px_0_30px_rgba(47,42,38,0.10)]" : "hidden lg:block"}`}
      >
        <div className="flex h-full min-h-screen flex-col lg:min-h-full">
          <div className="px-6 py-6 border-b border-line/60">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-[27px] leading-none text-espresso">Hiraya</p>
                <p className="mt-2 text-[11px] text-bark/55">Cafe admin</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-[10px] border border-line/80 text-bark/60 hover:text-espresso"
                aria-label="Close menu"
              >
                <CloseIcon />
              </button>
            </div>
          </div>

          <div className="px-3.5 py-5 flex-1">
            <p className="px-3 mb-2.5 text-[11.5px] font-medium text-bark/55">Navigation</p>
            <nav className="flex flex-col gap-1" aria-label="Admin navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 px-2.5 py-2.5 rounded-[12px] border transition-colors duration-200 ${
                        isActive
                          ? "bg-white border-line/80 text-espresso shadow-[0_1px_3px_rgba(47,42,38,0.05)]"
                          : "border-transparent text-bark/80 hover:bg-white/55 hover:text-espresso"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className={`inline-flex items-center justify-center w-9 h-9 rounded-[10px] border shrink-0 ${isActive ? "bg-[#F3EFE8] border-line/70 text-espresso" : "bg-white/35 border-transparent text-bark/60 group-hover:text-espresso"}`}>
                          <Icon />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-medium leading-[1.25]">{item.label}</span>
                          <span className="block mt-0.5 text-[11px] leading-[1.3] text-bark/55">{item.note}</span>
                        </span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="px-5 py-5 border-t border-line/60">
            <p className="text-[11.5px] font-medium text-bark/55 mb-1.5">Signed in as</p>
            <p className="text-[12.5px] leading-[1.55] text-bark/80 break-words">{ADMIN_EMAIL}</p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3.5 inline-flex items-center gap-2 rounded-[10px] border border-line/80 bg-white/70 px-3 py-2 text-[12.5px] text-bark/80 hover:bg-white hover:text-espresso"
            >
              <LogoutIcon />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="border-b border-line/70 bg-cream/90 backdrop-blur-sm sticky top-0 lg:top-0 z-10">
          <div className="px-5 md:px-8 py-4 md:py-5 max-w-[1380px] mx-auto flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div>
              <p className="text-[12px] text-bark/55 mb-1">{today}</p>
              <h1 className="text-[clamp(22px,2.4vw,28px)] font-semibold leading-tight tracking-[-0.015em] text-espresso">{title}</h1>
              {subtitle && <p className="mt-1.5 text-[13px] leading-[1.6] text-bark/70 max-w-[720px]">{subtitle}</p>}
            </div>
            {actions && <div className="flex items-center gap-3 shrink-0">{actions}</div>}
          </div>
        </header>
        <main className="px-5 md:px-8 py-6 md:py-7 max-w-[1380px] mx-auto w-full">{children}</main>
      </div>
    </div>
  );
}

function DashboardIcon() {
  return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 9.5 12 3l9 6.5" /><path d="M5 10.5V21h14V10.5" /></svg>);
}
function MenuIcon() {
  return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>);
}
function InventoryIcon() {
  return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 7.5 12 3l8 4.5-8 4.5-8-4.5Z" /><path d="M4 7.5V16.5L12 21l8-4.5V7.5" /><path d="M12 12v9" /></svg>);
}
function SalesIcon() {
  return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 19h16" /><path d="M7 16V9" /><path d="M12 16V5" /><path d="M17 16v-7" /></svg>);
}
function LogoutIcon() {
  return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>);
}
function MenuToggleIcon() {
  return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>);
}
function CloseIcon() {
  return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>);
}
