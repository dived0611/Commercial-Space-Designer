import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import {
  GROUND,
  MAX_FLOORS,
  addLevel,
  addWall,
  FLOOR_SLAB,
  canWalk,
  stairAt,
  checked,
  clone,
  floorToFloor,
  copyWalls,
  polygonArea,
  stairOpenings,
  storeyHeight,
  designQuantities,
  detectRooms,
  exportCSV,
  exportProject,
  importProject,
  levelElevation,
  levelIds,
  levelView,
  quantities,
  withLevel,
  type Design,
} from "./model";

const cafe = () => createExample("cafe").designs[0];
const box = (d: Design) => {
  let v = d;
  for (const [a, b] of [
    [{ x: 0, y: 0 }, { x: 4, y: 0 }],
    [{ x: 4, y: 0 }, { x: 4, y: 3 }],
    [{ x: 4, y: 3 }, { x: 0, y: 3 }],
    [{ x: 0, y: 3 }, { x: 0, y: 0 }],
  ])
    v = addWall(v, a, b);
  return v;
};

describe("multiple floors", () => {
  it("a single-floor design is its own ground view", () => {
    const d = cafe();
    expect(levelIds(d)).toEqual([GROUND]);
    expect(levelView(d, GROUND)).toEqual(d);
    expect(withLevel(d, GROUND, levelView(d, GROUND))).toEqual(d);
    expect(designQuantities(d)).toEqual(quantities(d));
  });

  it("adds an empty floor and edits it without touching the ground floor", () => {
    const d = addLevel(cafe()),
      id = d.levels![0].id,
      up = levelView(d, id);
    expect(up.walls).toEqual([]);
    expect(up.levels).toBeUndefined();
    const edited = withLevel(d, id, box(up));
    expect(edited.walls).toEqual(d.walls); // ground unchanged
    expect(levelView(edited, id).walls).toHaveLength(4);
    expect(detectRooms(levelView(edited, id))[0].area).toBeCloseTo(12, 9);
    checked(edited);
  });

  it("keeps shared settings in sync from any floor", () => {
    const d = addLevel(cafe()),
      id = d.levels![0].id,
      up = levelView(d, id);
    up.rates.floor = 12345;
    up.lighting.daylight = 0.4;
    const back = withLevel(d, id, up);
    expect(back.rates.floor).toBe(12345);
    expect(levelView(back, GROUND).lighting.daylight).toBe(0.4);
  });

  it("stacks each floor on the tallest walls below", () => {
    const d = addLevel(addLevel(cafe())),
      [l1, l2] = d.levels!,
      groundTop = Math.max(...d.walls.map((w) => w.height));
    expect(levelElevation(d, GROUND)).toBe(0);
    // Each slab rests on the walls below: wall height + slab thickness.
    expect(levelElevation(d, l1.id)).toBeCloseTo(groundTop + FLOOR_SLAB, 12);
    expect(levelElevation(d, l2.id)).toBeCloseTo(
      groundTop + FLOOR_SLAB + 3 + FLOOR_SLAB, // empty floor counts as 3 m
      12,
    );
    expect(floorToFloor(levelView(d, GROUND))).toBeCloseTo(
      levelElevation(d, l1.id),
      12,
    );
  });

  it("copies walls from the floor below with new IDs", () => {
    const d = addLevel(cafe()),
      id = d.levels![0].id,
      up = copyWalls(levelView(d, GROUND), levelView(d, id));
    expect(up.walls).toHaveLength(d.walls.length);
    expect(up.openings).toEqual([]);
    const ids = new Set(d.walls.map((w) => w.id));
    expect(up.walls.every((w) => !ids.has(w.id))).toBe(true);
    expect(detectRooms(up).reduce((s, r) => s + r.area, 0)).toBeCloseTo(
      detectRooms(d).reduce((s, r) => s + r.area, 0),
      9,
    );
  });

  it("totals cost and area across floors", () => {
    let d = addLevel(cafe());
    const id = d.levels![0].id;
    d = withLevel(d, id, box(levelView(d, id)));
    const total = designQuantities(d),
      ground = quantities(levelView(d, GROUND)),
      upper = quantities(levelView(d, id));
    expect(total.floorArea).toBeCloseTo(ground.floorArea + 12, 9);
    expect(total.total).toBe(ground.total + upper.total);
    expect(exportCSV(d)).toContain(String(total.total / 100));
  });

  it("round-trips through export/import and rejects bad floors", () => {
    let d = addLevel(cafe());
    const id = d.levels![0].id;
    d = withLevel(d, id, box(levelView(d, id)));
    const p = { ...createExample("cafe"), designs: [d], activeDesignId: d.id };
    expect(importProject(exportProject(p)).designs[0]).toEqual(d);

    const bad = JSON.parse(exportProject(p));
    bad.designs[0].levels[0].walls = "nope";
    expect(() => importProject(JSON.stringify(bad))).toThrow(/Invalid floors/);

    const dup = JSON.parse(exportProject(p));
    dup.designs[0].levels.push(dup.designs[0].levels[0]);
    expect(() => importProject(JSON.stringify(dup))).toThrow();
  });

  it("a staircase opens the floor above over its footprint", () => {
    const d = cafe();
    expect(stairOpenings(d)).toEqual([]);
    expect(storeyHeight(d)).toBe(Math.max(...d.walls.map((w) => w.height)));
    const g = clone(d);
    g.furniture.push({
      id: "stair-1",
      catalogId: "stair",
      x: 2,
      y: 3,
      rotation: 90,
      height: floorToFloor(g),
    });
    const [hole] = stairOpenings(g);
    expect(hole).toHaveLength(4);
    // Rotated 90°: 4.2 m run along x, 1.1 m wide along y.
    const xs = hole.map((p) => p.x),
      ys = hole.map((p) => p.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(4.2, 9);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(1.1, 9);
    expect(polygonArea(hole)).toBeCloseTo(4.2 * 1.1, 9);
    expect(quantities(g).furniture - quantities(d).furniture).toBe(480000);
  });

  it("reports which floor is invalid and caps the floor count", () => {
    let d = addLevel(cafe());
    const id = d.levels![0].id,
      up = levelView(d, id);
    up.lights.push({ id: "bad", x: 0, y: 0, height: 99, intensity: 1, color: "#ffffff" });
    d = withLevel(d, id, up);
    expect(() => checked(d)).toThrow(/^Floor 1: /);

    let many = cafe();
    for (let i = 1; i < MAX_FLOORS; i++) many = addLevel(many);
    expect(levelIds(many)).toHaveLength(MAX_FLOORS);
    expect(() => addLevel(many)).toThrow(/Limit/);
  });
});

describe("walking up stairs", () => {
  // 8 x 6 m room with a north-running stair whose bottom step is at y = 5.
  const withStair = () => {
    let d = createExample("blank").designs[0];
    for (const [a, b] of [
      [{ x: 0, y: 0 }, { x: 8, y: 0 }],
      [{ x: 8, y: 0 }, { x: 8, y: 6 }],
      [{ x: 8, y: 6 }, { x: 0, y: 6 }],
      [{ x: 0, y: 6 }, { x: 0, y: 0 }],
    ])
      d = addWall(d, a, b);
    d = clone(d);
    d.furniture.push({
      id: "st",
      catalogId: "stair",
      x: 2,
      y: 3,
      rotation: 0,
      height: floorToFloor(d),
    });
    return checked(d);
  };

  it("rises from 0 at the bottom step to full height at the top", () => {
    const d = withStair(),
      H = floorToFloor(d);
    expect(stairAt(d, { x: 2, y: 5.09 })!.u).toBeCloseTo(0, 1);
    expect(stairAt(d, { x: 2, y: 3 })!.rise).toBeCloseTo(H / 2, 9);
    expect(stairAt(d, { x: 2, y: 0.91 })!.u).toBeCloseTo(1, 1);
    expect(stairAt(d, { x: 4, y: 3 })).toBeNull();
  });

  it("is entered from the bottom end only, never from the sides", () => {
    const d = withStair();
    expect(canWalk(d, { x: 2, y: 5.6 }, { x: 2, y: 4.8 })).toBe(true); // bottom
    expect(canWalk(d, { x: 2, y: 4.8 }, { x: 2, y: 1.2 })).toBe(true); // climb
    expect(canWalk(d, { x: 3.2, y: 2 }, { x: 2.3, y: 2 })).toBe(false); // side, high
    expect(canWalk(d, { x: 2.3, y: 2 }, { x: 3.2, y: 2 })).toBe(false); // step off, high
  });

  it("from the floor above, the opening is entered from its top end only", () => {
    const below = withStair(),
      above = clone(below);
    above.furniture = [];
    // Arrive over the top of the flight (u near 1): allowed.
    expect(canWalk(above, { x: 2, y: 0.4 }, { x: 2, y: 1.2 }, 0.18, below)).toBe(true);
    // Stepping into the hole from its side or the bottom end: blocked.
    expect(canWalk(above, { x: 3.4, y: 3 }, { x: 2.3, y: 3 }, 0.18, below)).toBe(false);
    expect(canWalk(above, { x: 2, y: 5.8 }, { x: 2, y: 4.6 }, 0.18, below)).toBe(false);
  });
});
