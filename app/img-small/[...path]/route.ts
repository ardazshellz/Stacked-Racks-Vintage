import sharp from "sharp";
import { smallPhotoPath, smallPhotoResponse, smallPhotoWidth } from "@/lib/small-photo";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const widthParam = smallPhotoWidth(new URL(request.url).search);
  const path = smallPhotoPath((await params).path, widthParam);
  if (!path) return new Response("Not found", { status: 404 });
  const width = Number(widthParam) as 400 | 600 | 800;
  return smallPhotoResponse(path, width, fetch, async (input, targetWidth) => {
    const image = sharp(input, { failOn: "error", limitInputPixels: 40_000_000 })
      .rotate().resize({ width: targetWidth, withoutEnlargement: true });
    return (targetWidth === 600 ? image.jpeg({ quality: 75 }) : image.webp({ quality: 75, effort: 3 }))
      .timeout({ seconds: 5 }).toBuffer();
  });
}
