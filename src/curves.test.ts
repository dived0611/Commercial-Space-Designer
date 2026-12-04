import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import {
  addWall,
  canOccupy,
  checked,
  clone,
  collisionWarnings,
  detectRooms,
  exportSVG,
  openingPose,
  polygonCentroid,
  quantities,
  updateWallLength,
  wallArc,
  wallLayers,
  wallLength,
  wallPointAt,
  wallProject,
  type Design,
  straighten,
} from "./model";

/** 4 x 3 m room; the top wall (0,0)->(4,0) is curved by `bulge`. */
function room(bulge: number) {
  let d: Design = createExample("blank").designs[0];
  for (const [a, b] of [
    [{ x: 0, y: 0 }, { x: 4, y: 0 }],
    [{ x: 4, y: 0 }, { x: 4, y: 3 }],
    [{ x: 4, y: 3 }, { x: 0, y: 3 }],
    [{ x: 0, y: 3 }, { x: 0, y: 0 }],
  ])
    d = addWall(d, a, b);
  d = clone(d);
  const top = d.walls.find((w) => {
    const [a, b] = [w.a, w.b].map((id) => d.vertices.find((v) => v.id === id)!);
    return a.y === 0 && b.y === 0;
  })!;
  top.bulge = bulge;
  return { d: checked(d), top };
}
// Circle through a chord c with sagitta s: radius and central angle.
const circle = (c: number, s: number) => {
  const r = (c * c) / (8 * s) + s / 2,
    phi = 4 * Math.atan((2 * s) / c);
  return { r, phi, length: r * phi, segment: (r * r * (phi - Math.sin(phi))) / 2 };
};

