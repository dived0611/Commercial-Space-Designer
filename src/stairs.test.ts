import { describe, expect, it } from "vitest";
import { CATALOG } from "./catalog";
import { createExample } from "./examples";
import { addWall, canWalk, clone, polygonArea, stairAt, stairOpenings, type Design } from "./model";
import {
  RISERS,
  STAIR_KINDS,
  stairHeightAt,
  stairOutline,
  stairPath,
  stairSteps,
  type StairKind,
} from "./stairs";

const size = (id: string) => {
  const c = CATALOG.find((c) => c.id === id)!;
  return { w: c.width, d: c.depth };
};
const kinds = Object.entries(STAIR_KINDS) as [string, StairKind][];

describe("stair types", () => {
  it("are all in the catalog's Stairs category", () => {
    for (const [id] of kinds) expect(CATALOG.find((c) => c.id === id)?.category).toBe("Stairs");
    expect(kinds.map(([, k]) => k).sort()).toEqual(["l", "spiral", "straight", "u"]);
  });

  for (const [id, kind] of kinds)
    it(`${kind}: ${RISERS} risers, rising steadily from 0 to 1 along its walking line`, () => {
      const { w, d } = size(id),
        steps = stairSteps(kind, w, d);
      expect(steps).toHaveLength(RISERS);
      expect(steps.at(-1)!.top).toBe(1);
      // Sample the walking line densely: always on the stair, never going down.
      const path = stairPath(kind, w, d);
      let last = -1;
      for (let i = 0; i < path.length - 1; i++)
        for (let k = 0; k <= 20; k++) {
          const p = {
              x: path[i].x + ((path[i + 1].x - path[i].x) * k) / 20,
              y: path[i].y + ((path[i + 1].y - path[i].y) * k) / 20,
            },
            u = stairHeightAt(kind, w, d, p);
          expect(u).not.toBeNull();
          expect(u!).toBeGreaterThanOrEqual(last - 1e-9);
          last = u!;
        }
      expect(stairHeightAt(kind, w, d, path[0])!).toBeLessThan(0.1);
      expect(last).toBeGreaterThan(0.9);
    });

  it("outlines: L leaves out its empty corner, spiral is round", () => {
    const l = size("stairL"),
      fw = Math.min(1, l.w * 0.45, l.d * 0.45);
    expect(Math.abs(polygonArea(stairOutline("l", l.w, l.d)))).toBeCloseTo(
      l.w * l.d - (l.w - fw) * (l.d - fw),
      9,
    );
    const s = size("stairSpiral"),
      r = s.w / 2;
    expect(Math.abs(polygonArea(stairOutline("spiral", s.w, s.d)))).toBeCloseTo(Math.PI * r * r, 1);
    expect(stairHeightAt("l", l.w, l.d, { x: l.w / 2 - 0.1, y: l.d / 2 - 0.1 })).toBeNull();
  });
});

describe("stairs in a design", () => {
  const room = (catalogId: string, rotation = 0): Design => {
    let d = createExample("blank").designs[0];
    for (const [a, b] of [
      [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      [{ x: 10, y: 0 }, { x: 10, y: 8 }],
      [{ x: 10, y: 8 }, { x: 0, y: 8 }],
      [{ x: 0, y: 8 }, { x: 0, y: 0 }],
    ])
      d = addWall(d, a, b);
    d = clone(d);
    d.furniture.push({ id: "st", catalogId, x: 5, y: 4, rotation, height: 3.13 });
    return d;
  };

  it("the opening follows the stair's rotation", () => {
    const [hole] = stairOpenings(room("stairL", 90)),
      { w, d } = size("stairL");
    const xs = hole.map((p) => p.x),
      ys = hole.map((p) => p.y);
    // Rotated 90°: depth now runs along x, width along y.
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(d, 9);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(w, 9);
  });

  it("an L-shaped stair can be climbed along its line, not entered from the side", () => {
    const d = room("stairL"),
      path = stairPath("l", ...(Object.values(size("stairL")) as [number, number])).map((p) => ({
        x: 5 + p.x,
        y: 4 + p.y,
      }));
    const start = { x: path[0].x, y: path[0].y + 0.4 }; // just in front of the bottom step
    expect(canWalk(d, start, path[0])).toBe(true);
    for (let i = 0; i < path.length - 1; i++) expect(canWalk(d, path[i], path[i + 1])).toBe(true);
    expect(stairAt(d, path.at(-1)!)!.u).toBeGreaterThan(0.9);
    // Stepping onto the second flight from its open side, high up: blocked.
    const flight2 = { x: path[2].x - 0.3, y: path[2].y };
    expect(canWalk(d, { x: flight2.x, y: flight2.y + 1.2 }, flight2)).toBe(false);
  });

  it("the spiral's top landing and first step are not one stride apart", () => {
    const d = room("stairSpiral"),
      r = 0.5;
    // Bottom tread points to the front (+y); the landing sits just before it.
    const firstStep = { x: 5 + Math.cos(Math.PI / 2 - 0.1) * r, y: 4 + Math.sin(Math.PI / 2 - 0.1) * r },
      landing = { x: 5 + Math.cos(Math.PI / 2 + 0.1) * r, y: 4 + Math.sin(Math.PI / 2 + 0.1) * r };
    expect(stairAt(d, firstStep)!.u).toBeLessThan(0.1);
    expect(stairAt(d, landing)!.u).toBe(1);
    expect(canWalk(d, landing, firstStep)).toBe(false);
  });
});
