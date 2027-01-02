// Uploaded product paths are unique, so the existing /img route can cache originals.
// Keep cdnImageUrl for feeds and the best-seller email photo, which need the full photo.
export const PRODUCT_IMAGE_ORIGIN = "https://hrtkcjpiglepsejntpnj.supabase.co";
export const PRODUCT_IMAGE_PATH = "/storage/v1/object/public/product-images/";

export function productImagePath(src: string): string | null {
  const prefix = PRODUCT_IMAGE_ORIGIN + PRODUCT_IMAGE_PATH;
  if (!src.startsWith(prefix)) return null;
  const path = src.slice(prefix.length);
  // Check raw text before URL parsing, since URL normalises dot segments.
  if (!path || path.length > 512 || path.split("/").length > 8 || !path.split("/").every((part) => part.length <= 128 && /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(part))) return null;
  let url: URL;
  try { url = new URL(src); } catch { return null; }
  return url.href === src && url.origin === PRODUCT_IMAGE_ORIGIN ? path : null;
}

export function cdnImageUrl(src: string, base = ""): string {
  const path = productImagePath(src);
  return path ? `${base}/img/${path}` : src;
}

/** 600 px JPEG for the 260 px email item cards. */
export function emailCardImageUrl(src: string, base: string): string {
  const path = productImagePath(src);
  return path ? `${base}/img-small/${path}?w=600&f=jpg` : src;
}

export function smallImageUrl(src: string, width: number): string {
  const path = productImagePath(src);
  return path ? `/img-small/${path}?w=${width <= 400 ? 400 : 800}` : src;
}

export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }): string {
  return smallImageUrl(src, width);
}
