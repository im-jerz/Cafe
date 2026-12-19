const photos = [
  {
    src: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=900&q=80",
    alt: "Latte with delicate rosetta art in a ceramic cup",
    className: "md:col-span-5 md:row-span-2 aspect-[4/5]",
  },
  {
    src: "https://images.unsplash.com/photo-1497636577773-f1231844b336?auto=format&fit=crop&w=900&q=80",
    alt: "Coffee cup on a wooden table beside a window with soft light",
    className: "md:col-span-4 aspect-[4/3]",
  },
  {
    src: "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=900&q=80",
    alt: "Iced coffee in a tall glass on a cafe counter",
    className: "md:col-span-3 aspect-[3/4]",
  },
  {
    src: "https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=900&q=80",
    alt: "Cozy cafe interior with warm lights and wooden chairs",
    className: "md:col-span-3 aspect-[4/3]",
  },
  {
    src: "https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=900&q=80",
    alt: "Freshly brewed coffee in a cup surrounded by coffee beans",
    className: "md:col-span-4 aspect-[4/3]",
  },
];

export function Gallery() {
  return (
    <section id="gallery" className="bg-cream text-espresso py-20 md:py-28">
      <div className="mx-auto max-w-[1600px] px-6 md:px-10">
        <div className="flex items-center gap-6 mb-6 reveal">
          <span className="font-body text-[11px] tracking-[0.3em] uppercase text-bark/60">03 / The Space</span>
          <span className="h-px flex-1 bg-line origin-left line-grow" />
        </div>

        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-14 md:mb-16">
          <h2 className="reveal font-display text-[clamp(36px,5.5vw,76px)] leading-[0.95] tracking-[-0.02em] max-w-[720px]">
            Come in,
            <span className="italic text-bark/80"> stay awhile.</span>
          </h2>
          <p className="reveal reveal-delay-1 font-body text-[15px] leading-[1.8] text-bark/75 max-w-[340px] md:text-right md:pb-2">
            Every corner of Hiraya is made for slow mornings and unhurried afternoons.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-[1800px] px-3 md:px-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4">
          {photos.map((photo, i) => (
            <figure
              key={photo.src}
              className={`gallery-item reveal ${i % 2 === 1 ? "reveal-delay-1" : ""} ${photo.className} relative bg-sand`}
            >
              <img
                src={photo.src}
                alt={photo.alt}
                className="img-cover absolute inset-0 w-full h-full"
                loading="lazy"
                decoding="async"
              />
            </figure>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-[1600px] px-6 md:px-10 mt-8 flex justify-between items-center reveal">
        <p className="font-body text-[11px] tracking-[0.2em] uppercase text-bark/45">@hirayacafe</p>
        <p className="font-body text-[12px] text-bark/55 italic font-display">A glimpse of everyday moments</p>
      </div>
    </section>
  );
}
