import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { ghostWalls, wallFacings } from "./walls";
import type { Design } from "./model";

/** Two rooms side by side: 0..4 and 4..8 by 0..5, with a partition at x = 4. */
const twoRooms = (): Design => {
  const d = createExample("blank").designs[0];
  d.vertices = [
    { id: "a", x: 0, y: 0 }, { id: "b", x: 4, y: 0 }, { id: "c", x: 8, y: 0 },
    { id: "e", x: 8, y: 5 }, { id: "f", x: 4, y: 5 }, { id: "g", x: 0, y: 5 },
  ];
  d.walls = [
    ["north1", "a", "b"], ["north2", "b", "c"], ["east", "c", "e"], ["south2", "e", "f"],
    ["south1", "f", "g"], ["west", "g", "a"], ["part", "b", "f"],
  ].map(([id, a, b]) => ({ id, a, b, thickness: 0.2, height: 2.8, material: d.wallMaterial }));
  d.openings = [];
  d.furniture = [];
  return d;
};

describe("wall views", () => {
  it("knows outside walls and which way they face", () => {
    const f = Object.fromEntries(wallFacings(twoRooms()).map((w) => [w.id, w.out]));
    expect(f.part).toBeNull(); // rooms on both sides
    expect(f.north1!.y).toBeCloseTo(-1);
    expect(f.south1!.y).toBeCloseTo(1);
    expect(f.east!.x).toBeCloseTo(1);
    expect(f.west!.x).toBeCloseTo(-1);
  });

  it("auto: ghosts the outside walls facing the camera and walls in the way", () => {
    const d = twoRooms(),
      f = wallFacings(d);
    // Camera south-east of the building, looking at the left room.
    const g = ghostWalls("auto", d, f, { x: 12, y: 10 }, { x: 2, y: 2.5 });
    expect([...g].sort()).toEqual(["east", "part", "south1", "south2"]);
    // From the north-west the other side opens up instead.
    const h = ghostWalls("auto", d, f, { x: -4, y: -4 }, { x: 6, y: 2.5 });
    expect([...h].sort()).toEqual(["north1", "north2", "part", "west"]);
  });

  it("other views", () => {
    const d = twoRooms(),
      f = wallFacings(d),
      eye = { x: 12, y: 10 },
      t = { x: 4, y: 2.5 };
    expect([...ghostWalls("inner", d, f, eye, t)]).toEqual(["part"]);
    expect(ghostWalls("ghost", d, f, eye, t).size).toBe(7);
    expect(ghostWalls("full", d, f, eye, t).size).toBe(0);
    expect(ghostWalls("low", d, f, eye, t).size).toBe(0);
  });
});
