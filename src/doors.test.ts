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
});
