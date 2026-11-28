import { describe, expect, it } from "vitest";
import { CUSTOM_CATALOG } from "./catalog";
import { createExample } from "./examples";
import {
  addLevel,
  copyWalls,
  designQuantities,
  exportSVG,
  levelView,
  withLevel,
  GROUND,
} from "./model";
import { clientSheetHTML } from "./sheet";
import { floorSeats, seatLabel } from "./seats";

const cafe = () => createExample("cafe").designs[0];
const money = (c: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    c / 100,
  );

describe("client sheet", () => {
  it("has the plan, render, rooms and the same total as the app", () => {
    const d = cafe(),
      html = clientSheetHTML({
        projectName: "The Sunday Cafe",
        design: d,
        render: "data:image/png;base64,AAAA",
        date: "27 Nov 2026",
      });
    expect(html).toContain("@page { size: A4 landscape");
    // Seats per room and in the header.
    const seats = floorSeats(d).total;
    expect(seats).toBeGreaterThan(0);
    expect(html).toContain("<th class=\"n\">Seats</th>");
    expect(html).toContain(`m² total floor area · ${seatLabel(seats)}`);
    expect(html).toContain("data:image/svg+xml");
    expect(html).toContain('src="data:image/png;base64,AAAA"');
    expect(html).toContain("The Sunday Cafe");
    expect(html).toContain(money(designQuantities(d).total));
    expect(html).not.toContain("<th>Floor</th>"); // single floor
  });

  it("lists every floor and says when there is no render", () => {
    let d = addLevel(cafe());
    const id = d.levels![0].id;
    d = withLevel(d, id, copyWalls(levelView(d, GROUND), levelView(d, id)));
    const html = clientSheetHTML({ projectName: "P", design: d, date: "x" });
    expect(html.match(/<figure class="plan">/g)).toHaveLength(2);
    expect(html).toContain("<th>Floor</th>");
    expect(html).toContain("Floor 1");
    expect(html).toContain("Open the 3D view to include a render");
    expect(html).toContain(money(designQuantities(d).total));
  });

  it("escapes names", () => {
    const d = cafe();
    d.name = '<b>"x"</b>';
    const html = clientSheetHTML({ projectName: "A & B", design: d, date: "x" });
    expect(html).toContain("A &amp; B");
    expect(html).toContain("&lt;b&gt;&quot;x&quot;&lt;/b&gt;");
    expect(html).not.toContain('<b>"x"</b>');
  });

  it("plan export no longer crashes on uploaded catalog items", () => {
    const d = cafe();
    CUSTOM_CATALOG.push({
      id: "custom-glb",
      name: "Upload",
      category: "Custom",
      width: 1,
      depth: 1,
      height: 1,
      price: 100,
      color: "#123456",
      description: "",
    });
    try {
      d.furniture.push({ id: "fx", catalogId: "custom-glb", x: 5, y: 4, rotation: 0 });
      expect(exportSVG(d)).toContain('fill="#123456"');
    } finally {
      CUSTOM_CATALOG.length = 0;
    }
  });
});
