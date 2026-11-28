import { describe, expect, it } from "vitest";
import { CATALOG, KITCHEN_IDS } from "./catalog";
import { createExample } from "./examples";
import {
  checked,
  clone,
  collisionWarnings,
  furnitureSpan,
  quantities,
  type Furniture,
} from "./model";

const cafe = () => clone(createExample("cafe").designs[0]);
const item = (id: string, catalogId: string, x: number, y: number, extra: Partial<Furniture> = {}): Furniture => ({
  id,
  catalogId,
  x,
  y,
  rotation: 0,
  ...extra,
});
const clash = (d: ReturnType<typeof cafe>, a: string, b: string) =>
  collisionWarnings(d).some(
    (w) => w.kind === "overlap" && w.ids.includes(a) && w.ids.includes(b),
  );

describe("kitchen catalog", () => {
  it("has eight kitchen units with worktops at the same height", () => {
    expect(KITCHEN_IDS.size).toBe(8);
    for (const id of ["kbase", "ksink", "krange", "kdish"])
      expect(CATALOG.find((c) => c.id === id)!.height).toBe(0.9);
  });

  it("wall-hung units start above the floor and scale with their height", () => {
    expect(furnitureSpan(item("a", "kwall", 0, 0))).toEqual({ bottom: 1.45, top: 2.2 });
    expect(furnitureSpan(item("b", "kbase", 0, 0))).toEqual({ bottom: 0, top: 0.9 });
    const tall = furnitureSpan(item("c", "kwall", 0, 0, { height: 4.4 }));
    expect(tall.bottom).toBeCloseTo(2.9, 12);
  });

  it("a wall cabinet above a base cabinet is not a clash, two base cabinets are", () => {
    const d = cafe();
    d.furniture = [
      item("base", "kbase", 3, 4),
      item("wall", "kwall", 3, 3.88),
      item("base2", "kbase", 3.2, 4),
    ];
    checked(d);
    expect(clash(d, "base", "wall")).toBe(false);
    expect(clash(d, "base", "base2")).toBe(true);
    // The hood over the range is fine too.
    d.furniture = [item("range", "krange", 3, 4), item("hood", "khood", 3, 3.95)];
    expect(clash(d, "range", "hood")).toBe(false);
  });

  it("adds kitchen prices to the furniture budget", () => {
    const d = cafe(),
      before = quantities(d).furniture;
    d.furniture.push(item("s", "ksink", 3, 4), item("f", "kfridge", 5, 4));
    expect(quantities(d).furniture - before).toBe(98000 + 189000);
  });
});
