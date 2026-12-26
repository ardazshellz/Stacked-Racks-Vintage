"use client";

import { useEffect, useRef } from "react";
import type { Product } from "@/lib/products";
import { hasMeasurements, NO_MEASUREMENTS, productMeasurements, sizeNote, WOMENS_UK_SIZES } from "@/lib/sizing";

const CHART = [
  { size: "XS", chest: ["33–34", "84–86"], waist: ["27–28", "69–71"] },
  { size: "S", chest: ["35–36", "89–91"], waist: ["29–30", "74–76"] },
  { size: "M", chest: ["37–38", "94–97"], waist: ["31–32", "79–81"] },
  { size: "L", chest: ["39–40", "99–102"], waist: ["33–34", "84–86"] },
  { size: "XL", chest: ["41–42", "104–107"], waist: ["35–36", "89–91"] },
  { size: "XXL", chest: ["43–44", "109–112"], waist: ["37–38", "94–97"] },
];
const BOTTOMS = ["Joggers & Tracksuit Bottoms", "Trousers", "Shorts"];

/** A top laid flat, with the two lines we measure. */
function MeasureDrawing() {
  return (
    <svg viewBox="0 0 320 236" className="mx-auto block w-full max-w-[340px]" role="img" aria-label="A top laid flat. Line A runs straight across from armpit to armpit. Line B runs from the top of the shoulder down to the hem.">
      <path d="M124 24 84 38 26 142l34 20 32-52v104h136V110l32 52 34-20-58-104-40-14c-8 16-64 16-72 0Z" fill="#242424" stroke="#EDE8DF" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M124 24c8 24 64 24 72 0M92 110l4-30M228 110l-4-30M92 202h136" fill="none" stroke="#EDE8DF" strokeOpacity=".45" strokeWidth="1.5" />
      <g stroke="#F5C300" strokeWidth="3" strokeLinecap="round" fill="none"><path d="M96 112h128M103 105l-7 7 7 7M217 105l7 7-7 7" /></g>
      <g stroke="#FF6A24" strokeWidth="3" strokeLinecap="round" fill="none"><path d="M202 30v180M195 37l7-7 7 7M195 203l7 7 7-7" /></g>
      <g fontSize="17" fontWeight="800" textAnchor="middle"><circle cx="146" cy="112" r="14" fill="#F5C300" /><text x="146" y="118" fill="#0a0a0a">A</text><circle cx="202" cy="168" r="14" fill="#FF6A24" /><text x="202" y="174" fill="#0a0a0a">B</text></g>
    </svg>
  );
}

export default function SizeGuide({ product, onClose }: { product?: Product; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { dialog.current?.showModal(); title.current?.focus(); }, []);

  const measured = product ? productMeasurements(product) : [];
  const womens = !product || product.gender === "Womens" || product.secondaryGender === "Womens";
  const note = product ? sizeNote(product) : "";
  const bottoms = !!product && BOTTOMS.includes(product.category);

  return (
    <dialog ref={dialog} aria-labelledby="size-guide-title" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      className="filter-sheet m-0 mt-auto w-full max-w-none bg-[#141414] p-0 text-left text-white backdrop:bg-black/75 sm:m-auto sm:max-w-lg">
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-center justify-between px-5 pb-3 pt-5 sm:px-7">
          <h2 ref={title} tabIndex={-1} id="size-guide-title" className="font-display text-3xl font-extrabold uppercase leading-none outline-none">Size guide</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close size guide" className="grid h-11 w-11 place-items-center bg-white/10 transition-colors hover:bg-white/20">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5" aria-hidden="true"><path strokeLinecap="round" d="M6 18 18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="space-y-6 overflow-y-auto overscroll-contain px-5 pb-7 text-[15px] leading-relaxed text-[#ddd6cb] sm:px-7">
          {note && <p className="text-base font-semibold text-white">{note}</p>}
          {bottoms ? (
            <p>For trousers, joggers and shorts, lay a pair you own flat. Measure straight across the waistband and double it to get the waist. Measure the inside seam from crotch to hem to get the leg.</p>
          ) : (
            <div>
              <h3 className="mb-3 text-lg font-bold text-white">How we measure</h3>
              <MeasureDrawing />
              <dl className="mt-4 space-y-2">
                <div><dt className="inline font-bold text-[#F5C300]">A. Pit to pit: </dt><dd className="inline">straight across, armpit to armpit.</dd></div>
                <div><dt className="inline font-bold text-[#FF6A24]">B. Length: </dt><dd className="inline">top of the shoulder down to the hem.</dd></div>
              </dl>
              <p className="mt-4"><strong className="text-white">Check your fit:</strong> lay a top you like flat, measure A and B, then compare them with the item. Close numbers mean a similar fit.</p>
            </div>
          )}
          {product && (measured.length > 0 ? (
            <div className="border border-white/20 p-4">
              <h3 className="font-bold text-white">This item, laid flat</h3>
              <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2">{measured.map(([label, value]) => <div key={label}><dt className="text-sm text-[#b5b0a8]">{label}</dt><dd className="text-lg font-bold text-white">{value}</dd></div>)}</dl>
            </div>
          ) : <p className="border border-white/20 p-4">{hasMeasurements(product) ? "The measurements for this item are in its description." : NO_MEASUREMENTS}</p>)}
          {/* An adult letter chart says nothing about W/L jeans or children's sizes. */}
          {!note && product?.gender !== "Kids" && <div>
            <h3 className="text-lg font-bold text-white">Body sizes</h3>
            <p className="mb-3">Measured around your body, so do not compare these with pit to pit.</p>
            <table className="w-full text-left text-[15px] tabular-nums">
              <thead><tr className="border-b border-white/25 text-sm text-white"><th className="py-2 pr-2">Size</th>{womens && <th className="py-2 pr-2">Women&apos;s UK</th>}<th className="py-2 pr-2">Chest</th><th className="py-2">Waist</th></tr></thead>
              <tbody>{CHART.map(({ size, chest, waist }) => (
                <tr key={size} className="border-b border-white/10 align-top">
                  <th className="py-2.5 pr-2 text-white">{size}</th>
                  {womens && <td className="py-2.5 pr-2">{WOMENS_UK_SIZES[size] ?? "–"}</td>}
                  {[chest, waist].map(([inches, cm]) => <td key={inches} className="py-2.5 pr-2"><span className="block text-white">{inches} in</span><span className="block text-sm text-[#b5b0a8]">{cm} cm</span></td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>}
          <p>Vintage labels vary. The size we show is how the item fits, which can differ from its label. <a href="/contact" className="text-white underline underline-offset-4">Ask us about fit</a>.</p>
        </div>
      </div>
    </dialog>
  );
}
