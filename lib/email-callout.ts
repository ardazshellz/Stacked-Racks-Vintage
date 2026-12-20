// Arrow labels drawn onto the best seller photo (app/email/callout). Email apps cannot position text over
// an image, so the labels and arrows are burned into the picture itself.

export type Callout = { label: string; x: number; y: number }; // x, y: percent of the photo (0–100)

export const CALLOUT_WIDTH = 1084; // twice the 542px the photo shows at in the email
const MAX = 4;

export function validCallout(value: unknown): value is Callout {
  if (!value || typeof value !== "object") return false;
  const { label, x, y } = value as Callout;
  return typeof label === "string" && label.trim().length > 0 && label.length <= 30
    && Number.isInteger(x) && x >= 0 && x <= 100 && Number.isInteger(y) && y >= 0 && y <= 100;
}

/** "x,y,label|x,y,label" — the label goes last so it may contain commas. */
export function calloutParam(callouts: Callout[]) {
  return callouts.slice(0, MAX).map(({ x, y, label }) => `${x},${y},${label.trim()}`).join("|");
}

export function parseCallouts(value: string | null): Callout[] {
  return (value ?? "").split("|").slice(0, MAX).flatMap((part) => {
    const [x, y, ...rest] = part.split(",");
    const callout = { x: Number(x), y: Number(y), label: rest.join(",").trim() };
    return validCallout(callout) ? [callout] : [];
  });
}

export type PlacedCallout = Callout & { px: number; py: number; left: number; top: number; width: number; side: "left" | "right" };

/**
 * Labels sit at the photo edge nearest their point and are pushed apart so they never overlap.
 * ponytail: label width is a guess (emPerLetter of the font size a letter); fine for short labels.
 */
export function layoutCallouts(callouts: Callout[], width: number, height: number, labelHeight: number, fontSize: number, emPerLetter = 0.5) {
  const margin = Math.round(width * 0.03);
  const gap = Math.round(labelHeight * 0.35);
  const placed: PlacedCallout[] = callouts.map((callout) => {
    const side = callout.x < 50 ? "left" : "right";
    const labelWidth = Math.round(callout.label.length * fontSize * emPerLetter + fontSize * 1.4);
    return {
      ...callout,
      side,
      width: labelWidth,
      px: Math.round((callout.x / 100) * width),
      py: Math.round((callout.y / 100) * height),
      left: side === "left" ? margin : width - margin - labelWidth,
      top: 0,
    };
  });
  for (const side of ["left", "right"] as const) {
    const column = placed.filter((callout) => callout.side === side).sort((a, b) => a.py - b.py);
    let next = margin;
    for (const callout of column) {
      // A point under its own label would hide the arrow: lift the label above the point (or drop it below).
      const covers = callout.px > callout.left - labelHeight && callout.px < callout.left + callout.width + labelHeight;
      const above = callout.py - labelHeight * 2.2;
      const wanted = !covers ? callout.py - labelHeight / 2 : above >= margin ? above : callout.py + labelHeight * 1.2;
      callout.top = Math.max(next, Math.min(wanted, height - margin - labelHeight));
      next = callout.top + labelHeight + gap;
    }
    // Pushed past the bottom: slide the column back up from the last label.
    let limit = height - margin;
    for (const callout of [...column].reverse()) {
      callout.top = Math.min(callout.top, limit - labelHeight);
      limit = callout.top - gap;
    }
  }
  return placed;
}

/** Where the arrow leaves its label: the point of the label box nearest the target. */
export function arrowStart(callout: PlacedCallout, labelHeight: number) {
  return {
    x: Math.max(callout.left, Math.min(callout.px, callout.left + callout.width)),
    y: Math.max(callout.top, Math.min(callout.py, callout.top + labelHeight)),
  };
}
