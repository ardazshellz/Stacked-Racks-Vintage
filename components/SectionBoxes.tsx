// stickers = brighter picture for the front-page square only, so it gets a darker tint than the photos.
// focus = background-position for the shop page banner. Men's lifts 2vw so the left man's hair touches the top edge.
export const SECTIONS = [
  { id: "new-in",  label: "New In",  sub: "Last 14 days", href: "/shop?new=true",     image: "/section-new-in.webp",  focus: "center 25%" },
  { id: "mens",    label: "Men's",   sub: "All menswear",       href: "/shop?gender=Mens",  image: "/section-mens.webp",    focus: "center -2vw" },
  { id: "womens",  label: "Women's", sub: "All womenswear",     href: "/shop?gender=Womens",image: "/section-womens.webp",  focus: "center 25%" },
  { id: "under-20", label: "Under £20", sub: "Bargain finds", href: "/shop?under=20", image: "/section-under-20-rail.webp", focus: "center 28%", stickers: "/section-under-20-stickers.webp" },
  // Shop page banner only; Marquee stays in the menu.
  { id: "marquee", label: "Marquee", sub: "Standout pieces", href: "/shop?rare=true",image: "/section-marquee.webp", focus: "center 25%" },
] as const;

export default function SectionBoxes() {
  return (
    <section className="bg-[#0a0a0a] border-b border-white/5 py-9 sm:py-11 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <h2 className="font-display text-white text-4xl sm:text-5xl font-extrabold uppercase leading-[0.9] mb-7">
          Shop by section
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {SECTIONS.filter((box) => box.id !== "marquee").map((box) => {
            const stickers = "stickers" in box ? box.stickers : null;
            return (
            <a
              key={box.id}
              href={box.href}
              className="group relative overflow-hidden flex flex-col border border-[#252525] hover:border-[#E8500A] transition-colors"
              style={{
                height: "160px",
                backgroundImage: `url(${stickers ?? box.image})`,
                backgroundSize: "cover",
                backgroundPosition: stickers ? "32% top" : "top center",
                backgroundColor: "#111",
              }}
            >
              {/* Gradient overlay */}
              <div className={`absolute inset-0 bg-gradient-to-t ${stickers ? "from-black from-25% via-black/80 via-50% to-black/45" : "from-black/90 via-black/50 to-black/10"}`} />

              {/* Content */}
              <div className="relative z-10 flex flex-col h-full p-4 sm:p-5">
                <div className="mt-auto">
                  <h3 className="font-display text-white text-3xl sm:text-4xl font-extrabold uppercase leading-[0.9] mb-1">
                    {box.label}
                  </h3>
                  <p className="whitespace-nowrap font-plexmono text-[#F5C300] text-[10px] sm:text-[11px] tracking-[0.08em] uppercase transition-colors duration-200">
                    {box.sub}
                  </p>
                </div>
              </div>
            </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
