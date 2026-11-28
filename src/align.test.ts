import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { alignable, alignItems, distributeItems } from "./align";
import type { Design } from "./model";

const room = (): Design => {
  const d = createExample("blank").designs[0];
  d.furniture = [
    // bistro tables are 0.8 m square
    { id: "a", catalogId: "bistro", x: 1, y: 1, rotation: 0 },
    { id: "b", catalogId: "bistro", x: 2.3, y: 1.6, rotation: 0 },
    { id: "c", catalogId: "bistro", x: 6, y: 1.2, rotation: 0 },
    // a 2.4 x 0.9 communal table turned 90 degrees: 0.9 wide, 2.4 deep
    { id: "t", catalogId: "communal", x: 4, y: 3, rotation: 90 },
  ];
  d.lights = [{ id: "l", x: 3, y: 5, height: 2.6, intensity: 40, color: "#ffe4b8" }];
  return d;
};
const pos = (d: Design, id: string) => {
  const f = d.furniture.find((f) => f.id === id) ?? d.lights.find((l) => l.id === id)!;
  return [f.x, f.y];
};

describe("align and distribute", () => {
  it("aligns edges using rotated footprints", () => {
    const d = alignItems(room(), ["a", "b", "t"], "top");
    // Topmost edge: table a at y 0.6. The turned table is 2.4 deep: centre 0.6 + 1.2.
    expect(pos(d, "a")).toEqual([1, 1]);
    expect(pos(d, "b")).toEqual([2.3, 1]);
    expect(pos(d, "t")).toEqual([4, 1.8]);
    const r = alignItems(room(), ["a", "c"], "right");
    expect(pos(r, "a")).toEqual([6, 1]);
  });

  it("centres furniture and lamps on a line", () => {
    const d = alignItems(room(), ["a", "c", "l"], "centerX");
    // Selection spans x 0.6 .. 6.4, centre 3.5.
    expect(pos(d, "a")[0]).toBe(3.5);
    expect(pos(d, "c")[0]).toBe(3.5);
    expect(pos(d, "l")).toEqual([3.5, 5]);
  });

  it("spaces items with equal gaps, outer ones fixed", () => {
    const d = distributeItems(room(), ["a", "b", "c"], "x");
    // Span 0.6 .. 6.4 = 5.8, three 0.8 tables = 2.4, two gaps of 1.7.
    expect(pos(d, "a")).toEqual([1, 1]);
    expect(pos(d, "b")).toEqual([3.5, 1.6]);
    expect(pos(d, "c")).toEqual([6, 1.2]);
  });

  it("ignores walls and needs enough items", () => {
    const d = room();
    expect(alignable(d, ["a", "l", "wall-x"])).toBe(2);
    expect(alignItems(d, ["a"], "left")).toBe(d);
    expect(distributeItems(d, ["a", "b"], "x")).toBe(d);
  });
});
