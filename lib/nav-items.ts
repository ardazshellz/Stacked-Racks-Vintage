import { productMatchesGender, type Product, type ProductGender } from "./products.ts";
import { facetOptions, facetValueLabel, filterProducts, filtersToParams, NO_FILTERS, shopTabs, sizeOptions, type ShopFilters } from "./shop-filters.ts";
import { WOMENS_UK_SIZES } from "./sizing.ts";

interface DropdownGroup {
  heading: string;
  items: { label: string; href: string }[];
}

export interface NavItem {
  label: string;
  href: string;
  groups: DropdownGroup[];
}

/** Only links that lead to something in stock. */
export function buildNavItems(products: Product[]): NavItem[] {
  const stock = products.filter((p) => p.stock > 0);
  const link = (picked: Partial<ShopFilters>) => `/shop?${filtersToParams({ ...NO_FILTERS, ...picked })}`;
  const brands = (from: Product[], picked: Partial<ShopFilters>) =>
    ({ heading: "Brand", items: facetOptions(from, "brand").slice(0, 12).map((b) => ({ label: b, href: link({ ...picked, brand: [b] }) })) });
  const department = (label: string, gender: ProductGender): NavItem => {
    const picked = { gender: [gender] };
    return {
      label,
      href: link(picked),
      groups: [
        { heading: "Type", items: shopTabs(stock, { ...NO_FILTERS, ...picked }).types.map((t) => ({ label: t.label, href: link({ ...picked, tab: t.value }) })) },
        { heading: "Fits", items: sizeOptions(stock, gender).map((s) => ({ label: gender === "Womens" && WOMENS_UK_SIZES[s] ? `${s} (UK ${WOMENS_UK_SIZES[s]})` : s, href: link({ ...picked, size: [s] }) })) },
        brands(stock.filter((p) => productMatchesGender(p, gender)), picked),
      ],
    };
  };
  const collection = (label: string, tab: string): NavItem => {
    const from = filterProducts(stock, { ...NO_FILTERS, tab });
    return {
      label,
      href: link({ tab }),
      groups: [
        { heading: "Browse", items: [{ label: `All ${label}`, href: link({ tab }) }, ...facetOptions(from, "gender").map((g) => ({ label: facetValueLabel("gender", g), href: link({ tab, gender: [g] }) }))] },
        brands(from, { tab }),
      ],
    };
  };
  return [collection("New In", "new"), department("Men's", "Mens"), department("Women's", "Womens"), department("Kids", "Kids"), collection("Marquee", "marquee")]
    .map((item) => ({ ...item, groups: item.groups.filter((g) => g.items.length > 0) }))
    .filter((item) => item.label !== "Kids" || item.groups.length > 0);
}
