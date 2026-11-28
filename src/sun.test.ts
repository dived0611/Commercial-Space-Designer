import { describe, expect, it } from "vitest";
import { clock, sunAt } from "./sun";
import { createExample } from "./examples";
import { exportProject, importProject, validateDesign } from "./model";

describe("time of day", () => {
  it("rises in the east, is south and highest at noon, sets in the west", () => {
    const morning = sunAt(7),
      noon = sunAt(12),
      evening = sunAt(17);
    expect(morning.dir[0]).toBeGreaterThan(0.5); // east = +x
    expect(evening.dir[0]).toBeLessThan(-0.5); // west = -x
    expect(noon.dir[0]).toBeCloseTo(0);
    expect(noon.dir[2]).toBeGreaterThan(0); // south = +z (plan down)
    expect(noon.elevation).toBeCloseTo(65);
    expect(noon.elevation).toBeGreaterThan(morning.elevation);
    for (const s of [morning, noon, evening])
      expect(Math.hypot(...s.dir)).toBeCloseTo(1);
  });

  it("is warm at dusk and dark at night", () => {
    expect(sunAt(12).day).toBe(1);
    expect(sunAt(20.5).day).toBe(0);
    expect(sunAt(12).sunColor).toBe("#fff0d5");
    expect(sunAt(19).sunColor).toBe("#ff9447"); // sunset
    expect(sunAt(18).elevation).toBeGreaterThan(10); // still golden daylight
    expect(sunAt(21).background).toBe("#1f2633");
    expect(clock(6.5)).toBe("06:30");
    expect(clock(13.25)).toBe("13:15");
  });

  it("is saved with the design and validated", () => {
    const p = createExample("cafe"),
      d = p.designs[0];
    d.lighting.sunHour = 8.5;
    expect(validateDesign(d)).toEqual([]);
    expect(importProject(exportProject(p)).designs[0].lighting.sunHour).toBe(8.5);
    d.lighting.sunHour = 23;
    expect(validateDesign(d)[0]).toMatch(/Lighting/);
  });
});
