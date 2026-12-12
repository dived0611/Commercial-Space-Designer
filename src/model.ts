import polygonClipping from "polygon-clipping";
import {
  CATALOG,
  CUSTOM_CATALOG,
  CUSTOM_MATERIALS,
  MATERIALS,
  isElevator,
  isPerson,
  isRailing,
  isUncosted,
} from "./catalog";
import { isStair, stairHeightAt, stairKind, stairOutline } from "./stairs";
import { isRoomType, type RoomType } from "./roomTypes";

const allCatalog = () => [...CATALOG, ...CUSTOM_CATALOG];

export type Vec2 = { x: number; y: number };
export type Vertex = Vec2 & { id: string };
export type Wall = {
  id: string;
  a: string;
  b: string;
  thickness: number;
  height: number;
  material: string;
  /** Curved wall: signed offset (m) of the arc's midpoint from the chord's
   * midpoint, along the chord's left normal. Absent or 0 = straight. */
  bulge?: number;
};
export type Opening = {
  id: string;
  wallId: string;
  type: "door" | "window";
  offset: number;
  width: number;
  height: number;
  sill: number;
  /** Door: swing in degrees. Sliding door: how far it is open (90 = fully). */
  angle: number;
  /** Door or window style; absent = "single" door / "standard" window. */
  style?: DoorStyle | WindowStyle;
};
export type DoorStyle = "single" | "double" | "glass" | "sliding" | "garage";
export const DOOR_STYLES: DoorStyle[] = ["single", "double", "glass", "sliding", "garage"];
/** Doors whose `angle` is an open fraction (90 = fully open), not a swing. */
export const opensByFraction = (o: Opening) =>
  doorStyle(o) === "sliding" || doorStyle(o) === "garage";
export type WindowStyle = "standard" | "picture" | "grid" | "round" | "curtain";
export const WINDOW_STYLES: WindowStyle[] = ["standard", "picture", "grid", "round", "curtain"];
/** Curtain wall: posts about every 1.2 m, as fractions of the width. */
export const curtainPosts = (width: number) => {
  const n = Math.max(1, Math.round(width / 1.2));
  return Array.from({ length: n - 1 }, (_, i) => (i + 1) / n);
};
export const windowStyle = (o: Opening): WindowStyle =>
  o.type === "window" && WINDOW_STYLES.includes(o.style as WindowStyle)
    ? (o.style as WindowStyle)
    : "standard";
export type Furniture = Vec2 & {
  id: string;
  catalogId: string;
  rotation: number;
  width?: number;
  depth?: number;
  height?: number;
  unitPrice?: number;
  /** Colour of the item's main finish (hex); absent = the catalog colour. */
  color?: string;
};
export type Light = Vec2 & {
  id: string;
  height: number;
  intensity: number;
  color: string;
  /** Fitting; absent = "pendant" (older files). */
  kind?: LightKind;
};
/** A dimension line drawn on the plan: it stays, prints and exports. */
export type Dimension = { id: string; a: Vec2; b: Vec2 };
/** A section-cut line drawn on the plan. */
export type SectionLine = { id: string; a: Vec2; b: Vec2; name?: string };
export type LightKind = "pendant" | "ceiling" | "wall";
export const LIGHT_KINDS: LightKind[] = ["pendant", "ceiling", "wall"];
export const lightKind = (l: Light): LightKind => l.kind ?? "pendant";
export type SavedView = {
  id: string;
  name: string;
  position: [number, number, number];
  target: [number, number, number];
};
export type Design = {
  id: string;
  name: string;
  vertices: Vertex[];
  walls: Wall[];
  openings: Opening[];
  furniture: Furniture[];
  lights: Light[];
  floorMaterial: string;
  wallMaterial: string;
  roomNames: Record<string, string>;
  /** Per-room floor finish overrides, keyed by room ID. Rooms without an
   * entry use `floorMaterial`. Optional so older project files still load. */
  roomFloors?: Record<string, string>;
  /** What each room is used for, keyed by room ID (optional). */
  roomTypes?: Record<string, RoomType>;
  /** Dimension lines on the plan (optional). */
  dimensions?: Dimension[];
  /** Section-cut lines on the plan (optional). */
  sections?: SectionLine[];
  /** Floors above the ground floor, bottom to top. The top-level geometry
   * fields above are the ground floor. Optional so older files still load. */
  levels?: Level[];
  lighting: {
    daylight: number;
    interior: number;
    exposure: number;
    /** Time of day for the sun, 5-21 h; absent = the fixed studio sun. */
    sunHour?: number;
  };
  rates: { floor: number; wall: number; door: number; window: number };
  savedViews: SavedView[];
};
/** Everything that belongs to one floor; the rest of a Design is shared. */
export type LevelGeometry = Pick<
  Design,
  "vertices" | "walls" | "openings" | "furniture" | "lights" | "roomNames"
> & {
  roomFloors?: Record<string, string>;
  roomTypes?: Record<string, RoomType>;
  dimensions?: Dimension[];
  sections?: SectionLine[];
};
export type Level = LevelGeometry & { id: string; name: string };
export type Project = {
  version: 1;
  name: string;
  activeDesignId: string;
  designs: Design[];
};
export type Room = {
  id: string;
  vertexIds: string[];
  points: Vec2[];
  area: number;
  name: string;
};
const isMaterial = (id: string) =>
  [...MATERIALS, ...CUSTOM_MATERIALS].some((m) => m.id === id);
/** The floor finish actually shown for a room. */
export const roomFloorMaterial = (d: Design, roomId: string) =>
  d.roomFloors?.[roomId] ?? d.floorMaterial;
/* ---------- Floors ----------
 * Editing always happens on a "level view": a plain single-floor Design whose
 * geometry is that floor's and whose shared settings (finishes, rates,
 * lighting, views) are the design's. Every existing single-floor function
 * works on a view unchanged; withLevel() writes a view back. */
export const GROUND = "ground";
export const MAX_FLOORS = 60;
const geometryOf = (d: LevelGeometry): LevelGeometry => ({
  vertices: d.vertices,
  walls: d.walls,
  openings: d.openings,
  furniture: d.furniture,
  lights: d.lights,
  roomNames: d.roomNames,
  ...(d.roomFloors ? { roomFloors: d.roomFloors } : {}),
  ...(d.roomTypes ? { roomTypes: d.roomTypes } : {}),
  ...(d.dimensions ? { dimensions: d.dimensions } : {}),
  ...(d.sections ? { sections: d.sections } : {}),
});
export const levelIds = (d: Design) => [
  GROUND,
  ...(d.levels ?? []).map((l) => l.id),
];
export const levelName = (d: Design, id: string) =>
  d.levels?.find((l) => l.id === id)?.name ?? "Ground floor";
export function levelView(d: Design, id: string): Design {
  const { levels, ...shared } = d,
    level = levels?.find((l) => l.id === id);
  if (!level) return shared;
  const { roomFloors: _ground, roomTypes: _groundTypes, dimensions: _groundDims, sections: _groundSecs, ...rest } = shared;
  return { ...rest, ...geometryOf(level) };
}
export function withLevel(base: Design, id: string, view: Design): Design {
  const { levels: _ignored, ...shared } = view,
    levels = base.levels;
  if (!levels?.some((l) => l.id === id))
    return levels ? { ...shared, levels } : shared;
  const { roomFloors: _view, roomTypes: _viewTypes, dimensions: _viewDims, sections: _viewSecs, ...sharedOnly } = shared;
  return {
    ...sharedOnly,
    ...geometryOf(base),
    levels: levels.map((l) =>
      l.id === id ? { id: l.id, name: l.name, ...geometryOf(view) } : l,
    ),
  };
}
/** Height of a floor's top surface: its slab rests on the tallest walls of
 * the floor below. */
export function levelElevation(d: Design, id: string) {
  let z = 0;
  for (const lid of levelIds(d)) {
    if (lid === id) return z;
    z += floorToFloor(levelView(d, lid));
  }
  return z;
}
export function addLevel(d: Design, name?: string): Design {
  const levels = d.levels ?? [];
  if (levels.length + 1 >= MAX_FLOORS)
    throw Error(`Limit: ${MAX_FLOORS} floors.`);
  return {
    ...d,
    levels: [
      ...levels,
      {
        id: uid("level"),
        name: name ?? `Floor ${levels.length + 1}`,
        vertices: [],
        walls: [],
        openings: [],
        furniture: [],
        lights: [],
        roomNames: {},
      },
    ],
  };
}
/** Stack `count` copies of a floor straight above it (a tower's typical
 * floor): walls, openings, furniture, lamps, dimensions and room names,
 * finishes and types, all with new IDs. Floors that still have their
 * default "Floor n" name are renumbered bottom to top. */
