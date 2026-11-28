/** What a room is used for: shown as a tint and label in the plan and as a
 * column and per-type totals in the client sheet. */
export const ROOM_TYPES = [
  { id: "living", label: "Living room", color: "#d9b77a" },
  { id: "kitchen", label: "Kitchen", color: "#e08f62" },
  { id: "dining", label: "Dining", color: "#d6a35c" },
  { id: "bedroom", label: "Bedroom", color: "#8fa6c8" },
  { id: "bathroom", label: "Bathroom", color: "#7fbcc1" },
  { id: "office", label: "Office", color: "#a29ac4" },
  { id: "hallway", label: "Hallway", color: "#b8b6aa" },
  { id: "storage", label: "Storage", color: "#9a958a" },
  { id: "outdoor", label: "Outdoor", color: "#8fb27a" },
  { id: "retail", label: "Shop", color: "#d79bb0" },
  { id: "cafe", label: "Café", color: "#c79a72" },
] as const;
export type RoomType = (typeof ROOM_TYPES)[number]["id"];
export const isRoomType = (v: unknown): v is RoomType =>
  ROOM_TYPES.some((t) => t.id === v);
export const roomType = (id: RoomType | undefined) =>
  ROOM_TYPES.find((t) => t.id === id);
