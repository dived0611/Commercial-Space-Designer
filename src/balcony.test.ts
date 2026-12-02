import { describe, expect, it } from "vitest";
import { BALCONY_IDS } from "./catalog";
import { createExample } from "./examples";
import { collisionWarnings, quantities, validateDesign } from "./model";

describe("balcony", () => {
  it("has a slab and two railings", () => {
    expect([...BALCONY_IDS]).toEqual(["balconySlab", "glassRailing", "steelRailing"]);
  });

  it("lets railings and furniture stand on the slab without clashes, and prices them", () => {
    const d = createExample("blank").designs[0];
    d.furniture = [
      { id: "slab", catalogId: "balconySlab", x: 3, y: 6, rotation: 0 },
      { id: "rail", catalogId: "glassRailing", x: 3, y: 6.7, rotation: 0, width: 3 },
      { id: "side", catalogId: "steelRailing", x: 1.55, y: 6, rotation: 90, width: 1.4 },
      { id: "seat", catalogId: "lounge", x: 3, y: 5.9, rotation: 0 },
    ];
    expect(validateDesign(d)).toEqual([]);
    expect(collisionWarnings(d)).toEqual([]);
    expect(quantities(d).furniture).toBe(210000 + 68000 + 42000 + 48000);
  });
});
