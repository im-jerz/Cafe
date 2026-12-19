export function Hero() {
  return (
    <section className="relative h-[100svh] min-h-[640px] w-full overflow-hidden grain bg-espresso">
      <div className="absolute inset-0">
        <img
          src="https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1800&q=80"
          alt="Three cups of coffee with latte art on a wooden table, seen from above"
          className="hero-img img-cover"
          fetchPriority="high"
          decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-espresso/55 via-espresso/35 to-espresso/70" />
        <div className="absolute inset-0 bg-gradient-to-r from-espresso/50 via-transparent to-transparent" />
      </div>

      <div className="relative z-10 mx-auto flex h-full max-w-[1400px] flex-col justify-end px-6 md:px-10 pb-16 md:pb-20">
        <p className="reveal font-body text-[12px] tracking-[0.35em] uppercase text-cream/75 mb-6">
          Specialty coffee &nbsp;·&nbsp; Fresh bakes &nbsp;·&nbsp; Manila
        </p>
        <h1 className="reveal reveal-delay-1 font-display text-cream leading-[0.95] tracking-[-0.02em] text-[clamp(48px,9vw,128px)] max-w-[980px]">
          Brewed with
          <span className="block italic text-[#E8D6C0]">intention.</span>
        </h1>
        <div className="reveal reveal-delay-2 mt-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-8 max-w-[980px]">
          <p className="font-body text-cream/80 text-[16px] md:text-[18px] leading-[1.8] max-w-[440px]">
            A quiet corner for slow mornings, honest coffee, and the kind of
            conversations that linger.
          </p>
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 self-start sm:self-auto">
            <a
              href="#order"
              onClick={(e) => {
                e.preventDefault();
                document.querySelector("#order")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="inline-flex items-center justify-center bg-[#E8D6C0] px-7 py-3.5 font-body text-[12px] tracking-[0.2em] uppercase text-espresso transition-all duration-300 hover:bg-cream hover:-translate-y-[1px]"
            >
              Order Online
            </a>
            <a
              href="#story"
              onClick={(e) => {
                e.preventDefault();
                document.querySelector("#story")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="group inline-flex items-center gap-4 text-cream/85 hover:text-cream transition-colors duration-300"
            >
              <span className="font-body text-[12px] tracking-[0.25em] uppercase">Discover our story</span>
              <span className="inline-block transition-transform duration-300 group-hover:translate-x-2" aria-hidden="true">
                <svg width="32" height="12" viewBox="0 0 32 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M1 6H31M31 6L26 1M31 6L26 11" stroke="currentColor" strokeWidth="0.8" />
                </svg>
              </span>
            </a>
          </div>
        </div>
      </div>

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 hidden md:flex flex-col items-center gap-3 text-cream/60">
        <span className="text-[10px] tracking-[0.3em] uppercase font-body">Scroll</span>
        <div className="w-px h-10 bg-cream/25 relative overflow-hidden">
          <div className="scroll-line absolute top-0 left-0 w-full h-full bg-cream/80" />
        </div>
      </div>
    </section>
  );
}
