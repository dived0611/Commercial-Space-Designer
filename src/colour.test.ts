import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { duplicateEntities, exportProject, exportSVG, importProject, quantities, validateDesign } from "./model";

describe("object colour", () => {
  it("is saved, duplicated, exported and leaves the price alone", () => {
    const p = createExample("cafe"),
      d = p.designs.find((x) => x.id === p.activeDesignId)!,
      chair = d.furniture.find((f) => f.catalogId === "chair")!,
      before = quantities(d).total;
    chair.color = "#2f6f86";
    expect(validateDesign(d)).toEqual([]);
    expect(quantities(d).total).toBe(before);
    expect(exportSVG(d)).toContain('fill="#2f6f86"');
    const copy = duplicateEntities(d, [chair.id]);
    expect(copy.furniture.at(-1)!.color).toBe("#2f6f86");
    const back = importProject(exportProject(p)),
      again = back.designs.find((x) => x.id === p.activeDesignId)!;
    expect(again.furniture.find((f) => f.id === chair.id)!.color).toBe("#2f6f86");
  });

  it("rejects colours that are not hex", () => {
    const d = createExample("cafe").designs[0];
    d.furniture[0].color = "blue";
    expect(validateDesign(d)[0]).toMatch(/colour/);
  });
});
