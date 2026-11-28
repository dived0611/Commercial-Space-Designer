/* Seat count and occupancy density per room.
 * A seat belongs to the room that contains its centre. Single seats count as
 * one; benches, banquettes and sofas count by their (possibly resized) width.
 * Tables, people figures and custom uploads seat nobody. */
import {
  detectRooms,
  furnitureSize,
  levelIds,
  levelView,
  pointInside,
  type Design,
  type Furniture,
} from "./model";

/** Items that seat a fixed number of people. */
const FIXED: Record<string, number> = {
  chair: 1,
  lounge: 1,
  stool: 1,
  deskchair: 1,
  officeChair: 1,
  lounger: 1,
  sofaL: 5,
};
/** Linear seating: metres of width per seat. */
const PITCH: Record<string, number> = {
  banquette: 0.6,
  bench: 0.5,
  gardenBench: 0.5,
  sofa3: 0.7,
};

export function seatsOf(f: Furniture) {
  const fixed = FIXED[f.catalogId];
  if (fixed) return fixed;
  const pitch = PITCH[f.catalogId];
  if (!pitch) return 0;
  return Math.max(1, Math.floor(furnitureSize(f).width / pitch + 1e-9));
}

export type RoomSeats = {
  id: string;
  name: string;
  area: number;
  seats: number;
  /** m² of floor per seat; null when the room has no seats. */
  perSeat: number | null;
};

/** Seats of one floor, per room, plus seats outside any room (terraces). */
export function floorSeats(d: Design) {
  const rooms = detectRooms(d),
    count = new Map(rooms.map((r) => [r.id, 0]));
  let outside = 0;
  for (const f of d.furniture) {
    const n = seatsOf(f);
    if (!n) continue;
    const room = rooms.find((r) => pointInside(f, r.points));
    if (room) count.set(room.id, count.get(room.id)! + n);
    else outside += n;
  }
  const perRoom: RoomSeats[] = rooms.map((r) => {
    const seats = count.get(r.id)!;
    return { id: r.id, name: r.name, area: r.area, seats, perSeat: seats ? r.area / seats : null };
  });
  return {
    rooms: perRoom,
    outside,
    total: perRoom.reduce((s, r) => s + r.seats, 0) + outside,
  };
}

/** Total seats over every floor of a design. */
export const designSeats = (d: Design) =>
  levelIds(d).reduce((s, id) => s + floorSeats(levelView(d, id)).total, 0);

/** "12 seats", "1 seat". */
export const seatLabel = (n: number) => `${n} ${n === 1 ? "seat" : "seats"}`;
