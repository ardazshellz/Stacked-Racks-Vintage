import { PRODUCT_IMAGE_ORIGIN, PRODUCT_IMAGE_PATH, productImagePath } from "./image-cdn.ts";

export const SMALL_PHOTO_MAX_BYTES = 12 * 1024 * 1024;
export const SMALL_PHOTO_MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
export const SMALL_PHOTO_TIMEOUT_MS = 8_000;
const CACHE = "public, max-age=31536000, immutable";

export function smallPhotoPath(parts: string[] | undefined, width: string | null): string | null {
  if (width !== "400" && width !== "800") return null;
  if (!parts?.length) return null;
  const path = parts.join("/");
  return productImagePath(PRODUCT_IMAGE_ORIGIN + PRODUCT_IMAGE_PATH + path);
}

async function boundedBody(response: Response): Promise<Buffer> {
  const declared = response.headers.get("content-length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > SMALL_PHOTO_MAX_BYTES)) {
    await response.body?.cancel();
    throw new Error("Photo too large");
  }
  if (!response.body) throw new Error("Photo has no body");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > SMALL_PHOTO_MAX_BYTES) throw new Error("Photo too large");
      chunks.push(value);
    }
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  }
  if (!size) throw new Error("Empty photo");
  return Buffer.concat(chunks, size);
}

export async function smallPhotoResponse(
  path: string,
  width: 400 | 800,
  fetchImage: typeof fetch,
  resizeImage: (input: Buffer, width: 400 | 800) => Promise<Buffer>,
): Promise<Response> {
  if (!productImagePath(PRODUCT_IMAGE_ORIGIN + PRODUCT_IMAGE_PATH + path)) return new Response("Not found", { status: 404 });
  const fallback = "/img/" + path;
  try {
    const upstream = await fetchImage(PRODUCT_IMAGE_ORIGIN + PRODUCT_IMAGE_PATH + path, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(SMALL_PHOTO_TIMEOUT_MS),
    });
    if (!upstream.ok || !upstream.headers.get("content-type")?.toLowerCase().startsWith("image/")) throw new Error("Upstream photo unavailable");
    const input = await boundedBody(upstream);
    const output = await resizeImage(input, width);
    if (!output.length || output.length > SMALL_PHOTO_MAX_OUTPUT_BYTES) throw new Error("Invalid resized photo size");
    return new Response(new Uint8Array(output), { headers: {
      "Content-Type": "image/webp",
      "Cache-Control": CACHE,
      "CDN-Cache-Control": CACHE,
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    // The existing /img route serves the same validated product path at full quality.
    return new Response(null, { status: 302, headers: { Location: fallback, "Cache-Control": "no-store" } });
  }
}
