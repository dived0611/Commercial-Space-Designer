/**
 * DXF R2000 (AC1015) exporter.
 *
 * Layers emitted per floor (prefix = floor abbreviation):
 *   <P>-WALLS        filled wall outlines
 *   <P>-WALLS-CL     wall centrelines
 *   <P>-OPENINGS     door leaves + window glazing lines
 *   <P>-FURNITURE    furniture footprints
 *   <P>-ROOMS        room name + area labels
 *   <P>-DIMENSIONS   annotated dimension lines
 *
 * Coordinate system: plan X→right, Y↓; DXF Y = -planY so north stays up.
 * Units: metres (INSUNITS 4).
 */

import {
  detectRooms,
  distance,
  doorLeaves,
  doorToPlan,
  footprint,
  levelIds,
  levelName,
  levelView,
  openingPose,
  polygonCentroid,
  wallBand,
  wallLength,
  wallPolyline,
  type Design,
  type Vec2,
} from "./model";

// ---------------------------------------------------------------------------
// Low-level group-code helpers
// ---------------------------------------------------------------------------

const g = (code: number, val: string | number) =>
  `${code}\n${typeof val === "number" ? (Number.isInteger(val) ? val : val.toFixed(6)) : val}\n`;

/** Flip plan Y → DXF Y. */
const dy = (y: number) => -y;

function dxfLine(
  x1: number, y1: number,
  x2: number, y2: number,
  layer: string,
): string {
  return (
    g(0, "LINE") + g(8, layer) +
    g(10, x1) + g(20, dy(y1)) + g(30, 0) +
    g(11, x2) + g(21, dy(y2)) + g(31, 0)
  );
}

function dxfText(
  x: number, y: number,
  height: number, str: string, layer: string,
): string {
  // Group 72=1 (horizontal center), group 73=2 (vertical middle).
  return (
    g(0, "TEXT") + g(8, layer) +
    g(10, x) + g(20, dy(y)) + g(30, 0) +
    g(40, height) + g(1, str) +
    g(72, 1) + g(73, 2) +
    g(11, x) + g(21, dy(y)) + g(31, 0)
  );
}

/** Open or closed LWPOLYLINE from a Vec2 array. */
function dxfLWPoly(pts: Vec2[], layer: string, closed = true): string {
  let s =
    g(0, "LWPOLYLINE") + g(8, layer) +
    g(90, pts.length) +
    g(70, closed ? 1 : 0);
  for (const p of pts) s += g(10, p.x) + g(20, dy(p.y));
  return s;
}

// ---------------------------------------------------------------------------
// Layer table
// ---------------------------------------------------------------------------

type LayerDef = { name: string; color: number };

function layerEntry({ name, color }: LayerDef): string {
  return (
    g(0, "LAYER") + g(2, name) +
    g(70, 0) +           // not frozen
    g(62, color) +       // ACI color
    g(6, "Continuous")
  );
}

// ---------------------------------------------------------------------------
// Per-floor geometry
// ---------------------------------------------------------------------------

function floorEntities(d: Design, prefix: string): string {
  const lWalls    = `${prefix}-WALLS`;
  const lCL       = `${prefix}-WALLS-CL`;
  const lOpen     = `${prefix}-OPENINGS`;
  const lFurn     = `${prefix}-FURNITURE`;
  const lRooms    = `${prefix}-ROOMS`;
  const lDims     = `${prefix}-DIMENSIONS`;

  let out = "";

  // --- Walls ---
  for (const w of d.walls) {
    const len = wallLength(d, w);
    if (len < 0.001) continue;

    // Filled outline
    const band = wallBand(d, w, 0, len, w.thickness / 2);
    out += dxfLWPoly(band, lWalls, true);

    // Centreline
    const cl = wallPolyline(d, w);
    out += dxfLWPoly(cl, lCL, false);
  }

  // --- Openings (doors + windows) ---
  for (const o of d.openings) {
    const pose = openingPose(d, o);
    // Line across opening
    const ex = pose.x + pose.ux * o.width;
    const ey = pose.y + pose.uy * o.width;
    out += dxfLine(pose.x, pose.y, ex, ey, lOpen);

    // Door leaves
    const toPlan = doorToPlan(d, o);
    for (const leaf of doorLeaves(o)) {
      const h = toPlan(leaf.hinge);
      const t = toPlan(leaf.tip);
      out += dxfLine(h.x, h.y, t.x, t.y, lOpen);
    }
  }

  // --- Furniture ---
  for (const f of d.furniture) {
    const fp = footprint(f);
    out += dxfLWPoly(fp, lFurn, true);
  }

  // --- Room labels ---
  const rooms = detectRooms(d);
  for (const r of rooms) {
    if (r.points.length < 3) continue;
    const c = polygonCentroid(r.points);
    out += dxfText(c.x, c.y, 0.25, r.name, lRooms);
    out += dxfText(c.x, c.y - 0.35, 0.18, `${r.area.toFixed(2)} m²`, lRooms);
  }

  // --- Dimensions ---
  for (const dim of d.dimensions ?? []) {
    const len = distance(dim.a, dim.b);
    // Extension lines
    out += dxfLine(dim.a.x, dim.a.y, dim.b.x, dim.b.y, lDims);
    // Label at midpoint
    const mx = (dim.a.x + dim.b.x) / 2;
    const my = (dim.a.y + dim.b.y) / 2;
    out += dxfText(mx, my, 0.18, `${len.toFixed(2)} m`, lDims);
  }

  return out;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function exportDXF(design: Design): string {
  const ids = levelIds(design);
  const multi = ids.length > 1;

  // Collect all layer names
  const layerDefs: LayerDef[] = [];
  const floorBlocks: string[] = [];

  for (const id of ids) {
    const view  = levelView(design, id);
    const name  = levelName(design, id);
    // Abbreviate: "Ground floor" → "GF", "Floor 1" → "F1", else first 4 chars.
    const prefix = multi
      ? name === "Ground floor"
        ? "GF"
        : name.startsWith("Floor ")
          ? `F${name.slice(6)}`
          : name.slice(0, 4).toUpperCase()
      : "0";

    layerDefs.push(
      { name: `${prefix}-WALLS`,      color: 7  },   // white/black
      { name: `${prefix}-WALLS-CL`,   color: 253 },  // dark grey
      { name: `${prefix}-OPENINGS`,   color: 1  },   // red
      { name: `${prefix}-FURNITURE`,  color: 4  },   // cyan
      { name: `${prefix}-ROOMS`,      color: 2  },   // yellow
      { name: `${prefix}-DIMENSIONS`, color: 3  },   // green
    );
    floorBlocks.push(floorEntities(view, prefix));
  }

  // ---------------------------------------------------------------------------
  // Assemble DXF
  // ---------------------------------------------------------------------------

  const header =
    g(0, "SECTION") + g(2, "HEADER") +
    g(9, "$ACADVER") + g(1, "AC1015") +
    g(9, "$INSUNITS") + g(70, 4) +   // 4 = metres
    g(0, "ENDSEC");

  const layerTable =
    g(0, "TABLE") + g(2, "LAYER") + g(70, layerDefs.length) +
    layerDefs.map(layerEntry).join("") +
    g(0, "ENDTABLE");

  const tables =
    g(0, "SECTION") + g(2, "TABLES") +
    layerTable +
    g(0, "ENDSEC");

  const entities =
    g(0, "SECTION") + g(2, "ENTITIES") +
    floorBlocks.join("") +
    g(0, "ENDSEC");

  return header + tables + entities + g(0, "EOF");
}
