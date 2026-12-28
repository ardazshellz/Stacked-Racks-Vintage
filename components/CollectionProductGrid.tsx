"use client";

import { useState } from "react";
import type { Product } from "@/lib/products";
import ProductCard from "./ProductCard";
import ProductModal from "./ProductModal";

export default function CollectionProductGrid({ products }: { products: Product[] }) {
  const [selected, setSelected] = useState<Product | null>(null);
  return <>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {products.map((product) => <ProductCard key={product.id} product={product} onClick={() => setSelected(product)} />)}
    </div>
    {selected && <ProductModal product={selected} onClose={() => setSelected(null)} />}
  </>;
}
