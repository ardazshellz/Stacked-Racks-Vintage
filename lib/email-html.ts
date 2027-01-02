import { productGenderLabel, websiteProductTitle, type Product } from "./products.ts";
import { cdnImageUrl, emailCardImageUrl } from "./image-cdn.ts";
import { productPath } from "./product-url.ts";
import { calloutParam, type Callout } from "./email-callout.ts";
import { FREE_SHIPPING_THRESHOLD } from "./shipping.ts";

const site = "https://stackedracksvintage.co.uk";
const dark = "#0A0A0A";
const orange = "#E8500A";
const yellow = "#F5C300";
const headlineFont = "'Big Shoulders Display',Impact,'Arial Narrow Bold','Arial Black',sans-serif";

// Brand-coloured words are drawn as images by app/email/t: Gmail's iPhone dark mode recolours text, not images.
// width, height (email pixels), background, text colour, max font size, letter spacing
export const EMAIL_TEXT = {
  eyebrow: { w: 560, h: 34, bg: dark, color: orange, size: 22, spacing: 5 },
  sold: { w: 560, h: 64, bg: dark, color: yellow, size: 56, spacing: 0 },
  rack: { w: 560, h: 58, bg: dark, color: orange, size: 50, spacing: 0 },
  promo: { w: 500, h: 42, bg: dark, color: yellow, size: 34, spacing: 0 },
  chips: { w: 542, h: 40, bg: dark, color: dark, size: 20, spacing: 1 },
  price: { w: 240, h: 40, bg: "#111111", color: dark, size: 24, spacing: 1 },
  "btn-yellow": { w: 560, h: 56, bg: dark, color: dark, size: 22, spacing: 3 },
  "btn-orange": { w: 560, h: 56, bg: dark, color: "#FFFFFF", size: 22, spacing: 3 },
} as const;

export type EmailTextKind = keyof typeof EMAIL_TEXT;

function textImage(kind: EmailTextKind, text: string, alt = text) {
  const spec = EMAIL_TEXT[kind];
  const src = `${site}/email/t?k=${kind}&t=${encodeURIComponent(text.slice(0, 120))}`;
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="${spec.w}" style="display:block;width:100%;max-width:${spec.w}px;height:auto;border:0;margin:0 auto;color:#FFFFFF;font-family:Arial,sans-serif;font-weight:bold">`;
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function background(color: string) {
  return `background-color:${color};background-image:linear-gradient(${color},${color})`;
}

function blend(text: string, inline = false) {
  const tag = inline ? "span" : "div";
  return `<${tag} class="gmail-blend-screen"><${tag} class="gmail-blend-difference">${text}</${tag}></${tag}>`;
}

function orangeRule() {
  return `<tr><td bgcolor="${orange}" height="5" style="${background(orange)};height:5px;font-size:0;line-height:0">&nbsp;</td></tr>`;
}

export type DropEmailItem = {
  id: string | number;
  name: string;
  size: string;
  price: number;
  imageUrls?: string[];
  gender?: Product["gender"];
  secondaryGender?: Product["secondaryGender"];
  category?: string;
  brand?: string;
};

export function validDropItemId(value: unknown): value is string | number {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0;
  return typeof value === "string" && value.length <= 128 && /^[A-Za-z0-9_-]+$/.test(value);
}

function safeHttpsUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function emailHeader() {
  return `<tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:28px 20px 30px"><img src="${site}/email/logo-card.png" alt="Stacked Racks Vintage" width="440" style="display:block;width:100%;max-width:440px;height:auto;border:0"></td></tr>`;
}

