import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CollectionProductGrid from "@/components/CollectionProductGrid";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import { collectionPath, collectionProducts, collections, getCollection } from "@/lib/collections";
import { buildNavItems } from "@/lib/nav-items";
import { productPath } from "@/lib/product-url";
import { getPublicProducts } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "https://stackedracksvintage.co.uk";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const collection = getCollection((await params).slug);
  if (!collection) return {};
  return { title: collection.title, description: collection.description, alternates: { canonical: collectionPath(collection) }, openGraph: { title: collection.title, description: collection.description, url: collectionPath(collection) } };
}

export default async function CollectionPage({ params }: Props) {
  const collection = getCollection((await params).slug);
  if (!collection) notFound();
  const catalogue = await getPublicProducts().catch((error) => { console.error("Collection catalogue load failed:", error); return []; });
  const products = collectionProducts(collection, catalogue);
  const related = collections.filter((item) => item.slug !== collection.slug).slice(0, 4);
  const breadcrumb = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Shop", item: `${baseUrl}/shop` },
    { "@type": "ListItem", position: 2, name: collection.title, item: `${baseUrl}${collectionPath(collection)}` },
  ] };
  const itemList = { "@context": "https://schema.org", "@type": "ItemList", name: collection.title, numberOfItems: products.length, itemListElement: products.map((product, index) => ({ "@type": "ListItem", position: index + 1, name: product.name, url: `${baseUrl}${productPath(product)}` })) };
  return <main className="min-h-screen min-w-0 overflow-x-clip bg-[#0a0a0a] text-white">
    <Navbar items={buildNavItems(catalogue)} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([breadcrumb, itemList]).replace(/</g, "\\u003c") }} />
    <div className="mx-auto max-w-7xl px-4 pb-14 pt-32 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-7 text-sm text-[#b5b0a8]"><Link href="/shop" className="hover:text-white">Shop</Link><span className="mx-2">/</span><span aria-current="page">{collection.title}</span></nav>
      <header className="max-w-3xl border-l-4 border-[#E8500A] pl-4 sm:pl-6">
        <p className="font-plexmono text-xs uppercase tracking-widest text-[#F5C300]">Current collection · {products.length} item{products.length === 1 ? "" : "s"}</p>
        <h1 className="mt-2 font-display text-5xl font-black uppercase leading-[0.9] sm:text-7xl">{collection.title}</h1>
        <p className="mt-5 text-base leading-relaxed text-[#d2d2d2]">{collection.description}</p>
      </header>
      <section aria-label={`${collection.title} products`} className="mt-10">
        {products.length ? <CollectionProductGrid products={products} /> : <div className="border border-white/15 bg-[#111] p-6 sm:p-8"><p className="text-lg font-bold">Nothing in this collection is available right now.</p><p className="mt-2 text-[#b5b0a8]">Browse another collection below or see all current pieces in the shop.</p><Link href="/shop" className="mt-5 inline-flex min-h-11 items-center font-bold text-[#F5C300] underline underline-offset-4">Shop all items</Link></div>}
      </section>
      <section className="mt-12 max-w-3xl border-t border-white/15 pt-7"><h2 className="font-display text-3xl font-bold uppercase">Sizing and buying help</h2><p className="mt-2 leading-relaxed text-[#d2d2d2]">{collection.help}</p><p className="mt-2 text-[#d2d2d2]">No measurements on a listing? <Link href="/contact" className="text-[#F5C300] underline underline-offset-4">Ask us about a piece</Link>.</p></section>
      <nav aria-label="Related collections" className="mt-12 border-t border-white/15 pt-7"><h2 className="font-display text-3xl font-bold uppercase">Explore more</h2><div className="mt-4 flex flex-wrap gap-3">{related.map((item) => <Link key={item.slug} href={collectionPath(item)} className="inline-flex min-h-11 items-center border border-[#E8500A] px-4 py-2 text-sm font-bold text-white hover:bg-[#E8500A]">{item.title}</Link>)}</div></nav>
    </div>
    <Footer />
  </main>;
}
