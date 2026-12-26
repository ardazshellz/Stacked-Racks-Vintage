"use client";

import { useState } from "react";
import SizeGuide from "@/components/SizeGuide";
import type { Product } from "@/lib/products";

export default function SizeGuideLink({ product }: { product: Product }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" onClick={() => setOpen(true)} className="min-h-12 text-[#aaa] underline underline-offset-4 hover:text-white text-sm">Size guide and how to measure</button>
    {open && <SizeGuide product={product} onClose={() => setOpen(false)} />}
  </>;
}