function emailFooter(unsubscribeUrl: string, rule = true) {
  const unsubscribe = safeHttpsUrl(unsubscribeUrl);
  const unsubscribeHtml = unsubscribe
    ? ` <a href="${escapeHtml(unsubscribe)}" style="color:#AAAAAA;text-decoration:underline">Unsubscribe</a>.`
    : "";
  return `${rule ? orangeRule() : ""}<tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:${rule ? 24 : 16}px 18px 32px;color:#C8C8C8;font-family:Arial,sans-serif;font-size:14px;line-height:1.7">${blend(`Free UK delivery from £${FREE_SHIPPING_THRESHOLD}`)}<div style="padding-top:10px"><a href="${site}/shop" style="color:${orange};font-weight:bold;text-decoration:none">Shop the latest drop →</a></div><div style="padding-top:26px"><img src="${site}/email/stacked-racks-vintage.png" alt="STACKED RACKS VINTAGE" width="231" style="display:block;width:100%;max-width:231px;height:auto;border:0;margin:0 auto"></div><div style="color:#AAAAAA">${blend("London, UK")}</div><div><a href="mailto:stackedracksvintage@gmail.com" style="color:#FFFFFF;text-decoration:none">${blend("stackedracksvintage@gmail.com", true)}</a></div><div><a href="https://www.vinted.co.uk/member/59714764-stackedracks" style="color:${orange};text-decoration:none">Shop on Vinted →</a></div><div style="padding-top:28px;color:#AAAAAA;font-size:12px">${blend(`You are receiving this because you joined the Stacked Racks email list.${unsubscribeHtml}`)}</div></td></tr>`;
}

function emailShell(content: string, unsubscribeUrl: string, previewText = "", rules = true) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>u + .body .gmail-blend-screen { background:#000; mix-blend-mode:screen; } u + .body .gmail-blend-difference { background:#000; mix-blend-mode:difference; }</style></head><body class="body" bgcolor="${dark}" style="margin:0;padding:0;${background(dark)}"><div style="display:none;max-height:0;overflow:hidden">${escapeHtml(previewText)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${dark}" style="width:100%;${background(dark)}"><tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:0 10px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="${dark}" style="width:100%;max-width:600px;${background(dark)};border:5px solid ${orange};border-image:linear-gradient(${orange},${orange}) 1">${emailHeader()}${content}${emailFooter(unsubscribeUrl, rules)}</table></td></tr></table></body></html>`;
}

function emailHeading(title: "NEW DROP" | "LATEST DROP" | "YOUR 10% OFF CODE", ruleBelow = true) {
  const images = {
    "NEW DROP": { file: "new-drop.png", width: 294 },
    "LATEST DROP": { file: "latest-drop.png", width: 355 },
    "YOUR 10% OFF CODE": { file: "your-10-off-code.png", width: 535 },
  };
  const image = images[title];
  return `${orangeRule()}<tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:38px 16px"><img src="${site}/email/${image.file}" alt="${title}" width="${image.width}" style="display:block;width:100%;max-width:${image.width}px;height:auto;border:0"></td></tr>${ruleBelow ? orangeRule() : ""}`;
}

function ctaImage() {
  return `<img src="${site}/email/new-pieces-every-3-days.png" alt="New pieces every 3 days" width="253" style="display:block;width:100%;max-width:253px;height:auto;border:0;margin:0 auto">`;
}

function ctaButton() {
  return `<a href="${site}/shop" style="display:block;border:1px solid ${orange};${background(dark)};color:${orange};font-family:Arial,sans-serif;font-size:11px;font-weight:bold;letter-spacing:1.4px;text-align:center;text-decoration:none;padding:10px 4px">SHOP NOW</a>`;
}

const ctaCopy = "New one-off vintage lands every 3 days. Keep an eye out.";

function ctaContent() {
  return `${ctaImage()}<div style="padding-top:12px;color:#FFFFFF;font-family:Arial,sans-serif;font-size:15px;line-height:1.3;text-align:center">${blend(ctaCopy)}</div>`;
}

function fullWidthCta() {
  return `<tr><td bgcolor="${dark}" style="${background(dark)};padding:18px 14px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#111111" style="width:100%;${background("#111111")};border:1px solid ${orange}"><tr><td align="center" valign="middle" style="vertical-align:middle;text-align:center;padding:20px 16px 14px">${ctaContent()}</td></tr><tr><td align="center" style="padding:0 16px 18px">${ctaButton()}</td></tr></table></td></tr>`;
}

function gbp(value: number) {
  return Number.isFinite(value) ? new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(value) : "";
}

