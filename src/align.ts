/* Align and distribute selected furniture and lamps on the plan.
 * Edges use each item's rotated footprint; lamps are points. Walls, openings
 * and other selected things are left where they are. */
import { clone, footprint, type Design, type Vec2 } from "./model";

export type AlignMode = "left" | "centerX" | "right" | "top" | "centerY" | "bottom";
export type DistributeAxis = "x" | "y";

type Item = { id: string; min: Vec2; max: Vec2; move: (dx: number, dy: number) => void };

const tidy = (v: number) => Math.round(v * 1e6) / 1e6;

function items(d: Design, ids: string[]): Item[] {
  const out: Item[] = [];
  for (const f of d.furniture.filter((f) => ids.includes(f.id))) {
    const p = footprint(f);
    out.push({
      id: f.id,
      min: { x: Math.min(...p.map((q) => q.x)), y: Math.min(...p.map((q) => q.y)) },
      max: { x: Math.max(...p.map((q) => q.x)), y: Math.max(...p.map((q) => q.y)) },
      move: (dx, dy) => {
        f.x = tidy(f.x + dx);
        f.y = tidy(f.y + dy);
      },
    });
  }
  for (const l of d.lights.filter((l) => ids.includes(l.id)))
    out.push({
      id: l.id,
      min: { x: l.x, y: l.y },
      max: { x: l.x, y: l.y },
      move: (dx, dy) => {
        l.x = tidy(l.x + dx);
        l.y = tidy(l.y + dy);
      },
    });
  return out;
}

/** How many of the selected things can be aligned (furniture and lamps). */
export const alignable = (d: Design, ids: string[]) =>
  d.furniture.filter((f) => ids.includes(f.id)).length +
  d.lights.filter((l) => ids.includes(l.id)).length;

/** Line items up on the selection's left/right/top/bottom edge or its centre line. */
export function alignItems(design: Design, ids: string[], mode: AlignMode): Design {
  const d = clone(design),
    list = items(d, ids);
  if (list.length < 2) return design;
  const axis = mode === "left" || mode === "centerX" || mode === "right" ? "x" : "y",
    lo = Math.min(...list.map((i) => i.min[axis])),
    hi = Math.max(...list.map((i) => i.max[axis])),
    mid = (lo + hi) / 2;
  for (const i of list) {
    const delta =
      mode === "left" || mode === "top"
        ? lo - i.min[axis]
        : mode === "right" || mode === "bottom"
          ? hi - i.max[axis]
          : mid - (i.min[axis] + i.max[axis]) / 2;
    i.move(axis === "x" ? delta : 0, axis === "y" ? delta : 0);
  }
  return d;
}

/** Equal gaps between items along an axis; the two outer items stay put. */
export function distributeItems(design: Design, ids: string[], axis: DistributeAxis): Design {
  const d = clone(design),
    list = items(d, ids).sort(
      (a, b) => a.min[axis] + a.max[axis] - (b.min[axis] + b.max[axis]),
    );
  if (list.length < 3) return design;
  const first = list[0],
    last = list[list.length - 1],
    sizes = list.reduce((s, i) => s + i.max[axis] - i.min[axis], 0),
    gap = (last.max[axis] - first.min[axis] - sizes) / (list.length - 1);
  let at = first.max[axis] + gap;
  for (const i of list.slice(1, -1)) {
    const delta = at - i.min[axis];
    i.move(axis === "x" ? delta : 0, axis === "y" ? delta : 0);
    at += i.max[axis] - i.min[axis] + gap;
  }
  return d;
}
