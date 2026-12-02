import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import {
  addWall,
  canWalk,
  checked,
  clone,
  collisionWarnings,
  doorClear,
  doorLeaves,
  doorRegions,
  doorToPlan,
  garageSide,
  exportSVG,
  importProject,
  exportProject,
  polygonArea,
  type Design,
  type DoorStyle,
} from "./model";

/** One 6 m wall along y = 0 with a 1.2 m door starting 2 m along it. */
function wallWithDoor(style: DoorStyle | undefined, angle: number): Design {
  let d = createExample("blank").designs[0];
  d = addWall(d, { x: 0, y: 0 }, { x: 6, y: 0 });
  d = clone(d);
  d.openings.push({
    id: "door",
    wallId: d.walls[0].id,
    type: "door",
    offset: 2,
    width: 1.2,
    height: 2.1,
    sill: 0,
    angle,
    ...(style ? { style } : {}),
  });
  return checked(d);
}
const through = (d: Design, x: number) => canWalk(d, { x, y: -0.6 }, { x, y: 0.6 });

describe("door styles", () => {
  it("older doors without a style behave as single doors", () => {
    const d = wallWithDoor(undefined, 90);
    expect(doorLeaves(d.openings[0])).toHaveLength(1);
    expect(through(d, 2.6)).toBe(true);
  });

  it("double doors have two half-width leaves and two smaller swings", () => {
    const d = wallWithDoor("double", 90),
      o = d.openings[0],
      regions = doorRegions(d, o);
    expect(doorLeaves(o)).toHaveLength(2);
    expect(regions).toHaveLength(2);
    // Each swing is a quarter circle of radius 0.6 (polygon approximation).
    for (const r of regions)
      expect(Math.abs(polygonArea(r))).toBeCloseTo((Math.PI * 0.6 * 0.6) / 4, 2);
    expect(through(d, 2.6)).toBe(true);
  });

  it("glass doors swing like single doors", () => {
    const d = wallWithDoor("glass", 90);
    expect(doorRegions(d, d.openings[0])).toHaveLength(1);
    expect(through(d, 2.6)).toBe(true);
    expect(through(wallWithDoor("glass", 20), 2.6)).toBe(false);
  });

  it("sliding doors: closed blocks, half open lets you through the open half only", () => {
    expect(through(wallWithDoor("sliding", 0), 2.6)).toBe(false);
    const half = wallWithDoor("sliding", 45);
    expect(doorClear(half.openings[0])).toEqual([0.6, 1.2]);
    expect(through(half, 2.9)).toBe(true); // open end (2.6..3.2)
    expect(through(half, 2.25)).toBe(false); // still covered by the panel
    expect(through(wallWithDoor("sliding", 90), 2.6)).toBe(true);
  });

  it("sliding doors have no swing, so nothing in front of them is flagged", () => {
    const d = wallWithDoor("sliding", 0);
    d.furniture.push({ id: "plant", catalogId: "plant", x: 2.6, y: 0.5, rotation: 0 });
    expect(doorRegions(d, d.openings[0])).toEqual([]);
    expect(collisionWarnings(d).some((w) => w.kind === "clearance")).toBe(false);
    const single = wallWithDoor(undefined, 0);
    single.furniture.push({ id: "plant", catalogId: "plant", x: 2.6, y: 0.5, rotation: 0 });
    expect(collisionWarnings(single).some((w) => w.kind === "clearance")).toBe(true);
  });

  it("rejects unknown styles and keeps the style through export/import", () => {
    const d = wallWithDoor("double", 90);
    (d.openings[0] as { style: string }).style = "revolving";
    expect(() => checked(d)).toThrow(/Opening does not fit/);
    const p = createExample("blank");
    p.designs = [wallWithDoor("sliding", 45)];
    p.activeDesignId = p.designs[0].id;
    expect(importProject(exportProject(p)).designs[0].openings[0].style).toBe("sliding");
  });

  it("exports each style in the SVG plan", () => {
    expect((exportSVG(wallWithDoor("double", 90)).match(/ A0\.6 0\.6 /g) ?? []).length).toBe(2);
    expect(exportSVG(wallWithDoor("sliding", 45))).toContain('stroke-dasharray=".05 .04"');
  });

  it("garage door rises overhead: walkable once above head height", () => {
    const shut = wallWithDoor("garage", 0);
    expect(doorLeaves(shut.openings[0])).toEqual([]);
    expect(doorRegions(shut, shut.openings[0])).toEqual([]);
    expect(doorClear(shut.openings[0])).toBeNull();
    expect(through(shut, 2.6)).toBe(false);
    // 2.1 m door: 80% open leaves 1.68 m, still too low; fully open passes.
    expect(through(wallWithDoor("garage", 72), 2.6)).toBe(false);
    const open = wallWithDoor("garage", 90);
    expect(doorClear(open.openings[0])).toEqual([0, 1.2]);
    expect(through(open, 2.6)).toBe(true);
    expect(exportSVG(open)).toContain('stroke-dasharray=".08 .05"');
    const p = createExample("blank");
    p.designs[0] = open;
    p.activeDesignId = open.id;
    expect(importProject(exportProject(p)).designs[0].openings[0].style).toBe("garage");
  });

  it("garage door opens toward the room, whichever way the wall was drawn", () => {
    for (const reversed of [false, true]) {
      let d = createExample("blank").designs[0];
      const pts = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }];
      for (let i = 0; i < 4; i++) {
        const [a, b] = [pts[i], pts[(i + 1) % 4]];
        d = addWall(d, reversed ? b : a, reversed ? a : b);
      }
      d = clone(d);
      const wall = d.walls.find((w) => {
        const [a, b] = [d.vertices.find((v) => v.id === w.a)!, d.vertices.find((v) => v.id === w.b)!];
        return a.y === 5 && b.y === 5;
      })!;
      d.openings.push({ id: "g", wallId: wall.id, type: "door", offset: 1, width: 2.5, height: 2.2, sill: 0, angle: 90, style: "garage" });
      const room = garageSide(checked(d), d.openings[0]),
        inward = doorToPlan(d, d.openings[0])({ x: 1.25, y: room * 1 });
      expect(inward.y).toBeLessThan(5); // the run is inside the 6 x 5 room
    }
  });
});
