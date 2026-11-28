import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { addWall, checked, clone, lightKind, nearestWallFace, type Light } from "./model";

const room = () => {
  let d = createExample("blank").designs[0];
  for (const [a, b] of [
    [{ x: 0, y: 0 }, { x: 6, y: 0 }],
    [{ x: 6, y: 0 }, { x: 6, y: 4 }],
    [{ x: 6, y: 4 }, { x: 0, y: 4 }],
    [{ x: 0, y: 4 }, { x: 0, y: 0 }],
  ])
    d = addWall(d, a, b);
  return clone(d);
};

describe("lamp types", () => {
  it("older lamps are pendants", () => {
    expect(lightKind({ id: "l", x: 0, y: 0, height: 2.6, intensity: 40, color: "#ffffff" })).toBe("pendant");
  });

  it("finds the wall face a wall lamp hangs on, facing into the room", () => {
    const d = room(),
      face = nearestWallFace(d, { x: 3, y: 0.4 })!;
    // Back wall centreline y = 0, thickness 0.18: face at y = 0.09, normal +y.
    expect(face.y).toBeCloseTo(0.09, 9);
    expect(face.nx).toBeCloseTo(0, 9);
    expect(face.ny).toBeCloseTo(1, 9);
    const side = nearestWallFace(d, { x: 5.7, y: 2 })!;
    expect(side.x).toBeCloseTo(6 - 0.09, 9);
    expect(side.nx).toBeCloseTo(-1, 9);
    expect(nearestWallFace(d, { x: 3, y: 2 })).toBeNull(); // too far from any wall
  });

  it("validates lamp types", () => {
    const d = room(),
      lamp: Light = { id: "l", x: 3, y: 0.16, height: 1.8, intensity: 25, color: "#ffe4b8", kind: "wall" };
    d.lights.push(lamp);
    expect(() => checked(d)).not.toThrow();
    (d.lights[0] as { kind: string }).kind = "torch";
    expect(() => checked(d)).toThrow(/Light requires/);
  });
});
