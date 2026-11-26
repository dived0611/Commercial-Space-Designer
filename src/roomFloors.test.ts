import { describe, expect, it } from "vitest";
import { CUSTOM_MATERIALS } from "./catalog";
import { createExample } from "./examples";
import {
  checked,
  clone,
  detectRooms,
  exportProject,
  importProject,
  roomFloorMaterial,
} from "./model";

describe("per-room floor finishes", () => {
  const cafe = () => createExample("cafe");

  it("falls back to the project floor finish", () => {
    const d = cafe().designs[0],
      [room] = detectRooms(d);
    expect(roomFloorMaterial(d, room.id)).toBe(d.floorMaterial);
  });

  it("uses a room's own finish and survives export/import", () => {
    const p = cafe(),
      d = p.designs[0],
      [room] = detectRooms(d);
    d.roomFloors = { [room.id]: "oak" };
    checked(d);
    expect(roomFloorMaterial(d, room.id)).toBe("oak");
    const back = importProject(exportProject(p));
    expect(back.designs[0].roomFloors).toEqual({ [room.id]: "oak" });
  });

  it("still imports older files without the field", () => {
    const p = cafe();
    delete p.designs[0].roomFloors;
    expect(() => importProject(exportProject(p))).not.toThrow();
  });

  it("rejects unknown or malformed room floor finishes", () => {
    const d = clone(cafe().designs[0]),
      [room] = detectRooms(d);
    d.roomFloors = { [room.id]: "no-such-finish" };
    expect(() => checked(d)).toThrow(/Unknown finish/);
    const p = cafe();
    (p.designs[0] as unknown as { roomFloors: unknown }).roomFloors = [1];
    expect(() => importProject(JSON.stringify(p))).toThrow();
  });

  it("accepts uploaded textures on walls and room floors", () => {
    const d = clone(cafe().designs[0]),
      [room] = detectRooms(d);
    CUSTOM_MATERIALS.push({
      id: "custom-test",
      name: "Test",
      color: "#888888",
      roughness: 0.8,
      metalness: 0,
      price: 1000,
    } as (typeof CUSTOM_MATERIALS)[number]);
    try {
      d.walls.forEach((w) => (w.material = "custom-test"));
      d.roomFloors = { [room.id]: "custom-test" };
      expect(() => checked(d)).not.toThrow();
    } finally {
      CUSTOM_MATERIALS.length = 0;
    }
  });
});
