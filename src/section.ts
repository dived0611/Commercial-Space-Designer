/**
 * Section cuts: a vertical slice through the full building along a plan line.
 *
 * The cut line goes from point a to point b in plan coordinates. We find every
 * wall it crosses, the opening at that position (if any), and determine whether
 * each space is interior (a room) or exterior. All floors are shown stacked.
 *
 * SVG coordinate system: X = metres along the cut, Y = height from ground (up).
 */

import {
  detectRooms,
  distance,
  levelElevation,
  levelIds,
  levelView,
  pointInside,
  storeyHeight,
  wallPolyline,
  FLOOR_SLAB,
  type Design,
  type Opening,
  type SectionLine,
  type Vec2,
} from "./model";

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

/** Intersection parameter of two segments a→b and c→d. Returns t (along a→b)
 *  and s (along c→d) if they cross, null otherwise. */
function segCross(
  a: Vec2, b: Vec2, c: Vec2, d: Vec2,
): { t: number; s: number } | null {
  const dxAB = b.x - a.x, dyAB = b.y - a.y;
  const dxCD = d.x - c.x, dyCD = d.y - c.y;
  const det = dxAB * dyCD - dyAB * dxCD;
  if (Math.abs(det) < 1e-9) return null;
  const dxAC = c.x - a.x, dyAC = c.y - a.y;
  const t = (dxAC * dyCD - dyAC * dxCD) / det;
  const s = (dxAC * dyAB - dyAC * dxAB) / det;
  if (t < 0 || t > 1 || s < 0 || s > 1) return null;
  return { t, s };
}

// ---------------------------------------------------------------------------
// Data model
// ---------------------------------------------------------------------------

export type SectionWall = {
  x: number;         // metres from cut start
  thickness: number; // displayed width (angle-corrected, capped)
  height: number;    // wall height on this floor
  floorY: number;    // vertical offset of this floor
  opening?: { base: number; top: number; isWindow: boolean; width: number };
};

export type SectionSpace = {
  x0: number; x1: number;
  floorY: number;
  ceilY: number;
  name: string;      // room name or "" for exterior
  isExterior: boolean;
};

export type SectionSlab = {
  y: number;        // top of slab
  x0: number; x1: number;
};

export type SectionCut = {
  line: SectionLine;
  length: number;
  totalHeight: number;
  walls: SectionWall[];
  spaces: SectionSpace[];
  slabs: SectionSlab[];
};

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

/** Build section cut data for a multi-floor design. */
export function buildSection(design: Design, line: SectionLine): SectionCut {
  const { a, b } = line;
  const cutLen = distance(a, b);
  if (cutLen < 0.01) return { line, length: 0, totalHeight: 0, walls: [], spaces: [], slabs: [] };

  const cutDx = (b.x - a.x) / cutLen;
  const cutDy = (b.y - a.y) / cutLen;

  const walls: SectionWall[] = [];
  const spaces: SectionSpace[] = [];
  const slabs: SectionSlab[] = [];

  const ids = levelIds(design);
  let totalHeight = 0;

  for (const id of ids) {
    const d = levelView(design, id);
    const floorY = levelElevation(design, id);
    const wallH = storeyHeight(d);
    totalHeight = Math.max(totalHeight, floorY + wallH);

    // Slab (every floor except the ground, which sits on earth).
    if (floorY > 0.001) {
      slabs.push({ y: floorY, x0: 0, x1: cutLen });
    }

    // --- Wall intersections ---
    const hits: { x: number; thickness: number; height: number; opening?: SectionWall["opening"] }[] = [];

    for (const w of d.walls) {
      const pts = wallPolyline(d, w);
      for (let i = 0; i < pts.length - 1; i++) {
        const wa = pts[i], wb = pts[i + 1];
        const ix = segCross(a, b, wa, wb);
        if (!ix) continue;

        // Position along cut (metres from start).
        const x = ix.t * cutLen;

        // Angle-corrected thickness: wall.thickness / sin(angle).
        const wallSegDx = wb.x - wa.x, wallSegDy = wb.y - wa.y;
        const wallSegLen = Math.hypot(wallSegDx, wallSegDy);
        if (wallSegLen < 1e-9) continue;
        // sin of angle between cut direction and wall segment direction = |cross product|
        const sinA = Math.abs(cutDx * (wallSegDy / wallSegLen) - cutDy * (wallSegDx / wallSegLen));
        const displayThickness = sinA < 0.1 ? w.thickness : Math.min(w.thickness / sinA, w.thickness * 5);

        // Check for an opening at this arc-length position.
        const arcLen = ix.s * wallLen(pts, i); // arc-length position on this segment
        const totalArcLen = arcLenUpTo(pts, i) + arcLen;
        const opening = findOpening(d.openings, w.id, totalArcLen);

        hits.push({ x, thickness: displayThickness, height: wallH, opening });
      }
    }

    // Sort by x, deduplicate very close hits (same wall hit twice).
    hits.sort((a, b) => a.x - b.x);
    const deduped: typeof hits = [];
    for (const h of hits) {
      if (!deduped.length || h.x - deduped[deduped.length - 1].x > 0.01)
        deduped.push(h);
    }

    for (const h of deduped)
      walls.push({ ...h, floorY });

    // --- Spaces between walls ---
    const rooms = detectRooms(d);

    // Boundaries: start, each wall centre, end.
    const xs = [0, ...deduped.map((h) => h.x), cutLen];
    for (let i = 0; i < xs.length - 1; i++) {
      // Skip if this gap is entirely inside a wall.
      const x0 = xs[i], x1 = xs[i + 1];
      if (x1 - x0 < 0.01) continue;

      const mx = (x0 + x1) / 2;
      const planX = a.x + cutDx * mx;
      const planY = a.y + cutDy * mx;
      const pt = { x: planX, y: planY };

      const room = rooms.find((r) => pointInside(pt, r.points));
      spaces.push({
        x0, x1,
        floorY,
        ceilY: floorY + wallH,
        name: room?.name ?? "",
        isExterior: !room,
      });
    }
  }

  return { line, length: cutLen, totalHeight, walls, spaces, slabs };
}

