export function Visit() {
  return (
    <section id="visit" className="bg-[#F2EBE0] text-espresso">
      <div className="mx-auto max-w-[1600px]">
        <div className="grid grid-cols-1 lg:grid-cols-2">
          <div className="relative min-h-[52vh] lg:min-h-[680px] overflow-hidden reveal">
            <img
              src="https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1200&q=80"
              alt="Cafe ambience with hanging lights and a welcoming interior"
              className="absolute inset-0 img-cover"
              loading="lazy"
              decoding="async"
            />
            <div className="absolute inset-0 bg-espresso/15" />
          </div>

          <div className="px-6 md:px-12 lg:px-16 xl:px-20 py-16 md:py-24 flex flex-col justify-center">
            <div className="reveal">
              <div className="flex items-center gap-6 mb-10">
                <span className="font-body text-[11px] tracking-[0.3em] uppercase text-bark/60">04 / Visit Us</span>
                <span className="h-px flex-1 bg-line/80 line-grow" />
              </div>
              <h2 className="font-display text-[clamp(36px,4.5vw,64px)] leading-[1.05] tracking-[-0.02em] mb-6">
                Pull up <span className="italic text-bark/80">a chair.</span>
              </h2>
              <p className="font-body text-bark/75 text-[16px] leading-[1.9] max-w-[420px] mb-12">
                We saved you a seat. Drop by for your morning brew, a slow
                afternoon, or a sweet little pause in between.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-10 reveal reveal-delay-1">
              <div>
                <p className="font-body text-[11px] tracking-[0.25em] uppercase text-clay mb-4">Address</p>
                <p className="font-body text-[16px] leading-[1.9] text-espresso/85">
                  45 Mabini Street,<br />
                  San Juan, Metro Manila<br />
                  Philippines
                </p>
              </div>
              <div>
                <p className="font-body text-[11px] tracking-[0.25em] uppercase text-clay mb-4">Hours</p>
                <p className="font-body text-[16px] leading-[1.9] text-espresso/85">
                  Monday &ndash; Friday
                  <span className="block text-bark/70">7:00 AM &ndash; 9:00 PM</span>
                </p>
                <p className="font-body text-[16px] leading-[1.9] text-espresso/85 mt-3">
                  Saturday &ndash; Sunday
                  <span className="block text-bark/70">8:00 AM &ndash; 10:00 PM</span>
                </p>
              </div>
              <div>
                <p className="font-body text-[11px] tracking-[0.25em] uppercase text-clay mb-4">Say hello</p>
                <p className="font-body text-[16px] leading-[1.9] text-espresso/85">
                  <a href="mailto:hello@hirayacafe.ph" className="hover:text-clay transition-colors duration-300 underline decoration-line underline-offset-4">
                    hello@hirayacafe.ph
                  </a>
                  <span className="block mt-1 text-bark/70">+63 917 123 4567</span>
                </p>
              </div>
              <div>
                <p className="font-body text-[11px] tracking-[0.25em] uppercase text-clay mb-4">Follow along</p>
                <p className="font-body text-[16px] leading-[1.9] text-espresso/85">
                  <a href="https://www.instagram.com/" target="_blank" rel="noreferrer noopener" className="hover:text-clay transition-colors duration-300 underline decoration-line underline-offset-4">
                    Instagram
                  </a>
                  <span className="block mt-1">
                    <a href="https://www.facebook.com/" target="_blank" rel="noreferrer noopener" className="hover:text-clay transition-colors duration-300 underline decoration-line underline-offset-4">
                      Facebook
                    </a>
                  </span>
                </p>
              </div>
            </div>

            <div className="reveal reveal-delay-2 mt-14 pt-8 border-t border-line/80">
              <p className="font-display italic text-[22px] text-bark/80">See you soon. <span className="not-italic text-clay">&#9749;</span></p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
