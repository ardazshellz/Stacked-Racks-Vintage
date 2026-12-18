export type SortBy = "newest" | "price-low" | "price-high";

const OPTIONS: [SortBy, string][] = [
  ["newest", "Newest"],
  ["price-low", "Price: low to high"],
  ["price-high", "Price: high to low"],
];

/** Sort choice as brand buttons (orange when picked), not a browser dropdown. */
export default function SortButtons({ value, onChange }: { value: SortBy; onChange: (v: SortBy) => void }) {
  return (
    <div role="radiogroup" aria-label="Sort by" className="flex flex-wrap gap-2">
      {OPTIONS.map(([v, label]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`min-h-9 border px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition-colors ${value === v ? "border-[#E8500A] bg-[#E8500A] text-white" : "border-white/15 text-[#aaa] hover:border-white/40 hover:text-white"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
