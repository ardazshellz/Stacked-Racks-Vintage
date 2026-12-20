import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { validDropItemId } from "@/lib/email-html";
import { CALLOUT_WIDTH, layoutCallouts, parseCallouts } from "@/lib/email-callout";
import { cdnImageUrl } from "@/lib/image-cdn";
import { getSupabaseAdmin } from "@/lib/server/supabase";

// The best seller photo with yellow labels and arrows burned in (email apps can't overlay text on images).
const font = await readFile(join(process.cwd(), "assets/BigShoulders-Black.ttf"));
const yellow = "#F5C300";
const dark = "#0A0A0A";

function arrowSvg(width: number, height: number, lines: { x1: number; y1: number; x2: number; y2: number }[]) {
  const shapes = lines.map(({ x1, y1, x2, y2 }) => {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const head = 26;
    const tip = { x: x2 - Math.cos(angle) * 12, y: y2 - Math.sin(angle) * 12 };
    const wing = (turn: number) => `${tip.x - Math.cos(angle + turn) * head},${tip.y - Math.sin(angle + turn) * head}`;
    const triangle = `${tip.x},${tip.y} ${wing(0.45)} ${wing(-0.45)}`;
    return `<line x1="${x1}" y1="${y1}" x2="${tip.x}" y2="${tip.y}" stroke="${dark}" stroke-width="12" stroke-linecap="round"/>`
      + `<polygon points="${triangle}" fill="${dark}" stroke="${dark}" stroke-width="8" stroke-linejoin="round"/>`
      + `<line x1="${x1}" y1="${y1}" x2="${tip.x}" y2="${tip.y}" stroke="${yellow}" stroke-width="6" stroke-linecap="round"/>`
      + `<polygon points="${triangle}" fill="${yellow}"/>`;
  }).join("");
  return `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes}</svg>`).toString("base64")}`;
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const id = params.get("p") ?? "";
  const photo = Math.max(1, Math.min(20, Math.round(Number(params.get("n")) || 1)));
  const callouts = parseCallouts(params.get("c"));
  if (!validDropItemId(id) || !callouts.length) return new Response("Bad request", { status: 400 });
  // Any product, not just in-stock ones: sent emails keep showing the photo after the item sells.
  // ponytail: sold items keep only their front photo (storage cleanup), so old emails fall back to photo 1.
  const { data } = await getSupabaseAdmin().from("products").select("image_urls").eq("id", id).maybeSingle();
  const urls: string[] = data?.image_urls ?? [];
  const source = urls[photo - 1] ?? urls[0];
  if (!source) return new Response("Not found", { status: 404 });
  const original = await fetch(cdnImageUrl(source, "https://stackedracksvintage.co.uk"));
  if (!original.ok) return new Response("Photo unavailable", { status: 502 });

  const base = await sharp(Buffer.from(await original.arrayBuffer())).rotate().resize({ width: CALLOUT_WIDTH }).toBuffer({ resolveWithObject: true });
  const width = base.info.width;
  const height = base.info.height;
  const fontSize = 40;
  const labelHeight = 64;
  const placed = layoutCallouts(callouts, width, height, labelHeight, fontSize);
  const lines = placed.map((callout) => ({
    x1: callout.side === "left" ? callout.left + callout.width : callout.left,
    y1: callout.top + labelHeight / 2,
    x2: callout.px,
    y2: callout.py,
  }));

  const overlay = new ImageResponse(
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%" }}>
      <img alt="" src={arrowSvg(width, height, lines)} width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }} />
      {placed.map((callout, index) => (
        <div key={index} style={{ position: "absolute", left: callout.left, top: callout.top, width: callout.width, height: labelHeight, display: "flex", alignItems: "center", justifyContent: "center", background: yellow, color: dark, fontSize, letterSpacing: 2, border: `4px solid ${dark}`, fontFamily: "Big Shoulders" }}>
          {callout.label.toUpperCase()}
        </div>
      ))}
    </div>,
    { width, height, fonts: [{ name: "Big Shoulders", data: font, weight: 900, style: "normal" }] },
  );
  const jpeg = await sharp(base.data)
    .composite([{ input: Buffer.from(await overlay.arrayBuffer()) }])
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
  return new Response(new Uint8Array(jpeg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" },
  });
}