function itemCards(items: DropEmailItem[], rack = false) {
  const validItems = items.filter((item) => validDropItemId(item.id));
  const rows: string[] = [];
  const cardBackground = background("#111111");
  // The rack layout drops the orange card outlines; only the email frame stays.
  const line = rack ? "none" : `1px solid ${orange}`;
  const cardSides = `border-left:${line};border-right:${line}`;
  const gutter = `<td width="12" bgcolor="${dark}" style="width:12px;${background(dark)};font-size:0">&nbsp;</td>`;
  const cardCell = (content: string, style: string, extra = "", valign = "top") =>
    `<td ${extra}valign="${valign}" bgcolor="#111111" style="vertical-align:${valign};${cardBackground};${cardSides};${style}">${content}</td>`;
  for (let index = 0; index < validItems.length; index += 2) {
    const cards = validItems.slice(index, index + 2).map((item) => {
      const title = websiteProductTitle(item.name);
      const image = safeHttpsUrl(item.imageUrls?.[0] ? emailCardImageUrl(item.imageUrls[0], site) : undefined);
      const imageHtml = image
        ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" width="260" style="display:block;width:100%;height:auto;border:0">`
        : "";
      const itemUrl = `${site}${productPath(item)}`;
      const price = gbp(item.price);
      const gender = item.gender ? productGenderLabel(item as Product).toUpperCase() : "";
      const genderHtml = gender ? `<span style="display:inline-block;border:1px solid ${orange};color:${orange};font-family:Arial,sans-serif;font-size:9px;font-weight:bold;letter-spacing:1.2px;padding:4px 5px">${escapeHtml(gender)}</span>` : "";
      const categoryHtml = item.category ? `<span style="display:inline-block;color:#AAAAAA;font-family:Arial,sans-serif;font-size:9px;font-weight:bold;letter-spacing:1.1px;padding-left:6px">${blend(escapeHtml(item.category.toUpperCase()), true)}</span>` : "";
      const fit = item.brand ? `${item.brand} · Fits ${item.size}` : `Fits ${item.size}`;
      return [
        cardCell(imageHtml, `width:50%;border-top:${line}`, 'class="item-card" width="50%" '),
        cardCell(`${genderHtml}${categoryHtml}`, "padding:10px 9px 3px"),
        cardCell(blend(escapeHtml(title)), `padding:7px 9px 4px;color:#FFFFFF;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;line-height:1.3`),
        cardCell(blend(escapeHtml(fit)), "padding:0 9px;color:#C8C8C8;font-family:Arial,sans-serif;font-size:12px;line-height:1.5"),
        cardCell(rack ? textImage("price", price) : blend(escapeHtml(price)), `padding:8px 9px 10px;color:#FFFFFF;font-family:Arial,sans-serif;font-size:20px;font-weight:bold`),
        cardCell(`<a href="${itemUrl}" style="display:block;border:${rack ? "0" : `1px solid ${orange}`};${background(rack ? "#111111" : dark)};color:${orange};font-family:Arial,sans-serif;font-size:11px;font-weight:bold;letter-spacing:1.4px;text-align:${rack ? "left" : "center"};text-decoration:none;padding:${rack ? "4px 0" : "10px 4px"}">VIEW ITEM</a>`, `padding:0 9px 10px;border-bottom:${line}`),
      ];
    });
    const ctaCells = validItems.length % 2 && index === validItems.length - 1
      ? [
        cardCell(ctaContent(), `width:50%;text-align:center;padding:12px 8px;border-top:${line}`, 'class="cta-card" width="50%" align="center" ', "middle"),
        cardCell("", "padding:0 9px"),
        cardCell("", "padding:0 9px"),
        cardCell("", "padding:0 9px"),
        cardCell("", "padding:8px 9px 10px"),
        cardCell(ctaButton(), `padding:0 9px 10px;border-bottom:${line}`),
      ]
      : null;
    for (let part = 0; part < 6; part += 1) {
      rows.push(`<tr class="item-row">${cards[0][part]}${gutter}${cards[1]?.[part] ?? ctaCells?.[part]}</tr>`);
    }
  }
  return rows.length
    ? `<tr><td bgcolor="${dark}" style="${background(dark)};padding:18px 14px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${dark}" style="width:100%;table-layout:fixed;${background(dark)}">${rows.join("")}</table></td></tr>${validItems.length % 2 || rack ? "" : fullWidthCta()}`
    : rack ? "" : fullWidthCta();
}

export type BestSeller = {
  item: DropEmailItem;
  photo: number;
  soldLine: string;
  labels: string[];
  blurb: string;
  rackTitle: string;
  /** Arrow labels on the photo; when set they replace the label chips. */
  callouts?: Callout[];
};