// Arc-length helpers for polyline walls.
function wallLen(pts: Vec2[], segIdx: number): number {
  return distance(pts[segIdx], pts[segIdx + 1]);
}
function arcLenUpTo(pts: Vec2[], segIdx: number): number {
  let len = 0;
  for (let i = 0; i < segIdx; i++) len += distance(pts[i], pts[i + 1]);
  return len;
}

/** Opening that covers arc-length position `pos` along wall `wallId`. */
function findOpening(
  openings: Opening[], wallId: string, pos: number,
): SectionWall["opening"] | undefined {
  for (const o of openings) {
    if (o.wallId !== wallId) continue;
    if (pos >= o.offset && pos <= o.offset + o.width) {
      const isWin = o.type === "window";
      const base = isWin ? (o.sill ?? 0.9) : 0;
      const top  = base + o.height;
      return { base, top, isWindow: isWin, width: o.width };
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// SVG renderer
// ---------------------------------------------------------------------------

const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const n = (v: number) => Number(v.toFixed(4));
const m2 = (v: number) => v.toFixed(2);

/** Section cut as a standalone SVG in metres (1:50 at native size). */
export function sectionSVG(cut: SectionCut, title = ""): string {
  const { length: L, totalHeight: H } = cut;
  if (L < 0.01 || H < 0.01) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" width="10mm" height="10mm"></svg>`;

  const pad = 0.9;
  // SVG Y runs down; floor is at SVG-Y = H.
  const Y = (worldY: number) => n(H - worldY);

  const parts: string[] = [];

  // Sky background.
  parts.push(`<rect x="0" y="0" width="${n(L)}" height="${n(H)}" fill="#e8eff8"/>`);

  // Spaces: rooms as warm fill, exterior as sky.
  for (const sp of cut.spaces) {
    if (sp.isExterior) continue; // already sky
    const h = sp.ceilY - sp.floorY;
    parts.push(
      `<rect x="${n(sp.x0)}" y="${Y(sp.ceilY)}" width="${n(sp.x1 - sp.x0)}" height="${n(h)}" fill="#f5f3ec" fill-opacity="0.9"/>`,
    );
    if (sp.name) {
      const cx = (sp.x0 + sp.x1) / 2;
      const cy = (sp.ceilY + sp.floorY) / 2;
      parts.push(
        `<text x="${n(cx)}" y="${Y(cy)}" text-anchor="middle" dominant-baseline="middle" ` +
        `font-size=".22" font-family="system-ui, sans-serif" fill="#55623f" ` +
        `paint-order="stroke" stroke="#f5f3ec" stroke-width=".07">${esc(sp.name)}</text>`,
      );
    }
  }

  // Floor slabs.
  for (const sl of cut.slabs) {
    parts.push(
      `<rect x="${n(sl.x0)}" y="${Y(sl.y)}" width="${n(sl.x1 - sl.x0)}" height="${n(FLOOR_SLAB)}" fill="url(#hatch)"/>`,
    );
    parts.push(
      `<rect x="${n(sl.x0)}" y="${Y(sl.y)}" width="${n(sl.x1 - sl.x0)}" height="${n(FLOOR_SLAB)}" fill="none" stroke="#3e4239" stroke-width=".015"/>`,
    );
  }

  // Walls.
  const wallStroke = `stroke="#3e4239" stroke-width=".02"`;
  for (const w of cut.walls) {
    const half = w.thickness / 2;
    const wx0 = w.x - half;
    const wy0 = Y(w.floorY + w.height);

    if (!w.opening) {
      // Solid wall cross-section.
      parts.push(`<rect x="${n(wx0)}" y="${wy0}" width="${n(w.thickness)}" height="${n(w.height)}" fill="url(#hatch)" ${wallStroke}/>`);
    } else {
      const o = w.opening;
      const oh = o.top - o.base;
      // Wall above opening.
      const aboveH = w.height - o.top;
      if (aboveH > 0.01)
        parts.push(`<rect x="${n(wx0)}" y="${Y(w.floorY + w.height)}" width="${n(w.thickness)}" height="${n(aboveH)}" fill="url(#hatch)" ${wallStroke}/>`);
      // Wall below opening (sill).
      if (o.base > 0.01)
        parts.push(`<rect x="${n(wx0)}" y="${Y(w.floorY + o.base)}" width="${n(w.thickness)}" height="${n(o.base)}" fill="url(#hatch)" ${wallStroke}/>`);
      // Opening itself.
      const fill = o.isWindow ? "#cfe0e4" : "#f6f4ee";
      parts.push(`<rect x="${n(wx0)}" y="${Y(w.floorY + o.top)}" width="${n(w.thickness)}" height="${n(oh)}" fill="${fill}" ${wallStroke}/>`);
      // Size label.
      parts.push(
        `<text x="${n(w.x)}" y="${Y(w.floorY + o.top) - 0.08}" text-anchor="middle" font-size=".1" font-family="system-ui, sans-serif" fill="#6c765f">${m2(o.width)} × ${m2(oh)} m</text>`,
      );
    }
  }

  // Ground line + earth hatch below.
  parts.push(`<line x1="${n(-pad / 2)}" y1="${Y(0)}" x2="${n(L + pad / 2)}" y2="${Y(0)}" stroke="#3e4239" stroke-width=".03"/>`);
  parts.push(`<rect x="${n(-pad / 2)}" y="${Y(0)}" width="${n(L + pad)}" height=".2" fill="url(#hatch)"/>`);

  // Height dimension on the right.
  const dxRight = L + 0.45;
  parts.push(`<line x1="${n(dxRight)}" y1="0" x2="${n(dxRight)}" y2="${Y(0)}" stroke="#6c765f" stroke-width=".008"/>`);
  for (const y of [0, H]) {
    parts.push(`<line x1="${n(dxRight - 0.08)}" y1="${Y(y)}" x2="${n(dxRight + 0.08)}" y2="${Y(y)}" stroke="#6c765f" stroke-width=".008"/>`);
  }
  parts.push(
    `<text x="${n(dxRight + 0.18)}" y="${Y(H / 2)}" text-anchor="middle" dominant-baseline="middle" font-size=".13" font-family="system-ui, sans-serif" fill="#4c5548" transform="rotate(90 ${n(dxRight + 0.18)} ${Y(H / 2)})">${m2(H)} m</text>`,
  );

  // Length dimension below.
  const dyBot = H + 0.45;
  parts.push(`<line x1="0" y1="${n(dyBot)}" x2="${n(L)}" y2="${n(dyBot)}" stroke="#6c765f" stroke-width=".008"/>`);
  for (const x of [0, L]) {
    parts.push(`<line x1="${n(x)}" y1="${n(dyBot - 0.08)}" x2="${n(x)}" y2="${n(dyBot + 0.08)}" stroke="#6c765f" stroke-width=".008"/>`);
    // Slash tick.
    parts.push(`<line x1="${n(x - 0.05)}" y1="${n(dyBot + 0.05)}" x2="${n(x + 0.05)}" y2="${n(dyBot - 0.05)}" stroke="#3e4239" stroke-width=".015"/>`);
  }
  parts.push(
    `<text x="${n(L / 2)}" y="${n(dyBot - 0.07)}" text-anchor="middle" font-size=".13" font-family="system-ui, sans-serif" fill="#4c5548">${m2(L)} m</text>`,
  );

  // Cut direction label (A → B arrows at the ends).
  const lbl = cut.line.name ?? "A";
  for (const [x, lx] of [[0, -0.35], [L, L + 0.35]] as [number, number][]) {
    parts.push(`<circle cx="${n(lx)}" cy="${Y(0)}" r=".18" fill="#3f4c31"/>`);
    parts.push(`<text x="${n(lx)}" y="${Y(0)}" text-anchor="middle" dominant-baseline="middle" font-size=".18" font-weight="600" font-family="system-ui, sans-serif" fill="#fff">${esc(lbl)}</text>`);
    // Arrow.
    const ax = x === 0 ? lx + 0.2 : lx - 0.2;
    parts.push(`<line x1="${n(ax)}" y1="${Y(0)}" x2="${n(x)}" y2="${Y(0)}" stroke="#3f4c31" stroke-width=".03"/>`);
  }

  const head = title
    ? `<text x="${n(L / 2)}" y="-0.4" text-anchor="middle" font-size=".2" font-weight="600" font-family="system-ui, sans-serif" fill="#3f4c31">${esc(title)}</text>`
    : "";

  const vx = -(pad + 0.1), vy = -pad, vw = L + (pad + 0.1) * 2 + 0.5, vh = H + pad * 2 + 0.4;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(vx)} ${n(vy)} ${n(vw)} ${n(vh)}" width="${n(vw * 50)}mm" height="${n(vh * 50)}mm">` +
    `<defs><pattern id="hatch" width=".1" height=".1" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<line x1="0" y1="0" x2="0" y2=".1" stroke="#9aa09a" stroke-width=".014"/></pattern></defs>` +
    `<rect x="${n(vx)}" y="${n(vy)}" width="${n(vw)}" height="${n(vh)}" fill="#fbfbf7"/>` +
    head +
    parts.join("") +
    `</svg>`
  );
}
