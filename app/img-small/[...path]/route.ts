import { unstable_cache } from "next/cache";
import sharp from "sharp";
import { keptPhoto, photoTag } from "@/lib/kept-photo";
import { smallPhotoPath, smallPhotoResponse, smallPhotoWidth } from "@/lib/small-photo";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const widthParam = smallPhotoWidth(new URL(request.url).search);
  const path = smallPhotoPath((await params).path, widthParam);
  if (!path) return new Response("Not found", { status: 404 });
  const width = Number(widthParam) as 400 | 800;
  // The CDN drops photos that are rarely asked for. This copy outlives that, and new deployments. Upload paths are never
  // reused, so it cannot go out of date. Change the "v1" if the resize settings below change.
  const keep = (make: Parameters<Parameters<typeof keptPhoto>[1]>[0]) =>
    unstable_cache(make, ["img-small", "v1", path, String(width)], { revalidate: false, tags: [photoTag(path)] })();
  return keptPhoto(() => smallPhotoResponse(path, width, fetch, async (input, targetWidth) =>
    sharp(input, { failOn: "error", limitInputPixels: 40_000_000 })
      .rotate().resize({ width: targetWidth, withoutEnlargement: true })
      .webp({ quality: 75, effort: 3 }).timeout({ seconds: 5 }).toBuffer()), keep);
}