function bestSellerSection(best: BestSeller) {
  const title = websiteProductTitle(best.item.name);
  const itemUrl = `${site}${productPath(best.item)}`;
  const photo = best.item.imageUrls?.[best.photo - 1] ?? best.item.imageUrls?.[0];
  const arrows = best.callouts?.length ? `${site}/email/callout?p=${encodeURIComponent(String(best.item.id))}&n=${best.photo}&c=${encodeURIComponent(calloutParam(best.callouts))}` : null;
  const image = arrows ?? safeHttpsUrl(photo ? cdnImageUrl(photo, site) : undefined);
  const imageHtml = image ? `<tr><td bgcolor="${dark}" style="${background(dark)};padding:20px 24px 0"><a href="${itemUrl}"><img src="${escapeHtml(image)}" alt="${escapeHtml(arrows ? `${title}: ${best.callouts!.map((c) => c.label).join(", ")}` : title)}" width="542" style="display:block;width:100%;height:auto;border:0"></a></td></tr>` : "";
  const labels = !arrows && best.labels.length ? `<tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:14px 18px 0">${textImage("chips", best.labels.join("|"), best.labels.join(", "))}</td></tr>` : "";
  const blurb = best.blurb ? `<div style="color:#DDDDDD;font-size:15px;line-height:1.6;padding-top:8px">${blend(escapeHtml(best.blurb))}</div>` : "";
  return `<tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:12px 20px 0;font-family:Arial,sans-serif">${textImage("eyebrow", "Our best seller")}<div style="padding-top:6px">${textImage("sold", best.soldLine)}</div><div style="color:#FFFFFF;font-size:16px;padding-top:8px">${blend("Will yours be next?")}</div></td></tr>${imageHtml}${labels}<tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:10px 24px 12px;font-family:Arial,sans-serif"><div style="color:#FFFFFF;font-family:${headlineFont};font-size:28px;font-weight:900;line-height:1.1;text-transform:uppercase">${blend(escapeHtml(title))}</div>${blurb}<div style="padding-top:16px"><a href="${itemUrl}">${textImage("btn-yellow", "Shop the best seller")}</a></div></td></tr>`;
}

export function dropEmailHtml(input: {
  items: DropEmailItem[];
  intro: string;
  dateLine: string;
  promotion?: { enabled: boolean; percentOff: number; code: string };
  unsubscribeUrl: string;
  bestSeller?: BestSeller;
}): string {
  const count = input.items.length;
  const promo = input.promotion?.enabled && Number.isInteger(input.promotion.percentOff)
    && input.promotion.percentOff >= 1 && input.promotion.percentOff <= 90
    ? `<tr><td bgcolor="${dark}" style="${background(dark)};border:2px solid ${orange};padding:19px 24px;text-align:center;color:${orange};font-family:Arial,sans-serif"><div style="color:${orange};font-family:${headlineFont};font-size:32px;font-weight:900;line-height:1.1;text-transform:uppercase">${input.promotion.percentOff}% OFF THE DROP</div><div style="color:#FFFFFF;font-size:15px;line-height:1.5;padding-top:6px">${blend(`Use code <strong style="color:#FFFFFF">${escapeHtml(input.promotion.code)}</strong> at checkout`)}</div></td></tr>`
    : "";
  const intro = input.intro.trim()
    ? `<tr><td bgcolor="${dark}" style="${background(dark)};padding:24px 24px 6px;color:#DDDDDD;font-family:Arial,sans-serif;font-size:16px;line-height:1.6">${blend(escapeHtml(input.intro).replaceAll("\n", "<br>"))}</td></tr>`
    : "";
  if (input.bestSeller) {
    const best = input.bestSeller;
    const rackPromo = promo
      ? `<tr><td bgcolor="${dark}" style="${background(dark)};padding:10px 14px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${dark}" style="${background(dark)};border:2px dashed ${yellow};padding:18px;font-family:Arial,sans-serif">${textImage("promo", `${input.promotion!.percentOff}% off with code`)}<div style="color:#FFFFFF;font-size:24px;font-weight:bold;letter-spacing:4px;padding-top:6px">${blend(escapeHtml(input.promotion!.code))}</div></td></tr></table></td></tr>`
      : "";
    const rack = `<tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:16px 20px 0;font-family:Arial,sans-serif">${textImage("rack", best.rackTitle)}<div style="color:#AAAAAA;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;padding-top:8px">${blend(escapeHtml(input.dateLine))}</div></td></tr>`;
    const shop = `<tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:18px 14px 6px"><a href="${site}/shop">${textImage("btn-orange", "Shop the rack")}</a></td></tr>`;
    return emailShell(`${bestSellerSection(best)}${rack}${intro.replace("padding:24px 24px 6px", "padding:12px 24px 6px")}${itemCards(input.items, true)}${rackPromo}${shop}`, input.unsubscribeUrl, best.soldLine, false);
  }
  const content = `${emailHeading("NEW DROP", false)}<tr><td align="center" bgcolor="${dark}" style="${background(dark)};padding:0 20px 28px;font-family:Arial,sans-serif"><div style="color:#FFFFFF;font-size:22px;font-weight:bold;line-height:1.3;text-transform:uppercase">${blend(escapeHtml(input.dateLine))}</div><div style="color:#FFFFFF;font-size:17px;padding-top:9px">${blend(`${count} ${count === 1 ? "piece" : "pieces"}`)}</div></td></tr>${promo}${intro}${itemCards(input.items)}`;
  return emailShell(content, input.unsubscribeUrl);
}

