import type { Product } from "./products.ts";
import { productPath } from "./product-url.ts";
import { calculatePostage, EUROPE_COUNTRIES, EUROPE_POSTAGE, WORLD_COUNTRIES, WORLD_POSTAGE } from "./shipping.ts";

// Google reads two-letter country codes here, not the country names the checkout shows.
const COUNTRY_CODES: Record<(typeof EUROPE_COUNTRIES | typeof WORLD_COUNTRIES)[number], string> = {
  Austria: "AT", Belgium: "BE", Bulgaria: "BG", Croatia: "HR", Cyprus: "CY", "Czech Republic": "CZ", Denmark: "DK",
  Estonia: "EE", Finland: "FI", France: "FR", Germany: "DE", Greece: "GR", Hungary: "HU", Iceland: "IS", Ireland: "IE",
  Italy: "IT", Latvia: "LV", Lithuania: "LT", Luxembourg: "LU", Malta: "MT", Netherlands: "NL", Norway: "NO",
  Poland: "PL", Portugal: "PT", Romania: "RO", Slovakia: "SK", Slovenia: "SI", Spain: "ES", Sweden: "SE", Switzerland: "CH",
  Australia: "AU", Brazil: "BR", Canada: "CA", China: "CN", "Hong Kong": "HK", India: "IN", Israel: "IL", Japan: "JP",
  Malaysia: "MY", Mexico: "MX", "New Zealand": "NZ", "Saudi Arabia": "SA", Singapore: "SG", "South Africa": "ZA",
  "South Korea": "KR", Taiwan: "TW", Thailand: "TH", Turkey: "TR", "United Arab Emirates": "AE", "United States": "US",
};

function shippingDetails(countries: readonly string[] | string, amount: number) {
  return {
    "@type": "OfferShippingDetails",
    shippingDestination: { "@type": "DefinedRegion", addressCountry: countries },
    shippingRate: { "@type": "MonetaryAmount", currency: "GBP", value: amount.toFixed(2) },
  };
}

export function productJsonLd(product: Product, baseUrl = "https://stackedracksvintage.co.uk") {
  const material = product.garmentDetails?.material?.trim();
  const colour = product.garmentDetails?.colour?.trim();
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: product.imageUrls ?? [],
    description: product.description,
    sku: String(product.id),
    brand: { "@type": "Brand", name: product.brand },
    itemCondition: "https://schema.org/UsedCondition",
    ...(product.size?.trim() ? { size: product.size.trim() } : {}),
    ...(colour ? { color: colour } : {}),
    ...(material && !/care label/i.test(material) ? { material } : {}),
    offers: {
      "@type": "Offer",
      url: `${baseUrl}${productPath(product)}`,
      priceCurrency: "GBP",
      price: product.price.toFixed(2),
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      shippingDetails: [
        shippingDetails("GB", calculatePostage(product.price)),
        shippingDetails(EUROPE_COUNTRIES.map((name) => COUNTRY_CODES[name]), EUROPE_POSTAGE),
        shippingDetails(WORLD_COUNTRIES.map((name) => COUNTRY_CODES[name]), WORLD_POSTAGE),
      ],
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "GB",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 14,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
      },
    },
  };
}
