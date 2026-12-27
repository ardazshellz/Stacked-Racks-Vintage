"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { type Product, productSizeLabel, websiteProductTitle } from "@/lib/products";
import { productPath } from "@/lib/product-url";
import Hero from "./Hero";

// Jackets shown on the poster, in order. Each needs a cut-out at public/rail/<id>.webp.
// Sold ones drop out by themselves; when none are left the previous hero comes back.
const POSTER_IDS = [
  "cfc47aec-2590-4f0e-955c-48d575aaefec",
  "a11f961f-7b33-48bc-9ec0-cbb7dd77e244",
  "0fc23304-d5d3-40bc-b70f-764bc4bf16cb",
  "6d6d7f11-57ec-428c-b435-16fa74815adc",
  "252ebc32-85d7-4ccb-aae6-0bb42751ad98",
];

const UNDER_30 = `/shop?${new URLSearchParams([["price", "Under £15"], ["price", "£15 to £29"]])}`;

export default function PosterHero({ products }: { products: Product[] }) {
  const [selectedId, setSelectedId] = useState(POSTER_IDS[0]);
  const jackets = POSTER_IDS.flatMap((id) => products.find((p) => String(p.id) === id && p.stock > 0) ?? []);
  if (!jackets.length) return <Hero />;
  const jacket = jackets.find((p) => String(p.id) === selectedId) ?? jackets[0];
  const title = websiteProductTitle(jacket.name);
  const affordable = products.filter((p) => p.stock > 0 && p.price < 30).length;

  return (
    <section
      aria-labelledby="poster-heading"
      className="relative overflow-hidden border-b-2 border-[#0a0a0a] bg-[#F5C300] pt-[92px] pb-8 md:pb-4 text-[#0a0a0a] [--f:29.5vw] md:[--f:min(17vw,300px,27svh)]"
    >
      <h1 id="poster-heading" className="whitespace-nowrap pt-6 md:pt-3 text-center font-display text-[length:var(--f)] font-black uppercase leading-[0.79]">
        <span className="block">Winter</span>{" "}
        <span className="mt-[0.07em] block md:mt-[0.035em] text-[0.858em]">Jackets</span>
      </h1>

      <Link
        href={productPath(jacket)}
        tabIndex={-1}
        aria-hidden="true"
        className="relative z-10 mx-auto mt-[calc(var(--f)*-0.42)] block h-[74vw] w-[92vw] md:h-[min(33vw,500px,46svh)] md:w-[min(44vw,660px)]"
      >
        {/* No drop-shadow: iPhones leave pieces of the old one behind when the jacket changes, which shows as yellow boxes. */}
        <Image
          key={jacket.id}
          src={`/rail/${jacket.id}.webp`}
          alt=""
          fill
          priority
          unoptimized
          decoding="sync"
          className="object-contain"
        />
      </Link>

      <div className="relative z-20 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mt-7 grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-6 md:mt-3 xl:-mt-20 md:grid-cols-[1fr_auto_auto] md:gap-x-6">
          <p className="text-base font-semibold leading-snug md:max-w-[17ch] md:text-lg" aria-live="polite">
            {title}
            <span className="block font-normal">{productSizeLabel(jacket)}</span>
          </p>
          <p className="font-display text-[clamp(54px,5vw,80px)] font-black leading-[0.9]">£{jacket.price}</p>
          <Link
            href={productPath(jacket)}
            className="col-span-2 flex min-h-[52px] items-center justify-center bg-[#0a0a0a] px-7 font-bold text-[#F5C300] transition-colors hover:bg-[#2a2a2a] md:col-span-1"
          >
            View this jacket
          </Link>
        </div>

        <div className="mt-7 flex flex-col items-center gap-5 md:mt-3 md:grid md:gap-2 md:grid-cols-[1fr_auto_1fr]">
          <div className="flex gap-2 md:col-start-2" role="group" aria-label="Choose a jacket">
            {jackets.length > 1 && jackets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(String(p.id))}
                aria-pressed={p.id === jacket.id}
                aria-label={`Show ${websiteProductTitle(p.name)}`}
                className={`relative h-14 w-[60px] border-b-4 md:h-16 md:w-[72px] ${p.id === jacket.id ? "border-[#0a0a0a]" : "border-transparent hover:border-[#0a0a0a]/40"}`}
              >
                <Image src={`/rail/${p.id}.webp`} alt="" fill unoptimized loading="eager" decoding="sync" className="object-contain p-1" />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-x-6 md:justify-self-end lg:pr-14 min-[1500px]:pr-0">
            {affordable > 0 && <Link href={UNDER_30} className="flex min-h-11 items-center font-semibold underline underline-offset-4">{affordable} pieces under £30</Link>}
            <Link href="/shop?category=Jackets" className="flex min-h-11 items-center font-semibold underline underline-offset-4">
              See all jackets
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
