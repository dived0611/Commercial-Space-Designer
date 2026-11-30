import { describe, expect, it } from "vitest";
import { CATALOG, GARAGE_IDS, LAUNDRY_IDS, isUncosted } from "./catalog";
import { createExample } from "./examples";
import { collisionWarnings, furnitureSpan, quantities, validateDesign, type Design } from "./model";
import { seatsOf } from "./seats";

const room = (): Design => {
  const d = createExample("blank").designs[0];
  d.vertices = [
    { id: "v1", x: 0, y: 0 },
    { id: "v2", x: 6, y: 0 },
    { id: "v3", x: 6, y: 7 },
    { id: "v4", x: 0, y: 7 },
  ];
  d.walls = [["v1", "v2"], ["v2", "v3"], ["v3", "v4"], ["v4", "v1"]].map(([a, b], i) => ({
    id: `w${i}`, a, b, thickness: 0.2, height: 2.8, material: d.wallMaterial,
  }));
  d.openings = [];
  d.furniture = [];
  d.lights = [];
  return d;
};

describe("garage and laundry", () => {
  it("adds a garage and a laundry category", () => {
    expect([...GARAGE_IDS]).toEqual(["car", "bicycle", "workbench", "toolWall", "garageShelf", "toolChest"]);
    expect([...LAUNDRY_IDS]).toEqual(["washer", "dryer", "washerDryer", "utilitySink", "ironingBoard", "laundryBasket"]);
    for (const id of [...GARAGE_IDS, ...LAUNDRY_IDS]) expect(seatsOf({ id: "x", catalogId: id, x: 0, y: 0, rotation: 0 })).toBe(0);
  });

  it("never prices the car but still checks it for clashes", () => {
    const d = room();
    d.furniture.push(
      { id: "car", catalogId: "car", x: 3, y: 3.5, rotation: 0 },
      { id: "bike", catalogId: "bicycle", x: 3, y: 3.5, rotation: 0 }, // parked in the car
      { id: "wm", catalogId: "washer", x: 0.5, y: 0.5, rotation: 0 },
    );
    expect(validateDesign(d)).toEqual([]);
    expect(isUncosted("car")).toBe(true);
    const q = quantities(d);
    expect(q.schedule.map((r) => r.catalogId).sort()).toEqual(["bicycle", "washer"]);
    expect(q.furniture).toBe(45000 + 59000);
    expect(collisionWarnings(d).some((w) => w.ids.includes("car") && w.ids.includes("bike"))).toBe(true);
  });

  it("hangs the pegboard on the wall above the workbench", () => {
    const tool = CATALOG.find((c) => c.id === "toolWall")!;
    expect(tool.wall).toBe(true);
    const d = room();
    d.furniture.push(
      { id: "bench", catalogId: "workbench", x: 3, y: 0.46, rotation: 0 },
      { id: "peg", catalogId: "toolWall", x: 3, y: 0.13, rotation: 0 },
    );
    expect(furnitureSpan(d.furniture[1]).bottom).toBe(1);
    expect(collisionWarnings(d).filter((w) => w.kind === "overlap")).toEqual([]);
  });
});
