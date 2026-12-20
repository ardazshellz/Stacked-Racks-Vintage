import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { EMAIL_TEXT, type EmailTextKind } from "@/lib/email-html";

// Coloured email text drawn as a picture. Gmail's iPhone dark mode recolours text (yellow turns brown,
// dark text on yellow turns light) but leaves images alone, so brand-coloured words go out as PNGs.
const font = await readFile(join(process.cwd(), "assets/BigShoulders-Black.ttf"));

const SCALE = 2;

export function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const kind = params.get("k") as EmailTextKind;
  const text = (params.get("t") ?? "").slice(0, 120).toUpperCase();
  if (!Object.hasOwn(EMAIL_TEXT, kind) || !text.trim()) return new Response("Bad request", { status: 400 });
  const spec = EMAIL_TEXT[kind];
  // ponytail: width guess for a condensed face (~0.46 em per letter); shrink to keep one line
  const fit = (chars: number, room: number) => Math.min(spec.size, Math.floor(room / Math.max(1, chars * 0.46 + chars * spec.spacing / spec.size)));
  const px = (value: number) => value * SCALE;
  const chip = (label: string, size: number, fill: string, key?: number) => (
    <div key={key} style={{ display: "flex", background: fill, color: spec.color, padding: `${px(5)}px ${px(10)}px`, margin: `0 ${px(3)}px`, fontSize: px(size), letterSpacing: px(spec.spacing) }}>{label}</div>
  );
  let body;
  if (kind === "chips") {
    const labels = text.split("|").map((label) => label.trim()).filter(Boolean).slice(0, 4);
    const size = fit(labels.join("").length + labels.length * 3, spec.w - 20);
    body = labels.map((label, index) => chip(label, size, "#F5C300", index));
  } else if (kind === "price") {
    body = chip(text, spec.size, "#F5C300");
  } else if (kind === "btn-yellow" || kind === "btn-orange") {
    body = <div style={{ display: "flex", background: kind === "btn-yellow" ? "#F5C300" : "#E8500A", color: spec.color, padding: `${px(12)}px ${px(28)}px`, fontSize: px(spec.size), letterSpacing: px(spec.spacing) }}>{text}</div>;
  } else {
    body = <div style={{ display: "flex", color: spec.color, fontSize: px(fit(text.length, spec.w - 10)), letterSpacing: px(spec.spacing), lineHeight: 1 }}>{text}</div>;
  }
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: spec.bg, alignItems: "center", justifyContent: kind === "price" ? "flex-start" : "center", fontFamily: "Big Shoulders" }}>{body}</div>,
    {
      width: px(spec.w),
      height: px(spec.h),
      fonts: [{ name: "Big Shoulders", data: font, weight: 900, style: "normal" }],
      headers: { "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" },
    },
  );
}