describe("curved walls", () => {
  it("arc length, midpoint and radius match the circle", () => {
    const { d, top } = room(-1),
      c = circle(4, 1),
      arc = wallArc(d, top)!;
    expect(arc.r).toBeCloseTo(c.r, 12); // 2.5 m
    expect(wallLength(d, top)).toBeCloseTo(c.length, 12);
    const mid = wallPointAt(d, top, c.length / 2);
    expect(mid.x).toBeCloseTo(2, 12);
    expect(mid.y).toBeCloseTo(-1, 12); // bulges outward (up in plan)
    expect(mid.ux).toBeCloseTo(1, 12); // tangent along a -> b at the apex
    const end = wallPointAt(d, top, c.length);
    expect(end.x).toBeCloseTo(4, 12);
    expect(end.y).toBeCloseTo(0, 12);
  });

  it("room area includes the curved segment (outward) or loses it (inward)", () => {
    const c = circle(4, 1);
    expect(detectRooms(room(-1).d)[0].area).toBeCloseTo(12 + c.segment, 2);
    expect(detectRooms(room(1).d)[0].area).toBeCloseTo(12 - c.segment, 2);
    expect(detectRooms(room(0).d)[0].area).toBeCloseTo(12, 12);
  });

  it("wall cost uses the arc length", () => {
    const straight = quantities(room(0).d).wallArea,
      curved = quantities(room(-1).d).wallArea,
      c = circle(4, 1);
    expect(curved - straight).toBeCloseTo((c.length - 4) * 3 * 2, 9);
  });

  it("projects points onto the arc", () => {
    const { d, top } = room(-1),
      c = circle(4, 1),
      q = wallProject(d, top, { x: 2, y: -2 });
    expect(q.t).toBeCloseTo(c.length / 2, 9);
    expect(q.dist).toBeCloseTo(1, 9);
    expect(wallProject(d, top, { x: -3, y: 1 }).t).toBe(0); // beyond the end
  });

  it("3D wall band covers the arc", () => {
    const { d, top } = room(-1),
      only = { ...d, walls: [top] },
      area = wallLayers(only)[0].polygons
        .flatMap((p) => p)
        .reduce((s, ring) => {
          let a = 0;
          for (let i = 0; i < ring.length - 1; i++)
            a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
          return s + Math.abs(a) / 2;
        }, 0);
    expect(area).toBeCloseTo(wallLength(d, top) * top.thickness, 2);
  });

  it("places doors on the arc and keeps people out of the curved wall", () => {
    const { d, top } = room(-1);
    d.openings.push({
      id: "door",
      wallId: top.id,
      type: "door",
      offset: 1.5,
      width: 1,
      height: 2.1,
      sill: 0,
      angle: 85,
    });
    checked(d);
    const pose = openingPose(d, d.openings[0]),
      on = wallPointAt(d, top, 1.5);
    expect(pose.x).toBeCloseTo(on.x, 12);
    expect(pose.y).toBeCloseTo(on.y, 12);
    // The apex of the curve is a wall, not open floor (away from the door).
    const apex = wallPointAt(d, top, 0.6);
    expect(canOccupy(d, { x: apex.x, y: apex.y })).toBe(false);
    expect(canOccupy(d, { x: 2, y: 1.5 })).toBe(true);
  });

  it("collision warnings follow the curve, not the chord", () => {
    const { d } = room(-1);
    // Just inside the chord, but well inside the room behind the curve.
    d.furniture.push({ id: "t", catalogId: "bistro", x: 2, y: -0.2, rotation: 0 });
    expect(collisionWarnings(d).some((w) => w.ids.includes("t") && w.kind === "overlap")).toBe(false);
    d.furniture[0].y = -1; // on the apex of the wall
    expect(collisionWarnings(d).some((w) => w.ids.includes("t") && w.kind === "overlap")).toBe(true);
  });

  it("rejects curves beyond a half circle and crossings caused by a curve", () => {
    expect(() => room(-2.01)).toThrow(/half circle/);
    expect(() => room(-2)).not.toThrow();
    // A half circle reaching y = 2 stays inside the 3 m deep room...
    const inside = room(0);
    inside.top.bulge = 2;
    expect(() => checked(clone(inside.d))).not.toThrow();
    // ...but crosses the bottom wall of a room only 1.5 m deep.
    const shallow = room(0);
    for (const v of shallow.d.vertices) if (v.y === 3) v.y = 1.5;
    checked(clone(shallow.d));
    shallow.top.bulge = 2;
    expect(() => checked(clone(shallow.d))).toThrow(/cross/);
  });

  it("length edits keep the curve's shape", () => {
    const { d, top } = room(-1),
      before = wallArc(d, top)!,
      edited = updateWallLength(d, top.id, wallLength(d, top) / 2);
    const w = edited.walls.find((x) => x.id === top.id)!,
      after = wallArc(edited, w)!;
    expect(wallLength(edited, w)).toBeCloseTo(wallLength(d, top) / 2, 9);
    expect(after.sweep).toBeCloseTo(before.sweep, 9);
  });

  it("exports curved walls as SVG arcs", () => {
    const { d } = room(-1);
    expect(exportSVG(d)).toMatch(/d="M0 0 A2\.5 2\.5 0 0 [01] 4 0"/);
  });
});

describe("room label position", () => {
  it("uses the centre of area, not the average of outline points", () => {
    const { d } = room(-1.2),
      [r] = detectRooms(d),
      c = polygonCentroid(r.points);
    // A 4 x 3 rectangle centres at (2, 1.5); the outward curve pulls the true
    // centre only slightly up, while the plain point average is pulled a lot.
    expect(c.x).toBeCloseTo(2, 6);
    expect(c.y).toBeLessThan(1.5);
    expect(c.y).toBeGreaterThan(0.9);
    const avg = r.points.reduce((s, p) => s + p.y, 0) / r.points.length;
    expect(avg).toBeLessThan(c.y - 0.3);
  });

  it("straighten locks a point to a horizontal or vertical line", () => {
    expect(straighten({ x: 1, y: 1 }, { x: 5, y: 1.8 })).toEqual({ x: 5, y: 1 });
    expect(straighten({ x: 1, y: 1 }, { x: 1.4, y: -3 })).toEqual({ x: 1, y: -3 });
    expect(straighten({ x: 0, y: 0 }, { x: -2, y: 2 })).toEqual({ x: -2, y: 0 }); // a tie goes horizontal
  });
});
