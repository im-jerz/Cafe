export function ClosingBanner() {
  return (
    <section className="relative h-[62vh] min-h-[420px] overflow-hidden grain">
      <img
        src="https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=1800&q=80"
        alt="Coffee beans and a cup of coffee on a rustic wooden surface"
        className="absolute inset-0 img-cover"
        loading="lazy"
        decoding="async"
      />
      <div className="absolute inset-0 bg-espresso/55" />
      <div className="relative z-10 h-full flex flex-col items-center justify-center text-center px-6">
        <p className="reveal font-body text-[11px] tracking-[0.35em] uppercase text-cream/70 mb-6">Hiraya Café</p>
        <h2 className="reveal reveal-delay-1 font-display text-cream text-[clamp(34px,6vw,82px)] leading-[1.1] tracking-[-0.02em] max-w-[900px]">
          Good coffee. Good people.
          <span className="block italic text-[#E8D6C0]">Good days.</span>
        </h2>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="bg-espresso text-cream/80 px-6 md:px-10 py-12 md:py-16">
      <div className="mx-auto max-w-[1400px]">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-10">
          <div>
            <p className="font-display text-cream text-[34px] leading-none tracking-[0.01em]">Hiraya</p>
            <p className="mt-2 font-body text-[10px] tracking-[0.32em] uppercase text-cream/55">Café · Manila</p>
            <p className="mt-6 font-body text-[14px] leading-[1.8] text-cream/60 max-w-[300px]">
              Brewed with intention, served with warmth.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-8 sm:gap-14">
            <div>
              <p className="font-body text-[10px] tracking-[0.25em] uppercase text-cream/45 mb-4">Explore</p>
              <ul className="space-y-3">
                {[
                  { label: "Our Story", href: "#story" },
                  { label: "Menu", href: "#menu" },
                  { label: "Gallery", href: "#gallery" },
                  { label: "Visit", href: "#visit" },
                ].map((l) => (
                  <li key={l.href}>
                    <a href={l.href} className="font-body text-[14px] text-cream/70 hover:text-cream transition-colors duration-300">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-body text-[10px] tracking-[0.25em] uppercase text-cream/45 mb-4">Contact</p>
              <ul className="space-y-3 font-body text-[14px] text-cream/70">
                <li><a href="mailto:hello@hirayacafe.ph" className="hover:text-cream transition-colors duration-300">hello@hirayacafe.ph</a></li>
                <li>+63 917 123 4567</li>
                <li className="text-cream/55">San Juan, Metro Manila</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-cream/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <p className="font-body text-[12px] text-cream/40 tracking-[0.02em]">
            &copy; {new Date().getFullYear()} Hiraya Café. All rights reserved.
          </p>
          <p className="font-body text-[12px] text-cream/35 tracking-[0.02em]">
            Crafted with care.
          </p>
        </div>
      </div>
    </footer>
  );
}
