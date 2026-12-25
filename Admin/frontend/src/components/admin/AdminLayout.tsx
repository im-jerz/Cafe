import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ADMIN_EMAIL, logoutAdmin } from "../../lib/adminAuth";

/**
 * Admin shell layout adapted from TailAdmin (free Tailwind CSS admin dashboard template).
 * https://github.com/TailAdmin/tailadmin-free-tailwind-dashboard-template (MIT)
 */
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
  { to: "/deliveries", label: "Deliveries", icon: DeliveryIcon, note: "Monitor delivery status" },
  { to: "/complaints", label: "Feedback", icon: FeedbackIcon, note: "Client complaints" },
  { to: "/rider-applications", label: "Rider Applications", icon: RidersIcon, note: "Delivery applicants" },
  { to: "/casher-accounts", label: "Casher Account", icon: CasherIcon, note: "POS login account" },
];

export function AdminLayout({ title, subtitle, actions, children }: Props) {
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("hiraya_admin_sidebar_collapsed") === "1"; } catch { return false; }
  });

  const toggleCollapsed = () => {
    setCollapsed((v) => {
      const next = !v;
      try { localStorage.setItem("hiraya_admin_sidebar_collapsed", next ? "1" : "0"); } catch {}
      return next;
    });
  };

  const handleLogout = () => {
    logoutAdmin();
    navigate("/login", { replace: true });
  };

  const today = new Date().toLocaleDateString("en-PH", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  return (
    <div className="min-h-screen bg-cream text-espresso font-body lg:flex">
      {/* Mobile top bar */}
      <div className="lg:hidden sticky top-0 z-30 bg-white border-b border-line px-4 py-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-line bg-white text-bark hover:text-espresso hover:bg-sand"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="admin-sidebar"
        >
          {mobileOpen ? <CloseIcon /> : <MenuToggleIcon />}
        </button>
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-moss text-white text-[15px] font-semibold">H</span>
          <span className="font-semibold text-[17px] tracking-[-0.01em] text-espresso truncate">Hiraya Admin</span>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-line bg-white text-bark hover:text-espresso"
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
          className="lg:hidden fixed inset-0 z-20 rounded-none bg-[#1D2939]/30"
          aria-label="Close menu"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="admin-sidebar"
        className={`bg-[#1C2434] border-r border-[#2E3A4D] z-30 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 lg:overflow-y-auto transition-[width] duration-200 ${collapsed ? "lg:w-[88px]" : "lg:w-[300px]"} ${mobileOpen ? "fixed inset-y-0 left-0 w-[300px] block overflow-y-auto shadow-[0_20px_50px_rgba(0,0,0,0.32)]" : "hidden lg:block"}`}
      >
        <div className="flex h-full min-h-screen flex-col lg:min-h-full">
          <div className={`px-4 py-5 border-b border-[#2E3A4D] ${collapsed ? "lg:px-3" : "lg:px-6 lg:py-7"}`}>
            <div className={`flex items-start gap-3 ${collapsed ? "lg:flex-col lg:items-center lg:gap-3" : "justify-between"}`}>
              <div className={`flex items-center gap-3 min-w-0 ${collapsed ? "lg:justify-center" : ""}`}>
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-moss text-white text-[18px] font-semibold shadow-[0_8px_20px_rgba(70,95,255,0.35)]">H</span>
                <div className={`${collapsed ? "lg:hidden" : ""}`}>
                  <p className="font-semibold text-[24px] leading-none tracking-[-0.02em] text-white">Hiraya <span className="text-[#C47A58]">Cafe</span></p>
                  <p className="mt-2 text-[15px] text-[#9CA3AF]">Admin dashboard</p>
                </div>
              </div>
              <div className={`flex items-center gap-2 ${collapsed ? "lg:w-full lg:justify-center" : ""}`}>
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#3D4A5E] text-[#9CA3AF] hover:text-white hover:bg-[#333A48]"
                  aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-pressed={collapsed}
                  title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                  <CollapseIcon collapsed={collapsed} />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#3D4A5E] text-[#9CA3AF] hover:text-white"
                  aria-label="Close menu"
                >
                  <CloseIcon />
                </button>
              </div>
            </div>
          </div>

          <div className={`px-4 py-6 flex-1 ${collapsed ? "lg:px-3" : ""}`}>
            <p className={`px-3 mb-3 text-[15px] font-semibold uppercase tracking-[0.10em] text-[#8A99AF] ${collapsed ? "lg:hidden" : ""}`}>Menu</p>
            <nav className="flex flex-col gap-1.5" aria-label="Admin navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 rounded-lg transition-colors duration-200 ${
                        collapsed ? "lg:justify-center lg:px-0 lg:py-3 px-3.5 py-3" : "px-3.5 py-3"
                      } ${
                        isActive
                          ? "bg-[#333A48] text-white"
                          : "text-[#DEE4EE] hover:bg-[#333A48]/70 hover:text-white"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className={`inline-flex items-center justify-center w-6 h-6 shrink-0 ${isActive ? "text-[#C47A58]" : "text-[#9CA3AF] group-hover:text-white"}`}>
                          <Icon />
                        </span>
                        <span className={`min-w-0 flex-1 ${collapsed ? "lg:hidden" : ""}`}>
                          <span className="block text-[17px] font-medium leading-[1.25]">{item.label}</span>
                        </span>
                        {isActive && <span className={`ml-auto h-2 w-2 rounded-full bg-[#9A5A3A] ${collapsed ? "lg:hidden" : ""}`} aria-hidden="true" />}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className={`mx-4 mb-5 mt-auto rounded-2xl border border-[#2E3A4D] bg-[#24303F] p-4 ${collapsed ? "lg:mx-2 lg:p-2 lg:bg-transparent lg:border-transparent" : ""}`}>
            <p className={`text-[14px] font-medium uppercase tracking-[0.08em] text-[#8A99AF] mb-2 ${collapsed ? "lg:hidden" : ""}`}>Signed in as</p>
            <div className={`flex items-center gap-3 ${collapsed ? "lg:justify-center" : ""}`}>
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#9A5A3A]/20 text-[#C47A58] text-[15px] font-semibold">A</span>
              <p className={`text-[15px] leading-[1.45] text-[#DEE4EE] break-words min-w-0 ${collapsed ? "lg:hidden" : ""}`}>{ADMIN_EMAIL}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Log out"
              className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#3D4A5E] bg-[#1C2434] px-3 py-3 text-[15px] font-medium text-[#DEE4EE] hover:bg-[#333A48] hover:text-white ${collapsed ? "lg:mt-3 lg:px-0 lg:w-10 lg:h-10 lg:mx-auto" : ""}`}
            >
              <LogoutIcon />
              <span className={`${collapsed ? "lg:hidden" : ""}`}>Log out</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-white sticky top-0 z-10">
          <div className="px-4 md:px-6 xl:px-10 py-4 md:py-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-[28px] md:text-[30px] font-semibold leading-tight tracking-[-0.02em] text-espresso">{title}</h1>
              {subtitle ? (
                <p className="mt-1.5 text-[16px] leading-[1.6] text-bark">{subtitle}</p>
              ) : (
                <p className="mt-1.5 text-[16px] leading-[1.6] text-bark">{today}</p>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {actions}
              <div className="hidden md:flex items-center gap-3 pl-3 border-l border-line">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#FBF1EC] text-moss text-[16px] font-semibold">A</span>
                <div className="min-w-0">
                  <p className="text-[16px] font-medium text-espresso leading-tight">Admin</p>
                  <p className="text-[15px] text-bark leading-tight mt-0.5">Hiraya Cafe</p>
                </div>
              </div>
            </div>
          </div>
        </header>
        <main className="p-4 md:p-6 xl:p-10">{children}</main>
      </div>
    </div>
  );
}

function DashboardIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 9.5 12 3l9 6.5" /><path d="M5 10.5V21h14V10.5" /></svg>);
}
function MenuIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>);
}
function InventoryIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7.5 12 3l8 4.5-8 4.5-8-4.5Z" /><path d="M4 7.5V16.5L12 21l8-4.5V7.5" /><path d="M12 12v9" /></svg>);
}
function SalesIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 19h16" /><path d="M7 16V9" /><path d="M12 16V5" /><path d="M17 16v-7" /></svg>);
}
function DeliveryIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 7h11v8H3z" /><path d="M14 10h4l3 3v2h-7v-5Z" /><circle cx="7.5" cy="18" r="1.5" /><circle cx="17.5" cy="18" r="1.5" /></svg>);
}
function RidersIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="8" r="3" /><path d="M5 20a7 7 0 0 1 14 0" /><path d="M16 11l2 2-2 2" /></svg>);
}
function CasherIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 9h4" /><path d="M7 13h2" /><circle cx="16.5" cy="12.5" r="1.5" /></svg>);
}
function FeedbackIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /><path d="M8 9h8M8 13h5" /></svg>);
}
function LogoutIcon() {
  return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>);
}
function MenuToggleIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>);
}
function CloseIcon() {
  return (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>);
}
function CollapseIcon({ collapsed }: { collapsed: boolean }) {
  return collapsed ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
      <path d="M4 6v12" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M15 6l-6 6 6 6" />
      <path d="M20 6v12" />
    </svg>
  );
}
