// Product photos are served through Vercel's CDN at /img/... (see the rewrite in vercel.json) instead of straight from Supabase.
// Supabase answers "private, no-cache", so every page view re-downloaded full-size photos and blew the free plan's 5 GB egress.
// Upload paths are unique and never overwritten (upsert: false), so the CDN can keep each photo for a year.
const PUBLIC_PATH = "/storage/v1/object/public/product-images/";

export function cdnImageUrl(src: string, base = ""): string {
  const at = src.indexOf(PUBLIC_PATH);
  if (at < 0 || !/^https:\/\/[a-z0-9-]+\.supabase\.co\//.test(src)) return src;
  return `${base}/img/${src.slice(at + PUBLIC_PATH.length)}`;
}

// next/image custom loader. Width is ignored: photos are already resized at upload and Vercel's optimiser quota is used up.
export default function imageLoader({ src }: { src: string; width: number; quality?: number }): string {
  return cdnImageUrl(src);
}
