import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { addWall, checked, clone, curtainPosts, doorStyle, validateDesign, wallLength, windowStyle, type Design, type Opening } from "./model";
import { elevationSVG, wallElevation } from "./elevation";

function wallWithWindow(style?: string): Design {
  let d = createExample("blank").designs[0];
  d = clone(addWall(d, { x: 0, y: 0 }, { x: 6, y: 0 }));
  d.openings.push({
    id: "win", wallId: d.walls[0].id, type: "window",
    offset: 2, width: 1.4, height: 1.3, sill: 0.9, angle: 0,
    ...(style ? { style } : {}),
  } as Opening);
  return d;
}

describe("window styles", () => {
  it("default to standard and accept the four window styles", () => {
    expect(windowStyle(wallWithWindow().openings[0])).toBe("standard");
    for (const s of ["standard", "picture", "grid", "round"]) {
      const d = checked(wallWithWindow(s));
      expect(windowStyle(d.openings[0])).toBe(s);
    }
  });

  it("reject door styles on windows and window styles on doors", () => {
    expect(() => checked(wallWithWindow("sliding"))).toThrow(/Opening does not fit/);
    const d = wallWithWindow();
    d.openings[0] = { ...d.openings[0], type: "door", sill: 0, height: 2.1, angle: 90, style: "round" };
    expect(() => checked(d)).toThrow(/Opening does not fit/);
    expect(doorStyle({ ...d.openings[0], style: "round" } as Opening)).toBe("single");
  });

  it("a floor-to-ceiling window starts at the floor", () => {
    const d = wallWithWindow("picture");
    d.openings[0].sill = 0;
    d.openings[0].height = 2.8;
    expect(() => checked(d)).not.toThrow();
  });

  it("curtain wall: posts about every 1.2 m and a valid floor-to-ceiling window", () => {
    expect(curtainPosts(1.0)).toEqual([]);
    expect(curtainPosts(6)[0]).toBeCloseTo(0.2);
    expect(curtainPosts(6).length).toBe(4);
    const p = createExample("cafe"),
      d = p.designs.find((x) => x.id === p.activeDesignId)!,
      w = d.walls[0];
    d.openings = d.openings.filter((o) => o.wallId !== w.id);
    d.openings.push({ id: "cw", wallId: w.id, type: "window", offset: 0.05, width: wallLength(d, w) - 0.1, height: w.height - 0.2, sill: 0, angle: 0, style: "curtain" });
    expect(validateDesign(d)).toEqual([]);
    expect(elevationSVG(wallElevation(d, w.id))).toContain("<line");
  });
});