function campaignContent(body: string) {
  const productUrls: string[] = [];
  return escapeHtml(body)
    .replace(/https:\/\/stackedracksvintage\.co\.uk\/products\/[A-Za-z0-9/_-]+/g, (url) => {
      const index = productUrls.push(url) - 1;
      return `<sr-product-${index}>`;
    })
    .replaceAll("https://stackedracksvintage.co.uk/shop", "<sr-shop-link>")
    .replaceAll("https://www.vinted.co.uk/member/59714764-stackedracks", "<sr-vinted-link>")
    .replaceAll("https://stackedracksvintage.co.uk", `<a href="https://stackedracksvintage.co.uk" style="color:${orange}">stackedracksvintage.co.uk</a>`)
    .replaceAll("<sr-shop-link>", `<a href="https://stackedracksvintage.co.uk/shop" style="color:${orange}">Shop the latest drop →</a>`)
    .replaceAll("<sr-vinted-link>", `<a href="https://www.vinted.co.uk/member/59714764-stackedracks" style="color:${orange}">Stacked Racks on Vinted</a>`)
    .replace(/<sr-product-(\d+)>/g, (_, index: string) => `<a href="${productUrls[Number(index)]}" style="color:${orange}">View item →</a>`)
    .split(/(<a [^>]*>[^<]*<\/a>)/g)
    .map((part) => part.startsWith("<a ") ? part : blend(part.replaceAll("\n", "<br>"), true))
    .join("");
}

export function campaignHtml(body: string, previewText: string, unsubscribeUrl: string, items: DropEmailItem[] = []) {
  const content = `${orangeRule()}<tr><td bgcolor="${dark}" style="${background(dark)};padding:28px 24px;color:#DDDDDD;font-family:Arial,sans-serif;font-size:16px;line-height:1.7">${campaignContent(body)}</td></tr>${itemCards(items)}`;
  return emailShell(content, unsubscribeUrl, previewText);
}

export function welcomeEmailHtml(code: string, unsubscribeUrl: string, items: DropEmailItem[] = []) {
  const content = `${emailHeading("YOUR 10% OFF CODE")}<tr><td bgcolor="${dark}" style="${background(dark)};padding:24px;color:#DDDDDD;font-family:Arial,sans-serif;font-size:16px;line-height:1.6">${blend("Thanks for signing up. Enter this code in the discount-code box on our checkout page.")}<div bgcolor="${dark}" style="${background(dark)};border:1px solid ${orange};border-image:linear-gradient(${orange},${orange}) 1;padding:20px;text-align:center;margin:24px 0"><strong style="color:${orange};font-size:28px;letter-spacing:5px">${escapeHtml(code)}</strong></div></td></tr>${items.length ? emailHeading("LATEST DROP") : ""}${itemCards(items)}`;
  return emailShell(content, unsubscribeUrl);
}
