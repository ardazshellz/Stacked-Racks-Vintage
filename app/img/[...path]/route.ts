// Product photos at /img/<path>, fetched from Supabase public storage and cached by Vercel's CDN for a year.
// A plain vercel.json rewrite never cached: Supabase's Cloudflare adds a Set-Cookie (__cf_bm) to every photo,
// and Vercel won't cache a response that sets a cookie. This route passes only the image bytes and safe headers on.
// Upload paths are unique and never overwritten (upsert: false), so a year-long cache is safe.
const ORIGIN = "https://hrtkcjpiglepsejntpnj.supabase.co/storage/v1/object/public/product-images/";

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  if (!path.every((p) => /^[A-Za-z0-9._-]+$/.test(p) && p !== "." && p !== "..")) {
    return new Response("Not found", { status: 404 });
  }
  const upstream = await fetch(ORIGIN + path.join("/"), { cache: "no-store" });
  if (!upstream.ok) {
    return new Response("Not found", { status: upstream.status === 404 || upstream.status === 400 ? 404 : 502 });
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "CDN-Cache-Control": "max-age=31536000",
    },
  });
}