export function repeatLevel(d: Design, id: string, count: number): Design {
  const levels = d.levels ?? [],
    n = Math.floor(count);
  if (!(n >= 1)) throw Error("Repeat at least once.");
  if (levels.length + 1 + n > MAX_FLOORS)
    throw Error(`Limit: ${MAX_FLOORS} floors (${MAX_FLOORS - levels.length - 1} more possible).`);
  const src = levelView(d, id),
    at = id === GROUND ? 0 : levels.findIndex((l) => l.id === id) + 1;
  const copies: Level[] = Array.from({ length: n }, () => {
    const map = new Map<string, string>(),
      re = (old: string, prefix: string) => {
        if (!map.has(old)) map.set(old, uid(prefix));
        return map.get(old)!;
      };
    const vertices = src.vertices.map((v) => ({ ...v, id: re(v.id, "v") })),
      walls = src.walls.map((w) => ({ ...w, id: re(w.id, "wall"), a: map.get(w.a)!, b: map.get(w.b)! })),
      room = (key: string) => key.split(":").map((v) => map.get(v) ?? v).sort().join(":"),
      keyed = <T,>(r?: Record<string, T>) =>
        r && Object.fromEntries(Object.entries(r).map(([k, v]) => [room(k), v]));
    return {
      id: uid("level"),
      name: "",
      vertices,
      walls,
      openings: src.openings.map((o) => ({ ...o, id: uid("opening"), wallId: map.get(o.wallId)! })),
      furniture: src.furniture.map((f) => ({ ...f, id: uid("f") })),
      lights: src.lights.map((l) => ({ ...l, id: uid("light") })),
      roomNames: keyed(src.roomNames) ?? {},
      ...(src.roomFloors ? { roomFloors: keyed(src.roomFloors) } : {}),
      ...(src.roomTypes ? { roomTypes: keyed(src.roomTypes) } : {}),
      ...(src.dimensions ? { dimensions: src.dimensions.map((m) => ({ ...m, id: uid("dim") })) } : {}),
    };
  });
  const all = [...levels.slice(0, at), ...copies, ...levels.slice(at)];
  return {
    ...d,
    levels: all.map((l, i) =>
      !l.name || /^Floor \d+$/.test(l.name) ? { ...l, name: `Floor ${i + 1}` } : l,
    ),
  };
}
/** Footprints of the staircases on a floor: the openings they cut in the
 * floor above. */
export const stairOpenings = (d: Design) =>
  d.furniture
    .filter((f) => isStair(f.catalogId))
    .map((f) => {
      const { width, depth } = furnitureSize(f),
        a = (f.rotation * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a);
      return stairOutline(stairKind(f.catalogId)!, width, depth).map((p) => ({
        x: f.x + p.x * c - p.y * s,
        y: f.y + p.x * s + p.y * c,
      }));
    });
/** Footprints of the lift shafts on a floor: openings in the floor above. */
export const liftOpenings = (d: Design) =>
  d.furniture.filter((f) => isElevator(f.catalogId)).map((f) => footprint(f));
/** Every hole a floor cuts in the slab above it: stairs and lift shafts. */
export const floorOpenings = (d: Design) => [...stairOpenings(d), ...liftOpenings(d)];
/** Thickness of a floor slab (its top is the floor level). */
export const FLOOR_SLAB = 0.13;
/** Tallest wall on a floor (3 m when it has none). */
export const storeyHeight = (d: Design) =>
  d.walls.length ? Math.max(...d.walls.map((w) => w.height)) : 3;
/** Floor level to the next floor level: the next slab rests ON the walls
 * below, so its faces never coincide with their tops (no z-fighting). */
export const floorToFloor = (d: Design) => storeyHeight(d) + FLOOR_SLAB;
/** Copy walls (not openings or furniture) from one floor view into another. */
export function copyWalls(from: Design, into: Design): Design {
  const d = clone(into),
    ids = new Map<string, string>();
  for (const v of from.vertices) {
    const id = uid("v");
    ids.set(v.id, id);
    d.vertices.push({ id, x: v.x, y: v.y });
  }
  for (const w of from.walls)
    d.walls.push({ ...w, id: uid("wall"), a: ids.get(w.a)!, b: ids.get(w.b)! });
  return checked(d);
}
export const uid = (prefix = "id") => {
  // getRandomValues is available on HTTP origins as well as secure contexts.
  const words = globalThis.crypto.getRandomValues(new Uint32Array(4));
  let id = `${prefix}-`;
  for (const word of words) id += word.toString(16).padStart(8, "0");
  return id;
};
export const clone = <T>(v: T): T => structuredClone(v);
export const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
export const wallPoints = (d: Design, w: Wall): [Vertex, Vertex] => [
  d.vertices.find((v) => v.id === w.a)!,
  d.vertices.find((v) => v.id === w.b)!,
];
export const cross = (a: Vec2, b: Vec2, c: Vec2) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
export function projectPoint(p: Vec2, a: Vec2, b: Vec2) {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = l2
    ? Math.max(
        0,
        Math.min(
          1,
          ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2,
        ),
      )
    : 0;
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), t };
}
/* ---------- Wall geometry (straight or curved) ----------
 * A wall may bow out of its chord: `bulge` is the signed distance from the
 * chord's midpoint to the arc's midpoint along the chord's left normal
 * (-uy, ux). |bulge| <= chord / 2 (a half circle). All wall geometry goes
 * through these helpers so straight and curved walls behave the same. */
/** Lock `to` to a horizontal or vertical line through `from`, whichever is
 * closer (drawing with Ctrl or Shift held). */
export function straighten(from: Vec2, to: Vec2): Vec2 {
  return Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)
    ? { x: to.x, y: from.y }
    : { x: from.x, y: to.y };
}
export function wallArc(d: Design, w: Wall) {
  const [a, b] = wallPoints(d, w),
    s = w.bulge ?? 0,
    c = distance(a, b);
  if (!a || !b || Math.abs(s) < 1e-6 || c < 1e-9) return null;
  const ux = (b.x - a.x) / c,
    uy = (b.y - a.y) / c,
    m = { x: (a.x + b.x) / 2 - uy * s, y: (a.y + b.y) / 2 + ux * s },
    r = (c * c) / 4 / (2 * Math.abs(s)) + Math.abs(s) / 2,
    k = Math.sign(s) * r,
    o = { x: m.x + uy * k, y: m.y - ux * k },
    a0 = Math.atan2(a.y - o.y, a.x - o.x),
    angle = 4 * Math.atan((2 * Math.abs(s)) / c),
    // Turn direction from a toward the arc midpoint.
    dir = Math.sign(cross(o, a, m)) || 1;
  return { o, r, a0, sweep: dir * angle, length: r * angle, mid: m, dir };
}
export const wallLength = (d: Design, w: Wall) =>
  wallArc(d, w)?.length ?? distance(...wallPoints(d, w));
/** Point and unit tangent (direction a -> b) at arc length `t` from `a`. */
export function wallPointAt(d: Design, w: Wall, t: number) {
  const arc = wallArc(d, w),
    [a, b] = wallPoints(d, w);
  if (!arc) {
    const l = distance(a, b);
    return {
      x: a.x + ((b.x - a.x) / l) * t,
      y: a.y + ((b.y - a.y) / l) * t,
      ux: (b.x - a.x) / l,
      uy: (b.y - a.y) / l,
    };
  }
  const th = arc.a0 + arc.sweep * (t / arc.length);
  return {
    x: arc.o.x + arc.r * Math.cos(th),
    y: arc.o.y + arc.r * Math.sin(th),
    ux: -Math.sin(th) * arc.dir,
    uy: Math.cos(th) * arc.dir,
  };
}
/** Nearest point on the wall's centreline: its arc length `t` and distance. */
export function wallProject(d: Design, w: Wall, p: Vec2) {
  const arc = wallArc(d, w),
    [a, b] = wallPoints(d, w);
  if (!arc) {
    const q = projectPoint(p, a, b),
      l = distance(a, b);
    return { x: q.x, y: q.y, t: q.t * l, dist: distance(p, q), interior: q.t > 0 && q.t < 1 };
  }
  const span = Math.abs(arc.sweep),
    k =
      (((arc.dir * (Math.atan2(p.y - arc.o.y, p.x - arc.o.x) - arc.a0)) %
        (2 * Math.PI)) +
        2 * Math.PI) %
      (2 * Math.PI);
  if (k <= span) {
    const t = arc.r * k,
      q = wallPointAt(d, w, t);
    return { x: q.x, y: q.y, t, dist: distance(p, q), interior: k > 0 && k < span };
  }
  const toA = distance(p, a),
    toB = distance(p, b);
  return toA <= toB
    ? { x: a.x, y: a.y, t: 0, dist: toA, interior: false }
    : { x: b.x, y: b.y, t: arc.length, dist: toB, interior: false };
}
/** Centreline as points from a to b (two points for a straight wall). */
export function wallPolyline(d: Design, w: Wall, from = 0, to?: number) {
  const l = wallLength(d, w),
    end = to ?? l,
    arc = wallArc(d, w),
    n = arc ? Math.max(2, Math.ceil(((end - from) / arc.length) * Math.max(12, arc.length / 0.15))) : 1;
  return Array.from({ length: n + 1 }, (_, i) => {
    const q = wallPointAt(d, w, from + ((end - from) * i) / n);
    return { x: q.x, y: q.y };
  });
}
/** Closed outline of the wall between arc lengths s0..s1, offset ±half. */
export function wallBand(d: Design, w: Wall, s0: number, s1: number, half: number) {
  const n = Math.max(1, wallArc(d, w) ? Math.ceil((s1 - s0) / 0.15) : 1),
    left: Vec2[] = [],
    right: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const q = wallPointAt(d, w, s0 + ((s1 - s0) * i) / n);
    left.push({ x: q.x + q.uy * half, y: q.y - q.ux * half });
    right.push({ x: q.x - q.uy * half, y: q.y + q.ux * half });
  }
  return [...left, ...right.reverse()];
}
/** Convex pieces of a wall's footprint (one per straight segment). */
export function wallPieces(d: Design, w: Wall, pad = 0): Vec2[][] {
  const n = wallPolyline(d, w).length - 1;
  if (n === 1) return [wallFootprint(d, w, pad)];
  const l = wallLength(d, w),
    half = w.thickness / 2 + pad,
    side = (t: number, k: number) => {
      const q = wallPointAt(d, w, t);
      return { x: q.x - q.uy * half * k, y: q.y + q.ux * half * k };
    };
  return Array.from({ length: n }, (_, i) => {
    const t0 = (l * i) / n,
      t1 = (l * (i + 1)) / n;
    return [side(t0, 1), side(t1, 1), side(t1, -1), side(t0, -1)];
  });
}
/** Vertices of the wall graph lying on this wall, ordered from a to b.
 * T-junctions are only supported on straight walls. */
