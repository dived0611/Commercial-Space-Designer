import { describe, expect, it } from "vitest";
import { BED_BATH_IDS, CATALOG } from "./catalog";
import { createExample } from "./examples";
import { clone, collisionWarnings, furnitureSpan, quantities, type Furniture } from "./model";

const item = (id: string, catalogId: string, x: number, y: number, rotation = 0): Furniture => ({
  id,
  catalogId,
  x,
  y,
  rotation,
});

describe("bedroom and bathroom catalog", () => {
  it("has seven bedroom and five bathroom items", () => {
    const of = (cat: string) => CATALOG.filter((c) => c.category === cat).length;
    expect(of("Bedroom")).toBe(7);
    expect(of("Bathroom")).toBe(5);
    expect(BED_BATH_IDS.size).toBe(12);
  });

  it("the towel radiator hangs 0.2 m above the floor", () => {
    expect(furnitureSpan(item("t", "towelrad", 0, 0))).toEqual({ bottom: 0.2, top: 1.4 });
  });

  it("a bed with nightstands touching it is not a clash", () => {
    const d = clone(createExample("cafe").designs[0]);
    // Double bed 1.6 wide at x = 5; nightstands 0.5 wide touching each side.
    d.furniture = [
      item("bed", "bed2", 5, 4),
      item("n1", "nightstand", 5 - 0.8 - 0.25, 3.2),
      item("n2", "nightstand", 5 + 0.8 + 0.25, 3.2),
    ];
    const overlaps = collisionWarnings(d).filter((w) => w.kind === "overlap");
    expect(overlaps).toEqual([]);
    expect(quantities(d).furniture).toBe(129000 + 2 * 19000);
  });
});
