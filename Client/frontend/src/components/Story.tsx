export function Story() {
  return (
    <section id="story" className="bg-cream text-espresso">
      <div className="mx-auto max-w-[1600px] px-6 md:px-10 py-20 md:py-28">
        <div className="flex items-center gap-6 mb-14 md:mb-20 reveal">
          <span className="font-body text-[11px] tracking-[0.3em] uppercase text-bark/60">01 / Our Story</span>
          <span className="h-px flex-1 bg-line origin-left line-grow" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-end">
          <div className="lg:col-span-7 reveal">
            <div className="relative overflow-hidden aspect-[4/5] md:aspect-[5/6] lg:aspect-[4/5]">
              <img
                src="https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=1200&q=80"
                alt="Warm cafe interior with wooden tables, pendant lights, and morning light through the windows"
                className="img-cover transition-transform duration-[1.4s] ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.02]"
                loading="lazy"
                decoding="async"
              />
            </div>
            <p className="mt-4 font-body text-[11px] tracking-[0.2em] uppercase text-bark/50">
              Morning light, Hiraya Café
            </p>
          </div>

          <div className="lg:col-span-5 lg:pb-10">
            <p className="reveal font-body text-[12px] tracking-[0.28em] uppercase text-clay mb-6">
              A place to slow down
            </p>
            <h2 className="reveal reveal-delay-1 font-display text-[clamp(36px,5vw,68px)] leading-[1.05] tracking-[-0.02em] text-espresso mb-8">
              More than a cup.
              <span className="block italic text-bark/80">A feeling.</span>
            </h2>
            <div className="reveal reveal-delay-2 space-y-6 font-body text-[16px] md:text-[17px] leading-[1.9] text-bark/85 max-w-[480px]">
              <p>
                Hiraya was born from a simple wish: to create a corner of the
                city where time moves a little softer. Where the coffee is
                honest, the seats are unhurried, and every face is welcome.
              </p>
              <p>
                We source our beans from local growers who care for the land as
                much as the craft. Every cup is brewed by hand, every pastry
                baked fresh at dawn &mdash; small rituals, made with heart.
              </p>
            </div>

            <div className="reveal reveal-delay-3 mt-12 flex items-start gap-8">
              <div className="hidden sm:block w-px self-stretch bg-clay/40" />
              <figure>
                <blockquote className="font-display italic text-[22px] md:text-[26px] leading-[1.6] text-espresso/90 max-w-[380px]">
                  "A good cup of coffee is a quiet kind of hope."
                </blockquote>
                <figcaption className="mt-5 font-body text-[11px] tracking-[0.25em] uppercase text-bark/55">
                  &mdash; The Hiraya philosophy
                </figcaption>
              </figure>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
