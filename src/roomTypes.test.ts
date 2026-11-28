import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import {
  GROUND,
  addLevel,
  copyWalls,
  detectRooms,
  exportProject,
  importProject,
  levelView,
  withLevel,
} from "./model";
import { clientSheetHTML } from "./sheet";

describe("room types", () => {
  it("are kept per floor and survive export/import", () => {
    const p = createExample("cafe");
    let d = addLevel(p.designs[0]);
    const up = d.levels![0].id;
    d = withLevel(d, up, copyWalls(levelView(d, GROUND), levelView(d, up)));
    const [groundRoom] = detectRooms(levelView(d, GROUND)),
      [upperRoom] = detectRooms(levelView(d, up));
    const g = levelView(d, GROUND);
    g.roomTypes = { [groundRoom.id]: "cafe" };
    d = withLevel(d, GROUND, g);
    const u = levelView(d, up);
    u.roomTypes = { [upperRoom.id]: "office" };
    d = withLevel(d, up, u);
    p.designs[0] = d;
    const back = importProject(exportProject(p)).designs[0];
    expect(levelView(back, GROUND).roomTypes).toEqual({ [groundRoom.id]: "cafe" });
    expect(levelView(back, up).roomTypes).toEqual({ [upperRoom.id]: "office" });
  });

  it("rejects unknown room types on import", () => {
    const p = createExample("cafe");
    (p.designs[0] as unknown as { roomTypes: unknown }).roomTypes = { x: "garage" };
    expect(() => importProject(JSON.stringify(p))).toThrow(/Invalid room types/);
  });

  it("the client sheet shows each room's type and area per type", () => {
    const d = createExample("cafe").designs[0],
      [room] = detectRooms(d);
    d.roomTypes = { [room.id]: "cafe" };
    const html = clientSheetHTML({ projectName: "P", design: d, date: "x" });
    expect(html).toContain("<th>Type</th>");
    expect(html).toContain("<td>Café</td>");
    expect(html).toContain(`Café ${room.area.toFixed(1)} m²`);
  });
});
