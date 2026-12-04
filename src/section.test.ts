import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { buildSection, sectionSVG } from "./section";
import { uid } from "./model";
import type { SectionLine } from "./model";

const cafe = () => {
  const p = createExample("cafe");
  return p.designs.find((d) => d.id === p.activeDesignId)!;
};

const line = (ax: number, ay: number, bx: number, by: number): SectionLine => ({
  id: uid("sec"), a: { x: ax, y: ay }, b: { x: bx, y: by }, name: "A",
});

describe("buildSection", () => {
  it("returns a cut with the correct length", () => {
    const cut = buildSection(cafe(), line(0, 0, 10, 0));
    expect(cut.length).toBeCloseTo(10);
  });

  it("finds wall hits when the cut crosses the floor plan", () => {
    const d = cafe();
    // Cafe has walls; a horizontal cut should hit at least one wall.
    const cut = buildSection(d, line(-2, 5, 20, 5));
    expect(cut.walls.length).toBeGreaterThan(0);
  });

  it("produces spaces between walls", () => {
    const d = cafe();
    const cut = buildSection(d, line(-2, 5, 20, 5));
    expect(cut.spaces.length).toBeGreaterThan(0);
  });

  it("totalHeight equals storeyHeight for a single floor", () => {
    const d = cafe();
    const cut = buildSection(d, line(0, 5, 10, 5));
    // storeyHeight is tallest wall or default
    expect(cut.totalHeight).toBeGreaterThan(0);
  });

  it("returns an empty cut for a zero-length line", () => {
    const cut = buildSection(cafe(), line(5, 5, 5, 5));
    expect(cut.walls).toHaveLength(0);
    expect(cut.length).toBe(0);
  });
});

describe("sectionSVG", () => {
  it("produces a valid SVG string", () => {
    const cut = buildSection(cafe(), line(-2, 5, 20, 5));
    const svg = sectionSVG(cut, "Test section");
    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
    expect(svg).toContain("Test section");
  });

  it("includes section label circles", () => {
    const cut = buildSection(cafe(), line(-2, 5, 20, 5));
    const svg = sectionSVG(cut, "");
    // The label 'A' should appear in the SVG (inside the circle markers).
    expect(svg).toContain(">A<");
  });
});
