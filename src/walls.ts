/* How walls are shown in the 3D orbit view. Walkthrough always shows full
 * walls. Pure: decides which walls are "ghosts" (see-through) for a camera. */
import {
  detectRooms,
  pointInside,
  wallLength,
  wallPointAt,
  wallPolyline,
  type Design,
  type Vec2,
} from "./model";

export type WallView = "auto" | "inner" | "ghost" | "low" | "full";
export const WALL_VIEWS: WallView[] = ["auto", "inner", "ghost", "low", "full"];
export const WALL_VIEW_LABELS: Record<WallView, string> = {
  auto: "Auto",
  inner: "Inner",
  ghost: "Ghost",
  low: "Low",
  full: "Full",
};
/** Height walls are cut to in the "low" view (m). */
export const LOW_WALL = 1.0;
export const isWallView = (v: unknown): v is WallView => WALL_VIEWS.includes(v as WallView);

export type WallFacing = {
  id: string;
  mid: Vec2;
  /** Unit normal pointing away from the building; null for an inside wall
   * (rooms on both sides) or a free-standing one (rooms on neither). */
  out: Vec2 | null;
};

/** Which way each wall faces: outside walls have a room on one side only. */
export function wallFacings(d: Design): WallFacing[] {
  const rooms = detectRooms(d),
    inside = (p: Vec2) => rooms.some((r) => pointInside(p, r.points));
  return d.walls.map((w) => {
    const at = wallPointAt(d, w, wallLength(d, w) / 2),
      n = { x: -at.uy, y: at.ux },
      off = w.thickness / 2 + 0.25,
      left = inside({ x: at.x + n.x * off, y: at.y + n.y * off }),
      right = inside({ x: at.x - n.x * off, y: at.y - n.y * off });
    return {
      id: w.id,
      mid: { x: at.x, y: at.y },
      out: left === right ? null : left ? { x: -n.x, y: -n.y } : n,
    };
  });
}

const cross = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
function crosses(a: Vec2, b: Vec2, c: Vec2, d: Vec2) {
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
}

/** Walls to draw as ghosts, for a camera at `eye` looking at `target`
 * (both plan points). */
export function ghostWalls(
  view: WallView,
  d: Design,
  facings: WallFacing[],
  eye: Vec2,
  target: Vec2,
): Set<string> {
  if (view === "ghost") return new Set(d.walls.map((w) => w.id));
  if (view === "inner") return new Set(facings.filter((f) => !f.out).map((f) => f.id));
  if (view !== "auto") return new Set();
  const out = new Set<string>();
  for (const f of facings) {
    // An outside wall seen from outside: the camera is in front of its face.
    if (f.out && (eye.x - f.mid.x) * f.out.x + (eye.y - f.mid.y) * f.out.y > 0.05) {
      out.add(f.id);
      continue;
    }
    // Any wall standing between the camera and what it looks at.
    const line = wallPolyline(d, d.walls.find((w) => w.id === f.id)!);
    if (line.some((p, i) => i > 0 && crosses(eye, target, line[i - 1], p))) out.add(f.id);
  }
  return out;
}
