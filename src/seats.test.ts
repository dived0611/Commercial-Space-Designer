import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { addLevel, detectRooms, levelIds, levelView, withLevel, type Design } from "./model";
import { designSeats, floorSeats, seatLabel, seatsOf } from "./seats";

const cafe = (): Design => {
  const p = createExample("cafe");
  return p.designs.find((d) => d.id === p.activeDesignId)!;
};
const f = (catalogId: string, x: number, y: number, width?: number) => ({
  id: `${catalogId}-${x}-${y}`,
  catalogId,
  x,
  y,
  rotation: 0,
  ...(width ? { width } : {}),
});

describe("seat count", () => {
  it("counts single seats as one and benches by their width", () => {
    expect(seatsOf(f("chair", 0, 0))).toBe(1);
    expect(seatsOf(f("banquette", 0, 0))).toBe(4); // 2.4 m
    expect(seatsOf(f("banquette", 0, 0, 1.2))).toBe(2);
    expect(seatsOf(f("bench", 0, 0, 0.3))).toBe(1); // never zero
    expect(seatsOf(f("sofa3", 0, 0))).toBe(3);
    expect(seatsOf(f("sofaL", 0, 0))).toBe(5);
    expect(seatsOf(f("bistro", 0, 0))).toBe(0);
    expect(seatsOf(f("personSeated", 0, 0))).toBe(0);
  });

  it("gives each room its seats and area per seat", () => {
    const d = cafe(),
      [room] = detectRooms(d),
      expected = d.furniture.reduce((s, x) => s + seatsOf(x), 0);
    const s = floorSeats(d);
    expect(s.rooms[0]).toMatchObject({ id: room.id, seats: expected });
    expect(s.rooms[0].perSeat).toBeCloseTo(room.area / expected);
    expect(s.outside).toBe(0);
    expect(s.total).toBe(expected);
    expect(seatLabel(1)).toBe("1 seat");
    expect(seatLabel(12)).toBe("12 seats");
  });

  it("counts seats outside rooms separately and adds up every floor", () => {
    const d = cafe(),
      before = floorSeats(d).total;
    d.furniture.push(f("gardenBench", 30, 30));
    expect(floorSeats(d)).toMatchObject({ outside: 3, total: before + 3 }); // 1.5 m bench
    const base = addLevel(d),
      up = levelIds(base)[1],
      view = levelView(base, up);
    view.furniture = [f("chair", 1, 1), f("chair", 2, 1)];
    expect(designSeats(withLevel(base, up, view))).toBe(before + 3 + 2);
  });
});
