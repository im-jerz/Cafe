import { NavLink, useNavigate } from "react-router-dom";
import { ADMIN_EMAIL, logoutAdmin } from "../../lib/adminAuth";

type Props = {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
};

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: DashboardIcon },
  { to: "/menu", label: "Menu Management", icon: MenuIcon },
  { to: "/sales", label: "Sales Monitoring", icon: SalesIcon },
];

export function AdminLayout({ title, subtitle, children }: Props) {
  const navigate = useNavigate();

  const handleLogout = () => {
    logoutAdmin();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F6F1E8] text-espresso font-body lg:grid lg:grid-cols-[280px_1fr]">
      <aside className="bg-[#2C1E12] text-cream lg:min-h-screen lg:sticky lg:top-0 lg:h-screen border-b lg:border-b-0 lg:border-r border-[#3A2A1C]">
        <div className="flex h-full flex-col px-6 py-6 md:px-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-display text-[30px] leading-none text-cream">Hiraya</p>
              <p className="mt-2 text-[10px] tracking-[0.3em] uppercase text-cream/55">Café · Admin</p>
            </div>
          </div>

          <div className="mt-10 hidden lg:block">
            <p className="font-body text-[10px] tracking-[0.26em] uppercase text-cream/40 mb-4">Navigation</p>
          </div>

          <nav className="mt-6 lg:mt-0 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0" aria-label="Admin navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 px-3 py-3 text-[14px] tracking-[0.01em] transition-all duration-300 border shrink-0 ${
                      isActive
                        ? "bg-cream/10 border-cream/15 text-cream"
                        : "border-transparent text-cream/68 hover:text-cream hover:bg-cream/[0.05]"
                    }`
                  }
                >
                  <Icon />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-8 lg:mt-auto pt-6 border-t border-cream/10">
            <p className="font-body text-[10px] tracking-[0.22em] uppercase text-cream/40 mb-3">Signed in</p>
            <p className="font-body text-[13px] leading-[1.7] text-cream/78 break-words">{ADMIN_EMAIL}</p>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-5 inline-flex items-center gap-2 font-body text-[12px] tracking-[0.14em] uppercase text-cream/65 hover:text-cream transition-colors duration-300"
            >
              <LogoutIcon />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="border-b border-line/80 bg-[#F6F1E8]/90 backdrop-blur-sm sticky top-0 z-10">
          <div className="px-5 md:px-8 py-5 md:py-6">
            <p className="font-body text-[11px] tracking-[0.28em] uppercase text-clay mb-2">Admin</p>
            <h1 className="font-display text-[clamp(32px,4vw,48px)] leading-[1.05] tracking-[-0.02em] text-espresso">{title}</h1>
            {subtitle && <p className="mt-3 font-body text-[15px] leading-[1.8] text-bark/72 max-w-[720px]">{subtitle}</p>}
          </div>
        </header>
        <main className="px-5 md:px-8 py-7 md:py-8">{children}</main>
      </div>
    </div>
  );
}

function DashboardIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M3 9.5 12 3l9 6.5" />
      <path d="M5 10.5V21h14V10.5" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function SalesIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M4 19h16" />
      <path d="M7 16V9" />
      <path d="M12 16V5" />
      <path d="M17 16v-7" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}
