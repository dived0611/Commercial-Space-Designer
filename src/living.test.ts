import { describe, expect, it } from "vitest";
import { CATALOG, LIVING_IDS } from "./catalog";
import { createExample } from "./examples";
import { canOccupy, clone, collisionWarnings, quantities, type Furniture } from "./model";

const item = (id: string, catalogId: string, x: number, y: number): Furniture => ({
  id,
  catalogId,
  x,
  y,
  rotation: 0,
});

describe("living room and dining catalog", () => {
  it("has seven living-room and three dining items", () => {
    const of = (cat: string) => CATALOG.filter((c) => c.category === cat).length;
    expect(of("Living")).toBe(7);
    expect(of("Dining")).toBe(3);
    expect(LIVING_IDS.size).toBe(10);
  });

  it("a coffee table on the round rug in front of a sofa is fine", () => {
    const d = clone(createExample("cafe").designs[0]);
    d.furniture = [
      item("rug", "rugRound", 5, 4),
      item("sofa", "sofa3", 5, 2.9),
      item("table", "coffee", 5, 4),
    ];
    expect(collisionWarnings(d).filter((w) => w.kind === "overlap")).toEqual([]);
    // The rug does not block walking; the coffee table does.
    expect(canOccupy(d, { x: 5.95, y: 4.6 })).toBe(true);
    expect(canOccupy(d, { x: 5, y: 4 })).toBe(false);
    expect(quantities(d).furniture).toBe(38000 + 189000 + 39000);
  });
});
