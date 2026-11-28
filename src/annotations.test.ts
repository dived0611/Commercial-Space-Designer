import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { CATALOG, isPerson } from "./catalog";
import {
  addLevel,
  collisionWarnings,
  deleteEntities,
  dimensionLabel,
  duplicateEntities,
  exportProject,
  exportSVG,
  importProject,
  levelIds,
  levelView,
  quantities,
  validateDesign,
  withLevel,
  type Design,
} from "./model";

const cafe = (): Design => {
  const p = createExample("cafe");
  return p.designs.find((d) => d.id === p.activeDesignId)!;
};

describe("dimension lines", () => {
  it("are validated, printed in the SVG and survive export/import", () => {
    const d = cafe();
    d.dimensions = [{ id: "dim-1", a: { x: 0, y: -0.6 }, b: { x: 4.2, y: -0.6 } }];
    expect(validateDesign(d)).toEqual([]);
    expect(dimensionLabel(4.2)).toBe("4.20 m");
    const svg = exportSVG(d);
    expect(svg).toContain('data-id="dim-1"');
    expect(svg).toContain("4.20 m");
    const p = createExample("cafe");
    p.designs[0] = d;
    p.activeDesignId = d.id;
    expect(importProject(exportProject(p)).designs[0].dimensions).toEqual(d.dimensions);
  });

  it("rejects bad dimension lines", () => {
    const d = cafe();
    d.dimensions = [{ id: "dim-1", a: { x: 1, y: 1 }, b: { x: 1.01, y: 1 } }];
    expect(validateDesign(d)[0]).toMatch(/Dimension/);
    d.dimensions = [{ id: "dim-1", a: { x: 1, y: 1 }, b: { x: NaN, y: 1 } }];
    expect(validateDesign(d)[0]).toMatch(/Dimension/);
    d.dimensions = [{ id: d.walls[0].id, a: { x: 0, y: 0 }, b: { x: 2, y: 0 } }];
    expect(validateDesign(d)[0]).toMatch(/unique/);
  });

  it("delete and duplicate like other plan objects", () => {
    const d = cafe();
    d.dimensions = [{ id: "dim-1", a: { x: 0, y: -0.5 }, b: { x: 3, y: -0.5 } }];
    const two = duplicateEntities(d, ["dim-1"]);
    expect(two.dimensions).toHaveLength(2);
    expect(two.dimensions![1].a).toEqual({ x: 0.5, y: 0 });
    expect(deleteEntities(two, ["dim-1"]).dimensions).toHaveLength(1);
  });

  it("belong to their own floor", () => {
    const base = addLevel(cafe()),
      up = levelIds(base)[1],
      view = levelView(base, up);
    view.dimensions = [{ id: "dim-up", a: { x: 0, y: 0 }, b: { x: 2, y: 0 } }];
    const d = withLevel(base, up, view);
    expect(levelView(d, up).dimensions).toHaveLength(1);
    expect(levelView(d, "ground").dimensions).toBeUndefined();
    expect(validateDesign(d)).toEqual([]);
  });
});

describe("people figures", () => {
  it("are in the catalog with no price", () => {
    const people = CATALOG.filter((c) => c.category === "People");
    expect(people.length).toBeGreaterThanOrEqual(4);
    expect(people.every((c) => c.price === 0 && isPerson(c.id))).toBe(true);
  });

  it("never cost money, count as furniture, or clash", () => {
    const d = cafe(),
      before = quantities(d),
      chair = d.furniture.find((f) => f.catalogId === "chair")!;
    // A seated figure exactly on a chair, and one standing in the room.
    d.furniture.push(
      { id: "p1", catalogId: "personSeated", x: chair.x, y: chair.y, rotation: chair.rotation },
      { id: "p2", catalogId: "personStanding", x: 5, y: 4, rotation: 0 },
    );
    expect(validateDesign(d)).toEqual([]);
    const after = quantities(d);
    expect(after.total).toBe(before.total);
    expect(after.furnitureCount).toBe(before.furnitureCount);
    expect(after.schedule.some((r) => isPerson(r.catalogId))).toBe(false);
    expect(collisionWarnings(d).some((w) => w.ids.includes("p1") || w.ids.includes("p2"))).toBe(false);
  });
});
