import { useEffect, useState } from "react";

const links = [
  { label: "Our Story", href: "#story" },
  { label: "Menu", href: "#menu" },
  { label: "Gallery", href: "#gallery" },
  { label: "Visit", href: "#visit" },
  { label: "Feedback", href: "#feedback" },
  { label: "Apply as Rider", href: "#apply-rider" },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onResize = () => { if (window.innerWidth >= 768) setOpen(false); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    const el = document.querySelector(href);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const solid = scrolled || open;

  return (
    <header
      className={`fixed top-0 left-0 w-full z-50 transition-all duration-500 ${
        solid ? "bg-cream/95 backdrop-blur-md shadow-[0_1px_0_#E2D9CC]" : "bg-transparent"
      }`}
    >
      <nav className="mx-auto flex max-w-[1400px] items-center justify-between px-6 md:px-10 py-5">
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="group flex flex-col items-start leading-none"
          aria-label="Hiraya Café home"
        >
          <span
            className={`font-display text-[26px] md:text-[30px] tracking-[0.01em] transition-colors duration-300 ${
              solid ? "text-espresso" : "text-cream"
            }`}
          >
            Hiraya
          </span>
          <span
            className={`mt-1 text-[10px] font-body tracking-[0.32em] uppercase transition-colors duration-300 ${
              solid ? "text-bark/70" : "text-cream/75"
            }`}
          >
            Café
          </span>
        </button>

        <ul className="hidden md:flex items-center gap-10">
          {links.map((l) => (
            <li key={l.href}>
              <button
                onClick={() => go(l.href)}
                className={`nav-link font-body text-[13px] tracking-[0.18em] uppercase transition-colors duration-300 ${
                  solid ? "text-espresso/80 hover:text-espresso" : "text-cream/85 hover:text-cream"
                }`}
              >
                {l.label}
              </button>
            </li>
          ))}
        </ul>

        <button
          className={`md:hidden flex flex-col justify-center gap-[5px] w-10 h-10 -mr-2 transition-colors duration-300 ${
            solid ? "text-espresso" : "text-cream"
          }`}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span className={`block h-px bg-current transition-all duration-300 ${open ? "translate-y-[6px] rotate-45" : ""}`} />
          <span className={`block h-px bg-current transition-all duration-300 ${open ? "opacity-0" : ""}`} />
          <span className={`block h-px bg-current transition-all duration-300 ${open ? "-translate-y-[6px] -rotate-45" : ""}`} />
        </button>
      </nav>

      <div
        className={`md:hidden overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "max-h-80 border-t border-line" : "max-h-0"
        }`}
      >
        <ul className="bg-cream/98 px-6 py-6 flex flex-col gap-5">
          {links.map((l) => (
            <li key={l.href}>
              <button
                onClick={() => go(l.href)}
                className="font-body text-[13px] tracking-[0.2em] uppercase text-espresso/80 hover:text-clay transition-colors"
              >
                {l.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}

