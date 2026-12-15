// Where a visitor or buyer came from, in plain channel names the owner recognises.

export const HEARD_FROM_OPTIONS = ["Vinted", "Instagram", "TikTok", "Depop", "eBay", "Google", "Parcel card", "Friend or word of mouth", "Other"] as const;

export const DIRECT = "Direct / unknown";
const OWN_HOSTS = ["stackedracksvintage.co.uk", "checkout.stripe.com", "localhost"];

// Link tags (?from=instagram, ?utm_source=ig) the owner puts in bios and listings.
const PARAM_CHANNELS: Array<[RegExp, string]> = [
  [/^(ig|insta|instagram)/, "Instagram"],
  [/^(tt|tiktok)/, "TikTok"],
  [/^vinted/, "Vinted"],
  [/^depop/, "Depop"],
  [/^ebay/, "eBay"],
  [/^(fb|facebook)/, "Facebook"],
  [/^google/, "Google"],
  [/^(parcel|qr)/, "Parcel card"],
];

const HOST_CHANNELS: Array<[RegExp, string]> = [
  [/(^|\.)google\.|googlequicksearchbox/, "Google"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)vinted\./, "Vinted"],
  [/(^|\.)depop\.com$/, "Depop"],
  [/(^|\.)ebay\./, "eBay"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$|^l\.facebook/, "Facebook"],
  [/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org)$/, "Other search"],
];

export function channelFromParam(value: string | null | undefined): string {
  const tag = String(value ?? "").trim().toLowerCase();
  if (!tag) return "";
  return PARAM_CHANNELS.find(([pattern]) => pattern.test(tag))?.[1] ?? tag.slice(0, 40);
}

/** "" means the referrer is this shop (or Stripe) itself, so it says nothing about where the visit began. */
export function channelFromHost(host: string | null | undefined): string {
  const value = String(host ?? "").trim().toLowerCase().replace(/^www\./, "");
  if (!value) return DIRECT;
  if (OWN_HOSTS.some((own) => value === own || value.endsWith(`.${own}`)) || value.endsWith(".vercel.app")) return "";
  return HOST_CHANNELS.find(([pattern]) => pattern.test(value))?.[1] ?? value;
}

/** Channel for a landing: a link tag wins, then the referring site. */
export function landingChannel(pathOrUrl: string, referrerHost: string | null | undefined): string {
  let params: URLSearchParams | null = null;
  try { params = new URL(pathOrUrl, "https://stackedracksvintage.co.uk").searchParams; } catch {}
  return channelFromParam(params?.get("from") ?? params?.get("utm_source")) || channelFromHost(referrerHost);
}

/** Channel credited with a sale: what the buyer told us, else what the site saw, else unknown. */
export function saleChannel(order: { heard_from?: string | null; came_from?: string | null }): string {
  return order.heard_from || order.came_from || DIRECT;
}
