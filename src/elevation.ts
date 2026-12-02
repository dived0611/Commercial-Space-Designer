/* Wall elevation: one wall seen straight on from one side, unrolled along
 * its centreline (a curved wall is shown at its arc length). Doors and
 * windows are drawn in their styles, and furniture and wall lamps within
 * REACH of the wall face on that side are projected onto it at their real
 * heights. Pure: returns plain data and an SVG string (meters). */
import { CATALOG, CUSTOM_CATALOG, MATERIALS, CUSTOM_MATERIALS, isPerson } from "./catalog";
import {
  detectRooms,
  doorStyle,
  footprint,
  furnitureSpan,
  lightKind,
  pointInside,
  slideOpen,
  wallLength,
  wallPointAt,
  wallProject,
  windowStyle,
  curtainPosts,
  type Design,
  type Opening,
  type Vec2,
  type Wall,
} from "./model";

/** How far from the wall face furniture still shows in the elevation (m). */
export const REACH = 1.0;

export type ElevationItem = {
  id: string;
  name: string;
  color: string;
  /** Along the wall as seen (0 = left edge of the drawing), and height. */
  x0: number;
  x1: number;
  bottom: number;
  top: number;
  /** Distance from the wall face, for drawing far items first. */
  gap: number;
  person: boolean;
};
export type Elevation = {
  wall: Wall;
  length: number;
  height: number;
  /** 1 = seen from the wall's left-normal side, -1 = the other side. */
  side: 1 | -1;
  color: string;
  openings: (Opening & { x0: number; x1: number })[];
  items: ElevationItem[];
  lamps: { id: string; x: number; y: number }[];
};

/** Signed side (+1 left normal, -1 right) and distance of a plan point. */
function sideOf(d: Design, w: Wall, p: Vec2) {
  const { t, dist } = wallProject(d, w, p),
    at = wallPointAt(d, w, t),
    s = (p.x - at.x) * -at.uy + (p.y - at.y) * at.ux;
  return { t, dist, side: s >= 0 ? 1 : -1 };
}

/** The side with a room in front of the wall's middle (left normal wins a tie). */
export function roomSide(d: Design, w: Wall): 1 | -1 {
  const mid = wallPointAt(d, w, wallLength(d, w) / 2),
    n = { x: -mid.uy, y: mid.ux },
    off = w.thickness / 2 + 0.3,
    rooms = detectRooms(d),
    inside = (p: Vec2) => rooms.some((r) => pointInside(p, r.points));
  return inside({ x: mid.x + n.x * off, y: mid.y + n.y * off }) ||
    !inside({ x: mid.x - n.x * off, y: mid.y - n.y * off })
    ? 1
    : -1;
}

export function wallElevation(d: Design, wallId: string, side?: 1 | -1): Elevation {
  const w = d.walls.find((w) => w.id === wallId);
  if (!w) throw Error("Wall not found.");
  const s = side ?? roomSide(d, w),
    L = wallLength(d, w),
    // Seen from the left-normal side the wall runs left to right; from the
    // other side it is mirrored.
    X = (t: number) => (s === 1 ? t : L - t),
    material = [...MATERIALS, ...CUSTOM_MATERIALS].find((m) => m.id === w.material);
  const openings = d.openings
    .filter((o) => o.wallId === w.id)
    .map((o) => {
      const a = X(o.offset),
        b = X(o.offset + o.width);
      return { ...o, x0: Math.min(a, b), x1: Math.max(a, b) };
    });
  const items: ElevationItem[] = [];
  for (const f of d.furniture) {
    const c = [...CATALOG, ...CUSTOM_CATALOG].find((c) => c.id === f.catalogId);
    if (sideOf(d, w, f).side !== s) continue;
    const corners = footprint(f).map((p) => sideOf(d, w, p)),
      gap = Math.min(...corners.map((q) => (q.side === s ? q.dist : 0))) - w.thickness / 2;
    if (gap > REACH) continue;
    const ts = corners.map((q) => X(Math.min(L, Math.max(0, q.t)))),
      x0 = Math.min(...ts),
      x1 = Math.max(...ts);
    if (x1 - x0 < 0.01) continue; // beyond the wall's ends
    const span = furnitureSpan(f);
    items.push({
      id: f.id,
      name: c?.name ?? "Object",
      color: f.color ?? c?.color ?? "#b89c75",
      x0,
      x1,
      bottom: span.bottom,
      top: span.top,
      gap: Math.max(0, gap),
      person: isPerson(f.catalogId),
    });
  }
  items.sort((a, b) => b.gap - a.gap); // far first, near on top
  const lamps = d.lights
    .filter((l) => lightKind(l) === "wall")
    .map((l) => ({ l, q: sideOf(d, w, l) }))
    .filter(({ q }) => q.side === s && q.dist - w.thickness / 2 < 0.3 && q.t > 0 && q.t < L)
    .map(({ l, q }) => ({ id: l.id, x: X(q.t), y: l.height }));
  return {
    wall: w,
    length: L,
    height: w.height,
    side: s,
    color: material?.color ?? "#e8e2d4",
    openings,
    items,
    lamps,
  };
}

