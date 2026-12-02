import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import {
  addLevel,
  detectRooms,
  GROUND,
  levelElevation,
  levelIds,
  levelName,
  levelView,
  MAX_FLOORS,
  repeatLevel,
  validateDesign,
} from "./model";

const cafe = () => {
  const p = createExample("cafe");
  return p.designs.find((d) => d.id === p.activeDesignId)!;
};

describe("towers", () => {
  it("allows up to 60 floors", () => {
    expect(MAX_FLOORS).toBe(60);
  });

  it("repeats a floor straight above it with new IDs and its room data", () => {
    const d = cafe(),
      [room] = detectRooms(d);
    d.roomNames = { [room.id]: "Office" };
    d.roomTypes = { [room.id]: "office" };
    const t = repeatLevel(d, GROUND, 5),
      ids = levelIds(t);
    expect(ids).toHaveLength(6);
    expect(ids.slice(1).map((id) => levelName(t, id))).toEqual(["Floor 1", "Floor 2", "Floor 3", "Floor 4", "Floor 5"]);
    const top = levelView(t, ids[5]);
    expect(top.walls).toHaveLength(d.walls.length);
    expect(top.furniture).toHaveLength(d.furniture.length);
    expect(top.walls[0].id).not.toBe(d.walls[0].id);
    const [copy] = detectRooms(top);
    expect(copy.name).toBe("Office");
    expect(top.roomTypes?.[copy.id]).toBe("office");
    expect(copy.area).toBeCloseTo(room.area);
    expect(validateDesign(t)).toEqual([]);
    // Each floor sits one floor-to-floor height above the last.
    expect(levelElevation(t, ids[5])).toBeCloseTo(5 * levelElevation(t, ids[1]));
  });

  it("inserts copies above the source floor and renumbers default names", () => {
    let d = addLevel(addLevel(cafe()));
    const [, first, roof] = levelIds(d);
    d = { ...d, levels: d.levels!.map((l) => (l.id === roof ? { ...l, name: "Roof" } : l)) };
    const t = repeatLevel(d, first, 2),
      names = levelIds(t).map((id) => levelName(t, id));
    expect(names).toEqual(["Ground floor", "Floor 1", "Floor 2", "Floor 3", "Roof"]);
  });

  it("refuses to go past the floor limit", () => {
    expect(() => repeatLevel(cafe(), GROUND, 60)).toThrow(/Limit: 60 floors/);
  });
});