export function wallNodes(d: Design, w: Wall) {
  const [a, b] = wallPoints(d, w);
  if (wallArc(d, w)) return [a, b];
  return d.vertices
    .filter((v) => distance(v, projectPoint(v, a, b)) < 1e-6)
    .sort((u, v) => distance(a, u) - distance(a, v));
}
/** SVG path data of a wall's centreline (an "A" arc when curved). */
export function wallPath(d: Design, w: Wall) {
  const [a, b] = wallPoints(d, w),
    arc = wallArc(d, w);
  return arc
    ? `M${a.x} ${a.y} A${arc.r} ${arc.r} 0 0 ${arc.dir > 0 ? 1 : 0} ${b.x} ${b.y}`
    : `M${a.x} ${a.y} L${b.x} ${b.y}`;
}
/** Nearest wall face to a point (within `reach`), with the unit normal
 * pointing from the wall toward the point: where a wall lamp hangs. */
export function nearestWallFace(d: Design, p: Vec2, reach = 0.8) {
  let best: { wall: Wall; x: number; y: number; nx: number; ny: number; dist: number } | null = null;
  for (const w of d.walls) {
    const q = wallProject(d, w, p);
    if (q.dist > reach || (best && q.dist >= best.dist)) continue;
    const t = wallPointAt(d, w, q.t);
    let nx = -t.uy,
      ny = t.ux;
    if ((p.x - q.x) * nx + (p.y - q.y) * ny < 0) [nx, ny] = [-nx, -ny];
    best = { wall: w, x: q.x + nx * (w.thickness / 2), y: q.y + ny * (w.thickness / 2), nx, ny, dist: q.dist };
  }
  return best;
}
export const polygonArea = (p: Vec2[]) =>
  p.reduce((a, v, i) => {
    const n = p[(i + 1) % p.length];
    return a + v.x * n.y - n.x * v.y;
  }, 0) / 2;
/** Area-weighted centre of a polygon (a plain vertex average drifts toward
 * densely sampled curved edges). */
