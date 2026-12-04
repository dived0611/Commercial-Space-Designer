import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { exportDXF } from "./dxf";

const cafe = () => {
  const p = createExample("cafe");
  return p.designs.find((d) => d.id === p.activeDesignId)!;
};

describe("exportDXF", () => {
  it("produces a valid DXF R2000 header", () => {
    const dxf = exportDXF(cafe());
    expect(dxf).toContain("AC1015");
    expect(dxf).toContain("SECTION");
    expect(dxf).toContain("ENDSEC");
    expect(dxf.trimEnd()).toMatch(/\n0\nEOF\s*$/);
  });

  it("includes a LAYER table with wall and furniture layers", () => {
    const dxf = exportDXF(cafe());
    expect(dxf).toContain("0-WALLS");
    expect(dxf).toContain("0-FURNITURE");
    expect(dxf).toContain("0-ROOMS");
    expect(dxf).toContain("0-DIMENSIONS");
  });

  it("contains LWPOLYLINE entities (wall outlines)", () => {
    const dxf = exportDXF(cafe());
    expect(dxf).toContain("LWPOLYLINE");
  });

  it("contains TEXT entities (room labels)", () => {
    const dxf = exportDXF(cafe());
    expect(dxf).toContain("TEXT");
  });

  it("single-floor design uses '0' as layer prefix", () => {
    const dxf = exportDXF(cafe());
    expect(dxf).toContain("0-WALLS");
    expect(dxf).not.toContain("GF-WALLS");
  });

  it("flips Y so plan-down becomes DXF-up (a wall at y>0 has negative DXF Y)", () => {
    const d = cafe();
    const dxf = exportDXF(d);
    // Find a LINE in the DXF; group code 20 (Y1) should appear as a negative number
    // since all cafe walls are below y=0 in plan coordinates.
    // We just verify the DXF contains at least one negative Y value.
    const lines = dxf.split("\n");
    let foundNeg = false;
    for (let i = 0; i < lines.length - 1; i++) {
      if (lines[i].trim() === "20" && parseFloat(lines[i + 1]) < 0) {
        foundNeg = true;
        break;
      }
    }
    expect(foundNeg).toBe(true);
  });
});