const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const n = (v: number) => Number(v.toFixed(4));
const m2 = (v: number) => v.toFixed(2);

/** The elevation as a standalone SVG in meters (1:20 at native size). */
export function elevationSVG(e: Elevation, title = "") {
  const { length: L, height: H } = e,
    pad = 0.9,
    Y = (y: number) => n(H - y), // SVG y runs down
    line = `stroke="#3e4239" stroke-width=".015"`,
    thin = `stroke="#6c765f" stroke-width=".008"`,
    text = (x: number, y: number, s: string, extra = "") =>
      `<text x="${n(x)}" y="${n(y)}" font-size=".13" fill="#4c5548" text-anchor="middle" font-family="system-ui, sans-serif"${extra}>${esc(s)}</text>`;
  const parts: string[] = [];
  // Wall face, floor line and ground.
  parts.push(`<rect x="0" y="0" width="${n(L)}" height="${n(H)}" fill="${e.color}" ${line}/>`);
  parts.push(`<line x1="-0.4" y1="${n(H)}" x2="${n(L + 0.4)}" y2="${n(H)}" stroke="#3e4239" stroke-width=".03"/>`);
  parts.push(`<rect x="-0.4" y="${n(H)}" width="${n(L + 0.8)}" height=".12" fill="url(#hatch)"/>`);
  // Openings.
  for (const o of e.openings) {
    const x = o.x0,
      w = o.x1 - o.x0,
      top = Y(o.sill + o.height),
      h = o.height;
    if (o.type === "door") {
      const style = doorStyle(o);
      parts.push(`<rect x="${n(x)}" y="${top}" width="${n(w)}" height="${n(h)}" fill="#f6f4ee" ${line}/>`);
      if (style === "garage") {
        const shut = h * (1 - slideOpen(o));
        if (shut > 0.01) {
          parts.push(`<rect x="${n(x)}" y="${top}" width="${n(w)}" height="${n(shut)}" fill="#e9e8e2" ${thin}/>`);
          for (let i = 1; i < Math.max(1, Math.round(shut / 0.5)); i++)
            parts.push(`<line x1="${n(x)}" y1="${n(top + (shut * i) / Math.round(shut / 0.5))}" x2="${n(x + w)}" y2="${n(top + (shut * i) / Math.round(shut / 0.5))}" ${thin}/>`);
        }
      } else if (style === "sliding") {
        parts.push(`<rect x="${n(x + 0.04)}" y="${n(top + 0.04)}" width="${n(w - 0.08)}" height="${n(h - 0.04)}" fill="#c9a77b" ${thin}/>`);
        parts.push(`<path d="M${n(x + w * 0.65)} ${n(top + h / 2)} h${n(-w * 0.3)} m.08 -.06 l-.08 .06 .08 .06" fill="none" ${thin}/>`);
      } else {
        const leaves = style === "double" ? 2 : 1,
          lw = w / leaves,
          fill = style === "glass" ? "#cfe0e4" : "#c9a77b";
        for (let i = 0; i < leaves; i++) {
          const lx = x + i * lw;
          parts.push(`<rect x="${n(lx + 0.03)}" y="${n(top + 0.03)}" width="${n(lw - 0.06)}" height="${n(h - 0.03)}" fill="${fill}" ${thin}/>`);
          const handle = leaves === 2 ? (i === 0 ? lx + lw - 0.1 : lx + 0.1) : lx + lw - 0.1;
          parts.push(`<line x1="${n(handle)}" y1="${Y(1.0)}" x2="${n(handle)}" y2="${Y(1.15)}" stroke="#b39a62" stroke-width=".025"/>`);
        }
      }
    } else {
      const style = windowStyle(o);
      if (style === "round") {
        const r = Math.min(w, h) / 2 - 0.03;
        parts.push(`<circle cx="${n(x + w / 2)}" cy="${n(top + h / 2)}" r="${n(r)}" fill="#cfe0e4" ${line}/>`);
      } else {
        parts.push(`<rect x="${n(x)}" y="${top}" width="${n(w)}" height="${n(h)}" fill="#cfe0e4" ${line}/>`);
        const posts =
          style === "picture" ? [] : style === "grid" ? [1 / 3, 2 / 3] : style === "curtain" ? curtainPosts(o.width) : [1 / 2];
        for (const f of posts)
          parts.push(`<line x1="${n(x + w * f)}" y1="${top}" x2="${n(x + w * f)}" y2="${n(top + h)}" ${line}/>`);
        if (style === "curtain")
          parts.push(`<line x1="${n(x)}" y1="${Y(o.sill + Math.min(1.1, h / 2))}" x2="${n(x + w)}" y2="${Y(o.sill + Math.min(1.1, h / 2))}" ${line}/>`);
        if (style === "grid")
          for (const f of [1 / 3, 2 / 3])
            parts.push(`<line x1="${n(x)}" y1="${n(top + h * f)}" x2="${n(x + w)}" y2="${n(top + h * f)}" ${line}/>`);
      }
      parts.push(`<rect x="${n(x - 0.04)}" y="${Y(o.sill)}" width="${n(w + 0.08)}" height=".04" fill="#e6e1d4" ${thin}/>`);
    }
    // Opening size above it.
    parts.push(text(x + w / 2, top - 0.08, `${m2(o.width)} × ${m2(o.height)}`, ` font-size=".1" fill="#6c765f"`));
  }
  // Furniture, far first; people as soft rounded shapes.
  for (const it of e.items) {
    const w = it.x1 - it.x0,
      h = it.top - it.bottom;
    parts.push(
      `<rect data-id="${it.id}" x="${n(it.x0)}" y="${Y(it.top)}" width="${n(w)}" height="${n(h)}" rx="${it.person ? n(Math.min(w, h) / 2.5) : 0.02}" fill="${it.color}" fill-opacity="${it.person ? 0.55 : 0.85}" ${thin}/>`,
    );
    // Label only where it fits: across, or up the side of a tall narrow item.
    const need = it.name.length * 0.055 + 0.1,
      cx = it.x0 + w / 2,
      cy = Y(it.bottom + h / 2);
    if (!it.person && w >= need && h > 0.16)
      parts.push(text(cx, cy + 0.03, it.name, ` font-size=".09" fill="#2f3529"`));
    else if (!it.person && h >= need && w > 0.16)
      parts.push(text(cx + 0.03, cy, it.name, ` font-size=".09" fill="#2f3529" transform="rotate(-90 ${n(cx + 0.03)} ${n(cy)})"`));
  }
  for (const l of e.lamps)
    parts.push(`<circle cx="${n(l.x)}" cy="${Y(l.y)}" r=".08" fill="#f5e6b9" ${thin}/>`);
  // Dimensions: overall length below, height on the left.
  const dy = H + 0.45;
  parts.push(`<line x1="0" y1="${n(dy)}" x2="${n(L)}" y2="${n(dy)}" ${thin}/>`);
  for (const x of [0, L])
    parts.push(`<line x1="${n(x)}" y1="${n(dy - 0.08)}" x2="${n(x)}" y2="${n(dy + 0.08)}" ${thin}/><line x1="${n(x - 0.05)}" y1="${n(dy + 0.05)}" x2="${n(x + 0.05)}" y2="${n(dy - 0.05)}" stroke="#3e4239" stroke-width=".015"/>`);
  parts.push(text(L / 2, dy - 0.07, `${m2(L)} m`));
  parts.push(`<line x1="-0.45" y1="0" x2="-0.45" y2="${n(H)}" ${thin}/>`);
  for (const y of [0, H])
    parts.push(`<line x1="-0.53" y1="${n(y)}" x2="-0.37" y2="${n(y)}" ${thin}/>`);
  parts.push(text(-0.55, H / 2, `${m2(H)} m`, ` transform="rotate(-90 ${n(-0.55)} ${n(H / 2)})"`));
  const head = title ? `<text x="0" y="-0.35" font-size=".16" font-weight="600" fill="#3f4c31" font-family="system-ui, sans-serif">${esc(title)}</text>` : "";
  const vx = -pad,
    vy = -pad,
    vw = L + pad * 2,
    vh = H + pad * 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(vx)} ${n(vy)} ${n(vw)} ${n(vh)}" width="${n(vw * 50)}mm" height="${n(vh * 50)}mm">` +
    `<defs><pattern id="hatch" width=".08" height=".08" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2=".08" stroke="#9aa09a" stroke-width=".012"/></pattern></defs>` +
    `<rect x="${n(vx)}" y="${n(vy)}" width="${n(vw)}" height="${n(vh)}" fill="#fbfbf7"/>` +
    head +
    parts.join("") +
    `</svg>`
  );
}