export function polygonCentroid(p: Vec2[]): Vec2 {
  let a = 0,
    x = 0,
    y = 0;
  p.forEach((v, i) => {
    const n = p[(i + 1) % p.length],
      k = v.x * n.y - n.x * v.y;
    a += k;
    x += (v.x + n.x) * k;
    y += (v.y + n.y) * k;
  });
  return Math.abs(a) < 1e-12
    ? { x: p.reduce((s, v) => s + v.x, 0) / p.length, y: p.reduce((s, v) => s + v.y, 0) / p.length }
    : { x: x / (3 * a), y: y / (3 * a) };
}
export function pointInside(p: Vec2, poly: Vec2[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
}

// Split the graph virtually at T junctions, then walk each directed half-edge.
export function detectRooms(d: Design): Room[] {
  const neighbors = new Map<string, string[]>();
  const connect = (a: string, b: string) => {
    if (!neighbors.has(a)) neighbors.set(a, []);
    if (!neighbors.get(a)!.includes(b)) neighbors.get(a)!.push(b);
  };
  // Curved walls connect only their two endpoints; remember them per edge.
  const curved = new Map<string, Wall>();
  for (const w of d.walls) {
    const [a, b] = wallPoints(d, w);
    if (!a || !b) continue;
    const vs = wallNodes(d, w);
    if (wallArc(d, w)) {
      curved.set(`${w.a}|${w.b}`, w);
      curved.set(`${w.b}|${w.a}`, w);
    }
    for (let i = 0; i < vs.length - 1; i++) {
      connect(vs[i].id, vs[i + 1].id);
      connect(vs[i + 1].id, vs[i].id);
    }
  }
  const vertices = new Map(d.vertices.map((v) => [v.id, v]));
  /** Direction in which the edge u -> v leaves u (a curve's tangent). */
  const leave = (u: string, v: string) => {
    const w = curved.get(`${u}|${v}`);
    if (w) {
      const forward = w.a === u,
        q = wallPointAt(d, w, forward ? 0 : wallLength(d, w));
      return forward ? Math.atan2(q.uy, q.ux) : Math.atan2(-q.uy, -q.ux);
    }
    const a = vertices.get(u)!,
      b = vertices.get(v)!;
    return Math.atan2(b.y - a.y, b.x - a.x);
  };
  for (const [id, ns] of neighbors) ns.sort((a, b) => leave(id, a) - leave(id, b));
  /** Room outline: corners plus the interior points of curved edges. */
  const outline = (ids: string[]) =>
    ids.flatMap((u, i) => {
      const v = ids[(i + 1) % ids.length],
        w = curved.get(`${u}|${v}`),
        corner = vertices.get(u)!;
      if (!w) return [corner];
      const line = wallPolyline(d, w).slice(1, -1);
      return [corner, ...(w.a === u ? line : line.reverse())];
    });
  const visited = new Set<string>(),
    rooms: Room[] = [];
  for (const [a, ns] of neighbors)
    for (const b of ns) {
      if (visited.has(`${a}|${b}`)) continue;
      let u = a,
        v = b;
      const ids: string[] = [];
      let closed = false;
      for (let k = 0; k < d.walls.length * 8 + 8; k++) {
        const key = `${u}|${v}`;
        if (visited.has(key)) break;
        visited.add(key);
        ids.push(u);
        const next = neighbors.get(v)!;
        const n = next[(next.indexOf(u) - 1 + next.length) % next.length];
        u = v;
        v = n;
        if (u === a && v === b) {
          closed = true;
          break;
        }
      }
      // A dangling wall is walked out and back; it is not a room boundary.
      let simplified = true;
      while (simplified && ids.length > 2) {
        simplified = false;
        for (let i = 0; i < ids.length; i++)
          if (
            ids[(i - 1 + ids.length) % ids.length] === ids[(i + 1) % ids.length]
          ) {
            if (i === ids.length - 1) {
              ids.splice(i, 1);
              ids.splice(0, 1);
            } else ids.splice(i, 2);
            simplified = true;
            break;
          }
      }
      const points = outline(ids);
      const area = polygonArea(points);
      if (closed && area > 1e-5 && new Set(ids).size === ids.length) {
        const id = [...ids].sort().join(":");
        rooms.push({
          id,
          vertexIds: ids,
          points,
          area,
          name: d.roomNames[id] || `Space ${rooms.length + 1}`,
        });
      }
    }
  return rooms;
}
export function furnitureSize(f: Furniture) {
  const c = allCatalog().find((c) => c.id === f.catalogId);
  return {
    width: f.width ?? c?.width ?? 1,
    depth: f.depth ?? c?.depth ?? 1,
    height: f.height ?? c?.height ?? 1,
  };
}
/** Vertical extent of an item: wall-hung items start above the floor. */
export function furnitureSpan(f: Furniture) {
  const c = allCatalog().find((c) => c.id === f.catalogId),
    { height } = furnitureSize(f),
    mount = c && "mount" in c ? c.mount ?? 0 : 0,
    // Exact catalog value unless resized (avoids 0.19999... from scaling).
    bottom = !mount ? 0 : height === c!.height ? mount : (mount * height) / c!.height;
  return { bottom, top: height };
}
export function footprint(f: Furniture, pad = 0): Vec2[] {
  const { width, depth } = furnitureSize(f),
    a = (f.rotation * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return [
    [-width / 2 - pad, -depth / 2 - pad],
    [width / 2 + pad, -depth / 2 - pad],
    [width / 2 + pad, depth / 2 + pad],
    [-width / 2 - pad, depth / 2 + pad],
  ].map(([x, y]) => ({ x: f.x + x * c - y * s, y: f.y + x * s + y * c }));
}
export function wallFootprint(d: Design, w: Wall, pad = 0): Vec2[] {
  const [a, b] = wallPoints(d, w),
    l = distance(a, b),
    dx = ((b.y - a.y) / l) * (w.thickness / 2 + pad),
    dy = (-(b.x - a.x) / l) * (w.thickness / 2 + pad);
  return [
    { x: a.x + dx, y: a.y + dy },
    { x: b.x + dx, y: b.y + dy },
    { x: b.x - dx, y: b.y - dy },
    { x: a.x - dx, y: a.y - dy },
  ];
}
export function overlapDepth(a: Vec2[], b: Vec2[]) {
  let depth = Infinity;
  for (const p of [a, b])
    for (let i = 0; i < p.length; i++) {
      const v = p[i],
        n = p[(i + 1) % p.length],
        l = distance(v, n),
        ax = -(n.y - v.y) / l,
        ay = (n.x - v.x) / l;
      const aa = a.map((p) => p.x * ax + p.y * ay),
        bb = b.map((p) => p.x * ax + p.y * ay),
        o =
          Math.min(Math.max(...aa), Math.max(...bb)) -
          Math.max(Math.min(...aa), Math.min(...bb));
      if (o < 0) return o;
      depth = Math.min(depth, o);
    }
  return depth;
}
export function openingPose(d: Design, o: Opening) {
  const w = d.walls.find((w) => w.id === o.wallId)!,
    p = wallPointAt(d, w, o.offset);
  // On a curved wall, frames and leaves span the chord of the opening.
  const e = wallArc(d, w) ? wallPointAt(d, w, o.offset + o.width) : null,
    l = e ? distance(p, e) : 1,
    ux = e ? (e.x - p.x) / l : p.ux,
    uy = e ? (e.y - p.y) / l : p.uy;
  return { x: p.x, y: p.y, ux, uy, rotation: Math.atan2(uy, ux) };
}
/* ---------- Doors ----------
 * In a door's local frame x runs along the wall from the opening's start and
 * y points to the side the door swings into. These helpers describe every
 * style once for the plan, 3D, clearance checks and walking. */
export const doorStyle = (o: Opening): DoorStyle =>
  DOOR_STYLES.includes(o.style as DoorStyle) ? (o.style as DoorStyle) : "single";
/** Sliding or garage door: open fraction 0..1 (angle 90 = fully open). */
export const slideOpen = (o: Opening) => Math.min(1, Math.max(0, o.angle / 90));
/** Swinging leaves as hinge -> tip segments (none for a sliding door). */
export function doorLeaves(o: Opening): { hinge: Vec2; tip: Vec2 }[] {
  const a = (o.angle * Math.PI) / 180,
    w = o.width;
  switch (doorStyle(o)) {
    case "sliding":
    case "garage":
      return [];
    case "double":
      return [
        { hinge: { x: 0, y: 0 }, tip: { x: (Math.cos(a) * w) / 2, y: (Math.sin(a) * w) / 2 } },
        { hinge: { x: w, y: 0 }, tip: { x: w - (Math.cos(a) * w) / 2, y: (Math.sin(a) * w) / 2 } },
      ];
    default:
      return [{ hinge: { x: 0, y: 0 }, tip: { x: Math.cos(a) * w, y: Math.sin(a) * w } }];
  }
}
/** Local frame -> plan coordinates for an opening. */
export function doorToPlan(d: Design, o: Opening) {
  const p = openingPose(d, o);
  return (q: Vec2): Vec2 => ({
    x: p.x + p.ux * q.x - p.uy * q.y,
    y: p.y + p.uy * q.x + p.ux * q.y,
  });
}
/** Swing clearance: one quarter circle per leaf (none when sliding). */
export function doorRegions(d: Design, o: Opening): Vec2[][] {
  const toPlan = doorToPlan(d, o),
    sector = (c: Vec2, r: number, from: number) =>
      [c, ...Array.from({ length: 17 }, (_, i) => {
        const a = from + ((Math.PI / 2) * i) / 16;
        return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
      })].map(toPlan);
  switch (doorStyle(o)) {
    case "sliding":
    case "garage": // rises overhead: no floor clearance needed
      return [];
    case "double":
      return [sector({ x: 0, y: 0 }, o.width / 2, 0), sector({ x: o.width, y: 0 }, o.width / 2, Math.PI / 2)];
    default:
      return [sector({ x: 0, y: 0 }, o.width, 0)];
  }
}
/** The free stretch of the opening (along the wall, local x) for walking. */
export function doorClear(o: Opening): [number, number] | null {
  if (doorStyle(o) === "sliding") {
    const f = slideOpen(o);
    return f > 0 ? [o.width * (1 - f), o.width] : null;
  }
  // A garage door is passable once it has risen above head height.
  if (doorStyle(o) === "garage")
    return o.height * slideOpen(o) >= 1.9 ? [0, o.width] : null;
  return o.angle >= 55 ? [0, o.width] : null;
}
/** Which side of its wall (local +y = 1, -y = -1) a garage door opens to:
 * the side with a room, so the overhead run is inside. */
export function garageSide(d: Design, o: Opening): 1 | -1 {
  const p = doorToPlan(d, o)({ x: o.width / 2, y: 0.6 }),
    q = doorToPlan(d, o)({ x: o.width / 2, y: -0.6 }),
    rooms = detectRooms(d),
    inside = (v: Vec2) => rooms.some((r) => pointInside(v, r.points));
  return inside(p) || !inside(q) ? 1 : -1;
}
export type Warning = {
  ids: string[];
  kind: "overlap" | "clearance" | "contact";
  message: string;
};
export function collisionWarnings(d: Design): Warning[] {
  const out: Warning[] = [];
  const fs = d.furniture.filter(
    (f) => furnitureSize(f).height > 0.06 && !isPerson(f.catalogId),
  );
  const name = (f: Furniture) =>
    allCatalog().find((c) => c.id === f.catalogId)?.name ?? "Custom object";
  for (let i = 0; i < fs.length; i++) {
    const f = fs[i],
      poly = footprint(f);
    for (const w of d.walls) {
      const n = Math.max(
        ...wallPieces(d, w, 0.005).map((piece) => overlapDepth(poly, piece)),
      );
      if (n >= 0)
        out.push({
          ids: [f.id, w.id],
          kind: n < 0.015 ? "contact" : "overlap",
          message: `${name(f)} ${n < 0.015 ? "touches" : "intersects"} a wall`,
        });
    }
    for (let j = i + 1; j < fs.length; j++) {
      const g = fs[j],
        a = furnitureSpan(f),
        b = furnitureSpan(g);
      if (isRailing(f.catalogId) && isRailing(g.catalogId)) continue; // corners
      // A wall cabinet above a counter is not a clash: heights must overlap.
      if (a.top <= b.bottom + 0.005 || b.top <= a.bottom + 0.005) continue;
      const n = overlapDepth(poly, footprint(g));
      if (n >= -0.005)
        out.push({
          ids: [f.id, g.id],
          kind: n <= 0.005 ? "contact" : "overlap",
          message: `${name(f)} ${n <= 0.005 ? "touches" : "overlaps"} ${name(g)}`,
        });
    }
    for (const o of d.openings.filter((o) => o.type === "door"))
      if (doorRegions(d, o).some((region) => overlapDepth(poly, region) > 0))
        out.push({
          ids: [f.id, o.id],
          kind: "clearance",
          message: `${name(f)} obstructs door swing / clearance`,
        });
  }
  return out;
}
function properIntersection(a: Vec2, b: Vec2, c: Vec2, d: Vec2) {
  return (
    cross(a, b, c) * cross(a, b, d) < -1e-10 &&
    cross(c, d, a) * cross(c, d, b) < -1e-10
  );
}
export function validateDesign(d: Design): string[] {
  if (d.levels) {
    if (d.levels.length + 1 > MAX_FLOORS) return [`Limit: ${MAX_FLOORS} floors.`];
    if (new Set(d.levels.map((l) => l.id)).size !== d.levels.length)
      return ["Floor IDs must be unique."];
    for (const l of d.levels) {
      const e = validateDesign(levelView(d, l.id));
      if (e.length) return e.map((m) => `${l.name}: ${m}`);
    }
  }
  const errors: string[] = [];
  const finite = (...v: number[]) => v.every(Number.isFinite);
  if (
    d.dimensions !== undefined &&
    (!Array.isArray(d.dimensions) ||
      d.dimensions.length > 300 ||
      !d.dimensions.every(
        (m) =>
          m &&
          typeof m.id === "string" &&
          /^[A-Za-z0-9:_-]+$/.test(m.id) &&
          m.a &&
          m.b &&
          finite(m.a.x, m.a.y, m.b.x, m.b.y) &&
          [m.a.x, m.a.y, m.b.x, m.b.y].every((v) => Math.abs(v) <= 50) &&
          distance(m.a, m.b) >= 0.05,
      ))
  )
    return ["Dimension lines need valid points, at least 0.05 m apart (limit 300)."];
  if (
    d.sections !== undefined &&
    (!Array.isArray(d.sections) ||
      d.sections.length > 50 ||
      !d.sections.every(
        (s) =>
          s &&
          typeof s.id === "string" &&
          /^[A-Za-z0-9:_-]+$/.test(s.id) &&
          s.a &&
          s.b &&
          finite(s.a.x, s.a.y, s.b.x, s.b.y) &&
          [s.a.x, s.a.y, s.b.x, s.b.y].every((v) => Math.abs(v) <= 50) &&
          distance(s.a, s.b) >= 0.1,
      ))
  )
    return ["Section lines need valid endpoints, at least 0.1 m apart (limit 50)."];
  const all = [
    ...(d.dimensions ?? []),
    ...(d.sections ?? []),
    ...d.vertices,
    ...d.walls,
    ...d.openings,
    ...d.furniture,
    ...d.lights,
    ...d.savedViews,
  ];
  if (new Set(all.map((x) => x.id)).size !== all.length)
    errors.push("Entity IDs must be unique within a design.");
  if (
    d.vertices.length > 400 ||
    d.walls.length > 200 ||
    d.furniture.length > 500 ||
    d.lights.length > 40
  )
    errors.push("Limit: 200 walls, 400 vertices, 500 furnishings, 40 lights.");
  for (const v of d.vertices)
    if (!finite(v.x, v.y) || Math.abs(v.x) > 50 || Math.abs(v.y) > 50)
      errors.push("Coordinates must be finite and within -50 to 50 meters.");
  for (let i = 0; i < d.vertices.length; i++)
    for (let j = i + 1; j < d.vertices.length; j++)
      if (distance(d.vertices[i], d.vertices[j]) < 1e-7)
        errors.push("Coincident endpoints must share a single vertex ID.");
  if (
    d.vertices.length &&
    (Math.max(...d.vertices.map((v) => v.x)) -
      Math.min(...d.vertices.map((v) => v.x)) >
      50 ||
      Math.max(...d.vertices.map((v) => v.y)) -
        Math.min(...d.vertices.map((v) => v.y)) >
        50)
  )
    errors.push("Plan extents cannot exceed 50 by 50 meters.");
  for (const w of d.walls) {
    const [a, b] = wallPoints(d, w);
    if (!a || !b) {
      errors.push("Wall has a missing endpoint reference.");
      continue;
    }
    if (distance(a, b) < 0.1) errors.push("Wall must be at least 0.10 m long.");
    if (
      w.bulge !== undefined &&
      (!finite(w.bulge) || Math.abs(w.bulge) > distance(a, b) / 2 + 1e-9)
    )
      errors.push(
        "A wall can curve at most into a half circle (curve up to half its straight length).",
      );
    if (
      !finite(w.thickness, w.height) ||
      w.thickness < 0.06 ||
      w.thickness > 0.8 ||
      w.height < 0.3 ||
      w.height > 6
    )
      errors.push(
        "Walls require thickness 0.06-0.80 m and height 0.30-6.00 m.",
      );
    if (!isMaterial(w.material)) errors.push("Unknown wall material.");
  }
  if (errors.length) return errors;
  const lines = d.walls.map((w) => wallPolyline(d, w));
  for (let i = 0; i < d.walls.length; i++)
    for (let j = i + 1; j < d.walls.length; j++) {
      const [a, b] = wallPoints(d, d.walls[i]),
        [c, e] = wallPoints(d, d.walls[j]);
      const curvedPair = lines[i].length > 2 || lines[j].length > 2;
      if (
        curvedPair &&
        [d.walls[i].a, d.walls[i].b].sort().join() ===
          [d.walls[j].a, d.walls[j].b].sort().join()
      )
        errors.push("Two walls cannot share both ends. Split one of them first.");
      if (
        lines[i].some(
          (p, k) =>
            k > 0 &&
            lines[j].some(
              (q, m) =>
                m > 0 &&
                properIntersection(lines[i][k - 1], p, lines[j][m - 1], q),
            ),
        )
      )
        errors.push(
          "Walls cross without a junction. End a wall at the intersection to create a T-junction.",
        );
      if (
        !curvedPair &&
        Math.abs(cross(a, b, c)) < 1e-7 &&
        Math.abs(cross(a, b, e)) < 1e-7
      ) {
        const l = distance(a, b),
          u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l },
          t = [
            (c.x - a.x) * u.x + (c.y - a.y) * u.y,
            (e.x - a.x) * u.x + (e.y - a.y) * u.y,
          ].sort((a, b) => a - b);
        if (Math.min(l, t[1]) - Math.max(0, t[0]) > 1e-6)
          errors.push(
            "Collinear walls overlap. Use a shared endpoint instead.",
          );
      }
    }
  const rooms = detectRooms(d);
  const parents = new Map<string, string>(),
    edges = new Set<string>();
  const root = (id: string): string => {
    const p = parents.get(id);
    if (!p) {
      parents.set(id, id);
      return id;
    }
    return p === id ? id : root(p);
  };
  for (const w of d.walls) {
    const vs = wallNodes(d, w);
    for (let i = 0; i < vs.length - 1; i++) {
      const u = vs[i].id,
        v = vs[i + 1].id;
      edges.add([u, v].sort().join("|"));
      parents.set(root(u), root(v));
    }
  }
  const components = new Set([...parents.keys()].map(root)).size;
  if (edges.size - parents.size + components > rooms.length)
    errors.push(
      "A room boundary is degenerate or contains an unsupported interior loop. Remove the inner loop or connect partitions to form simple rooms.",
    );
  for (let i = 0; i < rooms.length; i++)
    for (let j = 0; j < rooms.length; j++)
      if (
        i !== j &&
        rooms[i].points.some(
          (p) =>
            pointInside(p, rooms[j].points) &&
            rooms[j].points.every(
              (a, k) =>
                distance(
                  p,
                  projectPoint(
                    p,
                    a,
                    rooms[j].points[(k + 1) % rooms[j].points.length],
                  ),
                ) > 1e-6,
            ),
        )
      )
        errors.push(
          "Nested disconnected room loops are unsupported. Connect partitions to the outer boundary rather than drawing a room inside a room.",
        );
  for (const o of d.openings) {
    const w = d.walls.find((w) => w.id === o.wallId);
    if (!w) {
      errors.push("Opening has no host wall.");
      continue;
    }
    if (
      !["door", "window"].includes(o.type) ||
      !finite(o.offset, o.width, o.height, o.sill, o.angle) ||
      o.width < 0.3 ||
      o.height < 0.3 ||
      o.offset < 0.05 ||
      o.offset + o.width > wallLength(d, w) - 0.05 + 1e-8 ||
      o.sill < 0 ||
      o.sill + o.height > w.height ||
      o.angle < 0 ||
      o.angle > 110 ||
      (o.type === "door" && o.sill !== 0) ||
      (o.style !== undefined &&
        !(o.type === "door"
          ? DOOR_STYLES.includes(o.style as DoorStyle)
          : WINDOW_STYLES.includes(o.style as WindowStyle)))
    )
      errors.push(
        "Opening does not fit its host. Keep 0.05 m at each end, valid elevation, and a 0-110 degree door angle. Move or resize the opening first.",
      );
    for (const other of d.openings)
      if (
        other.id !== o.id &&
        other.wallId === o.wallId &&
        Math.min(o.offset + o.width, other.offset + other.width) -
          Math.max(o.offset, other.offset) >
          -0.05
      )
        errors.push(
          "Openings overlap or have less than 0.05 m between them. Relocate an opening first.",
        );
  }
  for (const f of d.furniture) {
    if (!allCatalog().some((c) => c.id === f.catalogId)) {
      errors.push("Unknown catalog item.");
      continue;
    }
    const s = furnitureSize(f);
    if (
      !finite(f.x, f.y, f.rotation, s.width, s.depth, s.height) ||
      Math.abs(f.x) > 50 ||
      Math.abs(f.y) > 50 ||
      // 2 cm minimum: mirrors, artwork and blinds are thin wall pieces.
      s.width < 0.02 ||
      s.depth < 0.02 ||
      s.height < 0.005 ||
      s.width > 10 ||
      s.depth > 10 ||
      s.height > 6
    )
      errors.push(
        "Furniture dimensions/coordinates are outside supported ranges.",
      );
    if (f.color !== undefined && !/^#[0-9a-f]{6}$/i.test(f.color))
      errors.push("Furniture colour must be a hex colour like #4f6b7a.");
    if (
      f.unitPrice !== undefined &&
      (!Number.isSafeInteger(f.unitPrice) ||
        f.unitPrice < 0 ||
        f.unitPrice > 100000000)
    )
      errors.push(
        "Item prices must be nonnegative integer cents below $1 million.",
      );
  }
  for (const l of d.lights)
    if (
      !finite(l.x, l.y, l.height, l.intensity) ||
      Math.abs(l.x) > 50 ||
      Math.abs(l.y) > 50 ||
      l.height < 0.3 ||
      l.height > 6 ||
      l.intensity < 0 ||
      l.intensity > 200 ||
      (l.kind !== undefined && !LIGHT_KINDS.includes(l.kind)) ||
      !/^#[0-9a-f]{6}$/i.test(l.color)
    )
      errors.push(
        "Light requires valid coordinates, height, intensity 0-200 and a hex color.",
      );
  if (
    !isMaterial(d.floorMaterial) ||
    !isMaterial(d.wallMaterial) ||
    Object.values(d.roomFloors ?? {}).some((id) => !isMaterial(id))
  )
    errors.push("Unknown finish material.");
  for (const v of Object.values(d.rates))
    if (!Number.isSafeInteger(v) || v < 0 || v > 100000000)
      errors.push("Rates must be nonnegative integer cents below $1 million.");
  if (
    !finite(d.lighting.daylight, d.lighting.interior, d.lighting.exposure) ||
    d.lighting.daylight < 0 ||
    d.lighting.daylight > 3 ||
    d.lighting.interior < 0 ||
    d.lighting.interior > 3 ||
    d.lighting.exposure < 0.1 ||
    d.lighting.exposure > 3 ||
    (d.lighting.sunHour !== undefined &&
      (!finite(d.lighting.sunHour) ||
        d.lighting.sunHour < 5 ||
        d.lighting.sunHour > 21))
  )
    errors.push("Lighting values are outside their supported range.");
  for (const v of d.savedViews)
    if (
      v.position.length !== 3 ||
      v.target.length !== 3 ||
      !finite(...v.position, ...v.target) ||
      [...v.position, ...v.target].some((n) => Math.abs(n) > 200)
    )
      errors.push("Saved camera is invalid.");
  return [...new Set(errors)];
}
export function checked(d: Design) {
  const e = validateDesign(d);
  if (e.length) throw Error(e[0]);
  return d;
}
export function updateWallLength(design: Design, id: string, length: number) {
  const d = clone(design),
    w = d.walls.find((w) => w.id === id)!;
  // Scale the chord (and a curve's bulge) so the wall gets this length
  // while keeping its shape; the end vertex moves along the chord.
  const [a, b] = wallPoints(d, w),
    k = length / wallLength(d, w);
  b.x = a.x + (b.x - a.x) * k;
  b.y = a.y + (b.y - a.y) * k;
  if (w.bulge) w.bulge *= k;
  return checked(d);
}
export function addWall(design: Design, start: Vec2, end: Vec2) {
  const d = clone(design);
  function endpoint(p: Vec2) {
    const existing = d.vertices.find((v) => distance(v, p) < 0.015);
    if (existing) return existing;
    const v = { ...p, id: uid("v") };
    d.vertices.push(v);
    for (const w of [...d.walls]) {
      if (wallArc(d, w)) continue; // no T-junctions on curved walls
      const [a, b] = wallPoints(d, w),
        proj = projectPoint(p, a, b);
      if (distance(p, proj) < 0.015 && proj.t > 0 && proj.t < 1) {
        v.x = proj.x;
        v.y = proj.y;
        const cut = distance(a, v);
        if (
          d.openings.some(
            (o) =>
              o.wallId === w.id &&
              o.offset < cut + 0.05 &&
              o.offset + o.width > cut - 0.05,
          )
        )
          throw Error(
            "Junction would cut an opening. Move the door/window before connecting here.",
          );
        const next = { ...w, id: uid("wall"), a: v.id };
        w.b = v.id;
        d.walls.push(next);
        for (const o of d.openings)
          if (o.wallId === w.id && o.offset > cut) {
            o.wallId = next.id;
            o.offset -= cut;
          }
      }
    }
    return v;
  }
  const a = endpoint(start),
    b = endpoint(end);
  d.walls.push({
    id: uid("wall"),
    a: a.id,
    b: b.id,
    thickness: 0.18,
    height: 3,
    material: d.wallMaterial,
  });
  return checked(d);
}
export function deleteEntities(design: Design, ids: string[]) {
  const d = clone(design);
  d.walls = d.walls.filter((w) => !ids.includes(w.id));
  d.openings = d.openings.filter(
    (o) => !ids.includes(o.id) && d.walls.some((w) => w.id === o.wallId),
  );
  d.furniture = d.furniture.filter((f) => !ids.includes(f.id));
  d.lights = d.lights.filter((l) => !ids.includes(l.id));
  if (d.dimensions) d.dimensions = d.dimensions.filter((m) => !ids.includes(m.id));
  if (d.sections) d.sections = d.sections.filter((s) => !ids.includes(s.id));
  d.vertices = d.vertices.filter((v) =>
    d.walls.some((w) => w.a === v.id || w.b === v.id),
  );
  return d;
}
export function duplicateEntities(design: Design, ids: string[]) {
  const d = clone(design);
  for (const f of design.furniture.filter((f) => ids.includes(f.id)))
    d.furniture.push({ ...f, id: uid("f"), x: f.x + 0.5, y: f.y + 0.5 });
  for (const l of design.lights.filter((l) => ids.includes(l.id)))
    d.lights.push({ ...l, id: uid("light"), x: l.x + 0.5, y: l.y + 0.5 });
  for (const m of (design.dimensions ?? []).filter((m) => ids.includes(m.id)))
    (d.dimensions ??= []).push({
      id: uid("dim"),
      a: { x: m.a.x + 0.5, y: m.a.y + 0.5 },
      b: { x: m.b.x + 0.5, y: m.b.y + 0.5 },
    });
  for (const s of (design.sections ?? []).filter((s) => ids.includes(s.id)))
    (d.sections ??= []).push({
      id: uid("sec"),
      a: { x: s.a.x + 0.5, y: s.a.y + 0.5 },
      b: { x: s.b.x + 0.5, y: s.b.y + 0.5 },
      ...(s.name ? { name: s.name } : {}),
    });
  for (const o of design.openings.filter(
    (o) => ids.includes(o.id) && !ids.includes(o.wallId),
  ))
    d.openings.push({
      ...o,
      id: uid("opening"),
      offset: o.offset + o.width + 0.1,
    });
  const map = new Map<string, string>();
  for (const w of design.walls.filter((w) => ids.includes(w.id))) {
    for (const v of wallPoints(design, w))
      if (!map.has(v.id)) {
        const id = uid("v");
        map.set(v.id, id);
        d.vertices.push({ ...v, id, x: v.x + 0.5, y: v.y + 0.5 });
      }
    const id = uid("wall");
    d.walls.push({ ...w, id, a: map.get(w.a)!, b: map.get(w.b)! });
    for (const o of design.openings.filter((o) => o.wallId === w.id))
      d.openings.push({ ...o, id: uid("opening"), wallId: id });
  }
  return checked(d);
}
export function getWallSegments(d: Design, w: Wall) {
  const l = wallLength(d, w),
    ops = d.openings
      .filter((o) => o.wallId === w.id)
      .sort((a, b) => a.offset - b.offset),
    out: { start: number; end: number; bottom: number; top: number }[] = [];
  let x = 0;
  for (const o of ops) {
    if (o.offset > x)
      out.push({ start: x, end: o.offset, bottom: 0, top: w.height });
    if (o.sill > 0)
      out.push({
        start: o.offset,
        end: o.offset + o.width,
        bottom: 0,
        top: o.sill,
      });
    if (o.sill + o.height < w.height)
      out.push({
        start: o.offset,
        end: o.offset + o.width,
        bottom: o.sill + o.height,
        top: w.height,
      });
    x = o.offset + o.width;
  }
  if (x < l) out.push({ start: x, end: l, bottom: 0, top: w.height });
  return out;
}
// Union horizontal wall strips into non-overlapping solids. Openings carve the
// complete thickness; unioning each height band also resolves corners and T joins.
/** Wall solids as horizontal layers. `cutaway` lowers the front/right outer
 * walls to a plinth; `cap` cuts every wall to that height. */
export function wallLayers(d: Design, cutaway = false, cap?: number) {
  const front = Math.max(0, ...d.vertices.map((v) => v.y)),
    right = Math.max(0, ...d.vertices.map((v) => v.x));
  const slabs = d.walls
    .flatMap((w) =>
      getWallSegments(d, w).map((s) => ({
        ...s,
        w,
        top:
          cap !== undefined
            ? Math.min(s.top, cap)
            : cutaway &&
          (wallPoints(d, w).every((p) => Math.abs(p.y - front) < 0.01) ||
            wallPoints(d, w).every((p) => Math.abs(p.x - right) < 0.01))
            ? Math.min(s.top, 0.16)
            : s.top,
      })),
    )
    .filter((s) => s.top > s.bottom);
  const levels = [...new Set(slabs.flatMap((s) => [s.bottom, s.top]))].sort(
    (a, b) => a - b,
  );
  const out: {
    bottom: number;
    top: number;
    polygons: polygonClipping.MultiPolygon;
  }[] = [];
  for (let i = 0; i < levels.length - 1; i++) {
    const bottom = levels[i],
      top = levels[i + 1],
      mid = (bottom + top) / 2;
    const rings = slabs
      .filter((s) => s.bottom < mid && s.top > mid)
      .map((s) => {
        const ring = wallBand(d, s.w, s.start, s.end, s.w.thickness / 2).map(
          (q): [number, number] => [q.x, q.y],
        );
        return [[...ring, ring[0]]] as polygonClipping.Polygon;
      });
    if (rings.length)
      out.push({
        bottom,
        top,
        polygons: polygonClipping.union(rings[0], ...rings.slice(1)),
      });
  }
  return out;
}
function pointSegmentDistance(p: Vec2, a: Vec2, b: Vec2) {
  return distance(p, projectPoint(p, a, b));
}
export function canOccupy(d: Design, p: Vec2, radius = 0.18) {
  for (const w of d.walls) {
    const { t, dist } = wallProject(d, w, p);
    if (dist >= w.thickness / 2 + radius) continue;
    const portal = d.openings.find(
      (o) =>
        o.wallId === w.id &&
        o.type === "door" &&
        o.sill === 0 &&
        o.height > 1.9 &&
        !!doorClear(o) &&
        t > o.offset + doorClear(o)![0] + radius &&
        t < o.offset + doorClear(o)![1] - radius,
    );
    if (!portal) return false;
  }
  for (const o of d.openings.filter((o) => o.type === "door")) {
    const toPlan = doorToPlan(d, o),
      parts = doorLeaves(o).map((l) => [toPlan(l.hinge), toPlan(l.tip)]);
    if (doorStyle(o) === "sliding") {
      const shut = o.width * (1 - slideOpen(o));
      if (shut > 0) parts.push([toPlan({ x: 0, y: 0 }), toPlan({ x: shut, y: 0 })]);
    }
    for (const [a, b] of parts)
      if (pointSegmentDistance(p, a, b) < radius + 0.022) return false;
  }
  for (const f of d.furniture) {
    const s = furnitureSize(f);
    // Staircases are walkable; canWalk limits where you can get on/off.
    if (
      s.height < 0.06 ||
      isStair(f.catalogId) ||
      isPerson(f.catalogId) ||
      furnitureSpan(f).bottom > 2 // hung above head height
    )
      continue;
    const a = (-f.rotation * Math.PI) / 180,
      dx = p.x - f.x,
      dy = p.y - f.y,
      x = dx * Math.cos(a) - dy * Math.sin(a),
      y = dx * Math.sin(a) + dy * Math.cos(a);
    if (
      Math.hypot(
        Math.max(0, Math.abs(x) - s.width / 2),
        Math.max(0, Math.abs(y) - s.depth / 2),
      ) < radius
    )
      return false;
  }
  return true;
}
/** Where a point is on a staircase: `u` runs 0 at the bottom step to 1 at
 * the top (toward the plan's UP arrow); `rise` is the height there. */
export function stairAt(d: Design, p: Vec2) {
  for (const f of d.furniture) {
    const kind = stairKind(f.catalogId);
    if (!kind) continue;
    const s = furnitureSize(f),
      a = (-f.rotation * Math.PI) / 180,
      dx = p.x - f.x,
      dy = p.y - f.y,
      x = dx * Math.cos(a) - dy * Math.sin(a),
      y = dx * Math.sin(a) + dy * Math.cos(a),
      u = stairHeightAt(kind, s.width, s.depth, { x, y });
    if (u !== null) return { id: f.id, u, rise: u * s.height, height: s.height };
  }
  return null;
}
/** A flight may only be entered or left at its bottom end (or, from the
 * floor above, at its top end); its sides are a drop. */
export const STAIR_ENTRY = 0.25;
export function canWalk(
  d: Design,
  from: Vec2,
  to: Vec2,
  radius = 0.18,
  /** The floor below, whose stairs arrive through openings in this one. */
  below?: Design,
) {
  const n = Math.max(1, Math.ceil(distance(from, to) / 0.05));
  let prev = from;
  for (let i = 1; i <= n; i++) {
    const p = {
      x: from.x + ((to.x - from.x) * i) / n,
      y: from.y + ((to.y - from.y) * i) / n,
    };
    const was = stairAt(d, prev),
      is = stairAt(d, p);
    if (!!was !== !!is && (was ?? is)!.u > STAIR_ENTRY) return false;
    // No jumping across a spiral's seam (top landing next to the first step).
    if (was && is && Math.abs(was.u - is.u) > 0.3) return false;
    if (below) {
      const wasDown = stairAt(below, prev),
        isDown = stairAt(below, p);
      // Only restrict below-stair boundaries when in stair context (on this
      // floor's stair, or already inside the below stair). Free walking near
      // the opening on the floor above must not be blocked.
      if (was || is || wasDown || isDown) {
        if (!!wasDown !== !!isDown && (wasDown ?? isDown)!.u < 1 - STAIR_ENTRY)
          return false;
        if (wasDown && isDown && Math.abs(wasDown.u - isDown.u) > 0.3) return false;
      }
    }
    if (!canOccupy(d, p, radius)) return false;
    prev = p;
  }
  return true;
}
export function quantities(d: Design) {
  const rooms = detectRooms(d),
    floorArea = rooms.reduce((s, r) => s + r.area, 0),
    wallArea =
      d.walls.reduce((s, w) => s + wallLength(d, w) * w.height * 2, 0) -
      d.openings.reduce((s, o) => s + o.width * o.height * 2, 0);
  const schedule: {
    key: string;
    catalogId: string;
    name: string;
    quantity: number;
    width: number;
    depth: number;
    height: number;
    unitPrice: number;
    total: number;
  }[] = [];
  const bought = d.furniture.filter((f) => !isUncosted(f.catalogId));
  for (const f of bought) {
    const c = allCatalog().find((c) => c.id === f.catalogId),
      size = furnitureSize(f),
      unitPrice = f.unitPrice ?? c?.price ?? 0,
      key = JSON.stringify([f.catalogId, size, unitPrice]);
    const row = schedule.find((r) => r.key === key);
    if (row) {
      row.quantity++;
      row.total += unitPrice;
    } else
      schedule.push({
        key,
        catalogId: f.catalogId,
        name: c?.name ?? f.catalogId,
        quantity: 1,
        ...size,
        unitPrice,
        total: unitPrice,
      });
  }
  // Rooms with their own floor finish are priced at that finish's sample
  // rate; every other room uses the editable default floor rate.
  const roomFloors = rooms
      .filter((r) => d.roomFloors?.[r.id])
      .map((r) => {
        const materialId = d.roomFloors![r.id],
          m = [...MATERIALS, ...CUSTOM_MATERIALS].find(
            (m) => m.id === materialId,
          );
        return {
          roomId: r.id,
          room: r.name,
          materialId,
          material: m?.name ?? materialId,
          area: r.area,
          rate: m?.price ?? d.rates.floor,
        };
      }),
    defaultFloorArea =
      floorArea - roomFloors.reduce((s, r) => s + r.area, 0);
  const doors = d.openings.filter((o) => o.type === "door").length,
    windows = d.openings.length - doors,
    furniture = schedule.reduce((s, r) => s + r.total, 0),
    // One rounding for the whole floor category, as before.
    floor = Math.round(
      defaultFloorArea * d.rates.floor +
        roomFloors.reduce((s, r) => s + r.area * r.rate, 0),
    ),
    wall = Math.round(wallArea * d.rates.wall),
    openings = doors * d.rates.door + windows * d.rates.window;
  return {
    floorArea,
    defaultFloorArea,
    roomFloors,
    wallArea,
    doors,
    windows,
    furnitureCount: bought.length,
    furniture,
    floor,
    wall,
    openings,
    total: furniture + floor + wall + openings,
    schedule,
  };
}
/** Quantities for every floor of a design. A single-floor design returns
 * exactly quantities(d); with floors, each floor is costed on its own
 * (rounded per category per floor) and the results are added. */
export function designQuantities(d: Design) {
  const ids = levelIds(d);
  if (ids.length === 1) return quantities(levelView(d, GROUND));
  const per = ids.map((id) => ({
    name: levelName(d, id),
    q: quantities(levelView(d, id)),
  }));
  const sum = (k: "floorArea" | "defaultFloorArea" | "wallArea" | "doors" | "windows" | "furnitureCount" | "furniture" | "floor" | "wall" | "openings" | "total") =>
    per.reduce((s, p) => s + p.q[k], 0);
  const schedule: ReturnType<typeof quantities>["schedule"] = [];
  for (const { q } of per)
    for (const r of q.schedule) {
      const row = schedule.find((s) => s.key === r.key);
      if (row) {
        row.quantity += r.quantity;
        row.total += r.total;
      } else schedule.push({ ...r });
    }
  return {
    floorArea: sum("floorArea"),
    defaultFloorArea: sum("defaultFloorArea"),
    roomFloors: per.flatMap(({ name, q }) =>
      q.roomFloors.map((r) => ({ ...r, room: `${name} / ${r.room}` })),
    ),
    wallArea: sum("wallArea"),
    doors: sum("doors"),
    windows: sum("windows"),
    furnitureCount: sum("furnitureCount"),
    furniture: sum("furniture"),
    floor: sum("floor"),
    wall: sum("wall"),
    openings: sum("openings"),
    total: sum("total"),
    schedule,
  };
}
/** Door symbol for the SVG export, in the opening's local frame. */
function doorSVG(o: Opening, side: 1 | -1 = 1) {
  const w = o.width,
    style = doorStyle(o),
    stroke = `fill="none" stroke="#799079" stroke-width=".025"`;
  if (style === "sliding") {
    const shift = w * slideOpen(o);
    return `<line x1="${-shift}" y1=".14" x2="${w - shift}" y2=".14" stroke="#799079" stroke-width=".05"/><line x1="${-w}" y1=".2" x2="${w}" y2=".2" stroke="#799079" stroke-width=".01" stroke-dasharray=".05 .04"/>`;
  }
  if (style === "garage") {
    const run = o.height * slideOpen(o),
      s = side;
    return `<line x1="0" y1="${0.14 * s}" x2="${w}" y2="${0.14 * s}" stroke="#799079" stroke-width=".04"/>${run > 0 ? `<rect x="0" y="${s > 0 ? 0.14 : -0.14 - run}" width="${w}" height="${run}" fill="none" stroke="#799079" stroke-width=".012" stroke-dasharray=".08 .05"/>` : ""}`;
  }
  if (style === "double") {
    const r = w / 2;
    return `<path d="M0 0 L0 ${r} M${r} 0 A${r} ${r} 0 0 1 0 ${r} M${w} 0 L${w} ${r} M${r} 0 A${r} ${r} 0 0 0 ${w} ${r}" ${stroke}/>`;
  }
  return `<path d="M0 0 L0 ${w} M${w} 0 A${w} ${w} 0 0 1 0 ${w}" ${stroke}/>`;
}
/** A dimension line with end ticks and its length, for the SVG export. */
function dimensionSVG(m: Dimension) {
  const { a, b } = m,
    l = distance(a, b),
    nx = ((b.y - a.y) / l) * 0.1,
    ny = (-(b.x - a.x) / l) * 0.1,
    deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
    up = deg >= 90 || deg < -90 ? deg + 180 : deg,
    mx = (a.x + b.x) / 2 + nx * 1.4,
    my = (a.y + b.y) / 2 + ny * 1.4,
    st = `stroke="#b5562f" stroke-width=".015"`;
  return `<g data-id="${m.id}" data-length-m="${l}"><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" ${st}/>${[a, b].map((q) => `<line x1="${q.x - nx}" y1="${q.y - ny}" x2="${q.x + nx}" y2="${q.y + ny}" ${st}/>`).join("")}<text x="${mx}" y="${my}" font-size=".16" text-anchor="middle" dominant-baseline="middle" fill="#b5562f" transform="rotate(${up} ${mx} ${my})" paint-order="stroke" stroke="#faf9f5" stroke-width=".05">${dimensionLabel(l)}</text></g>`;
}
/** "4.20 m" — dimension lines show centimetres. */
export const dimensionLabel = (l: number) => `${l.toFixed(2)} m`;
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export function exportSVG(d: Design) {
  const rooms = detectRooms(d),
    vs = d.vertices.length
      ? d.vertices
      : [
          { x: 0, y: 0 },
          { x: 10, y: 8 },
        ],
    minX = Math.min(...vs.map((v) => v.x)) - 1,
    minY = Math.min(...vs.map((v) => v.y)) - 1,
    width = Math.max(...vs.map((v) => v.x)) - minX + 1,
    height = Math.max(...vs.map((v) => v.y)) - minY + 1;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${width * 100}mm" height="${height * 100}mm"><title>${esc(d.name)} - centerline dimensions in meters, 1:10 at native size</title><rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#faf9f5"/>` +
    rooms
      .map(
        (r) =>
          `<polygon points="${r.points.map((p) => `${p.x},${p.y}`).join(" ")}" fill="#eeece2"/>`,
      )
      .join("") +
    d.walls
      .map((w) => {
        const [a, b] = wallPoints(d, w),
          arc = wallArc(d, w),
          at = arc?.mid ?? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          label = `<text x="${at.x + 0.15}" y="${at.y - 0.2}" font-size=".17">${wallLength(d, w).toFixed(3)} m</text>`;
        return arc
          ? `<path data-id="${w.id}" data-length-m="${wallLength(d, w)}" d="${wallPath(d, w)}" fill="none" stroke="#4c5548" stroke-width="${w.thickness}"/>${label}`
          : `<line data-id="${w.id}" data-length-m="${wallLength(d, w)}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#4c5548" stroke-width="${w.thickness}"/>${label}`;
      })
      .join("") +
    d.openings
      .map((o) => {
        const p = openingPose(d, o),
          rotation = (p.rotation * 180) / Math.PI;
        return `<g data-id="${o.id}" transform="translate(${p.x} ${p.y}) rotate(${rotation})"><rect x="0" y="-.12" width="${o.width}" height=".24" fill="#faf9f5" stroke="#779394" stroke-width=".025"/>${o.type === "door" ? doorSVG(o, doorStyle(o) === "garage" ? garageSide(d, o) : 1) : `<line x1="0" y1="0" x2="${o.width}" y2="0" stroke="#779394" stroke-width=".04"/>`}</g>`;
      })
      .join("") +
    d.furniture
      .map(
        (f) =>
          `<polygon data-id="${f.id}" points="${footprint(f)
            .map((p) => `${p.x},${p.y}`)
            .join(
              " ",
            )}" fill="${f.color ?? allCatalog().find((c) => c.id === f.catalogId)?.color ?? "#b89c75"}" stroke="#66695b" stroke-width=".02"/>`,
      )
      .join("") +
    (d.dimensions ?? []).map((m) => dimensionSVG(m)).join("") +
    // Room labels last, so furniture never hides them.
    rooms
      .map(
        (r) =>
          `<text x="${polygonCentroid(r.points).x}" y="${polygonCentroid(r.points).y}" font-size=".18" text-anchor="middle" paint-order="stroke" stroke="#faf9f5" stroke-width=".06">${esc(r.name)} ${r.area.toFixed(3)} m²</text>`,
      )
      .join("") +
    "</svg>"
  );
}
export function exportCSV(d: Design) {
  const q = designQuantities(d),
    cell = (v: unknown) => `"${String(v).replaceAll('"', '""')}"`;
  const rows: unknown[][] = [
    ["FORMA / " + d.name, "Currency USD; sample prices, not vendor quotes"],
    [
      "Item",
      "Quantity",
      "Width m",
      "Depth m",
      "Height m",
      "Unit USD",
      "Extended USD",
    ],
    ...q.schedule.map((r) => [
      r.name,
      r.quantity,
      r.width,
      r.depth,
      r.height,
      (r.unitPrice / 100).toFixed(2),
      (r.total / 100).toFixed(2),
    ]),
    [],
    ["Finish / opening", "Quantity", "Unit", "Rate USD", "Extended USD"],
    [
      q.roomFloors.length
        ? "Floor finish, default (centerline)"
        : "Floor finish (centerline)",
      q.defaultFloorArea,
      "m2",
      d.rates.floor / 100,
      // Unchanged when there are no room overrides; otherwise each line is
      // shown to the cent and the subtotal row carries the single rounding.
      q.roomFloors.length
        ? Math.round(q.defaultFloorArea * d.rates.floor) / 100
        : q.floor / 100,
    ],
    ...q.roomFloors.map((r) => [
      `Floor finish, ${r.room}: ${r.material} (centerline)`,
      r.area,
      "m2",
      r.rate / 100,
      Math.round(r.area * r.rate) / 100,
    ]),
    ...(q.roomFloors.length ? [["Floor subtotal", "", "", "", q.floor / 100]] : []),
    [
      "Wall finish (both faces, net openings)",
      q.wallArea,
      "m2",
      d.rates.wall / 100,
      q.wall / 100,
    ],
    [
      "Doors",
      q.doors,
      "each",
      d.rates.door / 100,
      (q.doors * d.rates.door) / 100,
    ],
    [
      "Windows",
      q.windows,
      "each",
      d.rates.window / 100,
      (q.windows * d.rates.window) / 100,
    ],
    [],
    ["Furniture subtotal", q.furniture / 100],
    ["TOTAL USD", (q.total / 100).toFixed(2)],
    [
      "Policy",
      "Areas at full precision; round each category to nearest cent, half-up. Both centerline wall faces; no end caps / junction correction. Lights, labor, services and tax excluded.",
    ],
  ];
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
export function validateProject(value: unknown): Project {
  const p = value as Project;
  if (
    !p ||
    p.version !== 1 ||
    typeof p.name !== "string" ||
    !Array.isArray(p.designs) ||
    p.designs.length < 1 ||
    p.designs.length > 12
  )
    throw Error(
      "Invalid project or unsupported version. Expected Forma version 1 with 1-12 alternatives.",
    );
  const assert = (ok: unknown, msg: string) => {
    if (!ok) throw Error(msg);
  };
  assert(
    new Set(p.designs.map((d) => d.id)).size === p.designs.length,
    "Alternative IDs must be unique.",
  );
  assert(
    p.designs.some((d) => d.id === p.activeDesignId),
    "Active alternative is missing.",
  );
  for (const d of p.designs) {
    assert(
      typeof d.id === "string" &&
        typeof d.name === "string" &&
        d.name.length > 0,
      "Alternative name/ID missing.",
    );
    for (const k of [
      "vertices",
      "walls",
      "openings",
      "furniture",
      "lights",
      "savedViews",
    ] as const)
      assert(Array.isArray(d[k]), `Missing ${k} collection.`);
    assert(
      d.roomNames &&
        typeof d.roomNames === "object" &&
        !Array.isArray(d.roomNames) &&
        Object.values(d.roomNames).every((v) => typeof v === "string"),
      "Invalid room labels.",
    );
    assert(
      d.roomFloors === undefined ||
        (d.roomFloors &&
          typeof d.roomFloors === "object" &&
          !Array.isArray(d.roomFloors) &&
          Object.values(d.roomFloors).every((v) => typeof v === "string")),
      "Invalid room floor finishes.",
    );
    assert(
      d.roomTypes === undefined ||
        (d.roomTypes &&
          typeof d.roomTypes === "object" &&
          !Array.isArray(d.roomTypes) &&
          Object.values(d.roomTypes).every(isRoomType)),
      "Invalid room types.",
    );
    assert(
      d.levels === undefined ||
        (Array.isArray(d.levels) &&
          d.levels.every(
            (l) =>
              l &&
              typeof l.id === "string" &&
              /^[A-Za-z0-9:_-]+$/.test(l.id) &&
              typeof l.name === "string" &&
              l.name.length > 0 &&
              (
                ["vertices", "walls", "openings", "furniture", "lights"] as const
              ).every((k) => Array.isArray(l[k])) &&
              l.roomNames &&
              typeof l.roomNames === "object" &&
              !Array.isArray(l.roomNames) &&
              Object.values(l.roomNames).every((v) => typeof v === "string") &&
              (l.roomFloors === undefined ||
                (typeof l.roomFloors === "object" &&
                  !Array.isArray(l.roomFloors) &&
                  Object.values(l.roomFloors).every(
                    (v) => typeof v === "string",
                  ))) &&
              (l.roomTypes === undefined ||
                (typeof l.roomTypes === "object" &&
                  !Array.isArray(l.roomTypes) &&
                  Object.values(l.roomTypes).every(isRoomType))) &&
              [
                ...l.vertices,
                ...l.walls,
                ...l.openings,
                ...l.furniture,
                ...l.lights,
              ].every(
                (e) =>
                  e &&
                  typeof e.id === "string" &&
                  /^[A-Za-z0-9:_-]+$/.test(e.id),
              ),
          )),
      "Invalid floors.",
    );
    assert(
      d.rates &&
        ["floor", "wall", "door", "window"].every(
          (k) => typeof d.rates[k as keyof Design["rates"]] === "number",
        ),
      "Missing cost rates.",
    );
    assert(d.lighting, "Missing lighting.");
    for (const e of [
      ...d.vertices,
      ...d.walls,
      ...d.openings,
      ...d.furniture,
      ...d.lights,
      ...d.savedViews,
    ])
      assert(
        e && typeof e.id === "string" && /^[A-Za-z0-9:_-]+$/.test(e.id),
        "Invalid entity ID. Use letters, numbers, colon, underscore or hyphen.",
      );
    for (const v of d.savedViews)
      assert(
        typeof v.name === "string" &&
          Array.isArray(v.position) &&
          Array.isArray(v.target),
        "Invalid saved camera.",
      );
    checked(d);
  }
  return clone(p);
}
export const exportProject = (p: Project) => JSON.stringify(p, null, 2);
export function importProject(text: string) {
  if (text.length > 10000000) throw Error("Project exceeds 10 MB limit.");
  try {
    return validateProject(JSON.parse(text));
  } catch (e) {
    throw Error(e instanceof Error ? e.message : "Malformed project.");
  }
}
export type History = { past: Project[]; present: Project; future: Project[] };
export function historyCommit(h: History, p: Project): History {
  return {
    past: [...h.past.slice(-79), h.present],
    present: clone(p),
    future: [],
  };
}
export function historyUndo(h: History): History {
  return h.past.length
    ? {
        past: h.past.slice(0, -1),
        present: h.past.at(-1)!,
        future: [h.present, ...h.future],
      }
    : h;
}
export function historyRedo(h: History): History {
  return h.future.length
    ? {
        past: [...h.past, h.present],
        present: h.future[0],
        future: h.future.slice(1),
      }
    : h;
}
