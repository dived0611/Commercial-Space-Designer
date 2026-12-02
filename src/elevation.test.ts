import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { REACH, elevationSVG, roomSide, wallElevation } from "./elevation";
import type { Design } from "./model";

/** A 6 x 4 room; the top wall (y = 0) runs left to right. */
const room = (): Design => {
  const d = createExample("blank").designs[0];
  d.vertices = [
    { id: "v1", x: 0, y: 0 },
    { id: "v2", x: 6, y: 0 },
    { id: "v3", x: 6, y: 4 },
    { id: "v4", x: 0, y: 4 },
  ];
  d.walls = [["v1", "v2"], ["v2", "v3"], ["v3", "v4"], ["v4", "v1"]].map(([a, b], i) => ({
    id: `w${i}`, a, b, thickness: 0.2, height: 2.8, material: d.wallMaterial,
  }));
  d.openings = [
    { id: "door", wallId: "w0", type: "door", offset: 0.5, width: 1, height: 2.1, sill: 0, angle: 0 },
    { id: "win", wallId: "w0", type: "window", offset: 3, width: 1.4, height: 1.3, sill: 0.9, angle: 0, style: "grid" },
  ];
  d.furniture = [
    { id: "sofa", catalogId: "sofa3", x: 4.2, y: 0.6, rotation: 0 }, // against the wall
    { id: "mirror", catalogId: "mirrorWall", x: 2.2, y: 0.125, rotation: 0 },
    { id: "far", catalogId: "chair", x: 3, y: 3.2, rotation: 0 }, // across the room
  ];
  d.lights = [{ id: "sconce", x: 1.9, y: 0.17, height: 1.8, intensity: 10, color: "#ffe4b8", kind: "wall" }];
  return d;
};

describe("wall elevation", () => {
  it("looks at the wall from the room side by default", () => {
    const d = room();
    // w0 runs +x; its left normal is +y (down the plan), into the room.
    expect(roomSide(d, d.walls[0])).toBe(1);
    expect(roomSide(d, d.walls[2])).toBe(1);
  });

  it("places openings, nearby furniture at real heights and wall lamps", () => {
    const e = wallElevation(room(), "w0");
    expect(e).toMatchObject({ length: 6, height: 2.8, side: 1 });
    expect(e.openings.map((o) => [o.id, o.x0, o.x1])).toEqual([["door", 0.5, 1.5], ["win", 3, 4.4]]);
    const ids = e.items.map((i) => i.id);
    expect(ids).toContain("sofa");
    expect(ids).toContain("mirror");
    expect(ids).not.toContain("far"); // more than REACH from the wall
    expect(REACH).toBe(1);
    const sofa = e.items.find((i) => i.id === "sofa")!,
      mirror = e.items.find((i) => i.id === "mirror")!;
    expect(sofa.x0).toBeCloseTo(3.1);
    expect(sofa.x1).toBeCloseTo(5.3);
    expect(sofa.bottom).toBe(0);
    expect(mirror.bottom).toBeCloseTo(0.75); // hung
    expect(e.lamps).toEqual([{ id: "sconce", x: 1.9, y: 1.8 }]);
  });

  it("mirrors the drawing when seen from the other side", () => {
    const e = wallElevation(room(), "w0", -1);
    expect(e.side).toBe(-1);
    expect(e.openings.find((o) => o.id === "door")).toMatchObject({ x0: 4.5, x1: 5.5 });
    expect(e.items).toEqual([]); // nothing outside the room
  });

  it("draws an SVG with sizes and dimensions", () => {
    const svg = elevationSVG(wallElevation(room(), "w0"), "Wall w0");
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("6.00 m");
    expect(svg).toContain("2.80 m");
    expect(svg).toContain("1.00 × 2.10");
    expect(svg).toContain("1.40 × 1.30");
    expect(svg).toContain("Three-seat sofa");
    expect(svg).toContain('data-id="mirror"');
  });
});
