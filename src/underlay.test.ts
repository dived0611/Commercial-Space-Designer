import { describe, expect, it } from "vitest";
import { calibrateUnderlay, createUnderlay, isUnderlay } from "./underlay";

const base = () => createUnderlay("data:image/jpeg;base64,AAAA", 1000, 500);

describe("plan image underlay", () => {
  it("starts 10 m wide at the origin", () => {
    const u = base();
    expect(u.width * u.scale).toBeCloseTo(10, 9);
    expect(u.height * u.scale).toBeCloseTo(5, 9);
    expect([u.x, u.y]).toEqual([0, 0]);
  });

  it("calibrates so the picked line becomes the real length", () => {
    const u = base(),
      a = { x: 2, y: 1 },
      b = { x: 4, y: 1 }; // 2 m on screen, really 5 m
    const c = calibrateUnderlay(u, a, b, 5);
    expect(c.width * c.scale).toBeCloseTo(25, 9);
    // The same image pixels now sit 5 m apart.
    const toPlan = (px: number, py: number) => ({
      x: c.x + px * c.scale,
      y: c.y + py * c.scale,
    });
    const pa = { x: (a.x - u.x) / u.scale, y: (a.y - u.y) / u.scale },
      pb = { x: (b.x - u.x) / u.scale, y: (b.y - u.y) / u.scale };
    const qa = toPlan(pa.x, pa.y),
      qb = toPlan(pb.x, pb.y);
    expect(Math.hypot(qb.x - qa.x, qb.y - qa.y)).toBeCloseTo(5, 9);
    // The first point stays fixed.
    expect(qa.x).toBeCloseTo(a.x, 9);
    expect(qa.y).toBeCloseTo(a.y, 9);
  });

  it("works on diagonal lines and when offset", () => {
    const u = { ...base(), x: -3, y: 7 },
      a = { x: 0, y: 0 },
      b = { x: 3, y: 4 }; // 5 m
    const c = calibrateUnderlay(u, a, b, 2.5);
    expect(c.scale).toBeCloseTo(u.scale / 2, 12);
    expect(c.x).toBeCloseTo(-1.5, 12);
    expect(c.y).toBeCloseTo(3.5, 12);
  });

  it("rejects degenerate input", () => {
    const u = base(),
      p = { x: 1, y: 1 };
    expect(() => calibrateUnderlay(u, p, p, 3)).toThrow(/two different/);
    expect(() => calibrateUnderlay(u, p, { x: 2, y: 1 }, 0)).toThrow(/greater/);
    expect(() => calibrateUnderlay(u, p, { x: 2, y: 1 }, NaN)).toThrow(
      /greater/,
    );
    expect(() => calibrateUnderlay(u, p, { x: 2, y: 1 }, 1e6)).toThrow(
      /between/,
    );
  });

  it("validates stored values", () => {
    expect(isUnderlay(base())).toBe(true);
    expect(isUnderlay({ ...base(), scale: 0 })).toBe(false);
    expect(isUnderlay({ ...base(), src: "https://x/y.png" })).toBe(false);
    expect(isUnderlay(null)).toBe(false);
  });
});
