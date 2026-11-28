import { CUSTOM_MATERIALS, MATERIALS } from "./catalog";
import { roomType } from "./roomTypes";
import { floorSeats, seatLabel } from "./seats";
import {
  designQuantities,
  detectRooms,
  exportSVG,
  levelIds,
  levelName,
  levelView,
  roomFloorMaterial,
  type Design,
} from "./model";

/**
 * One printable A4 landscape page for a client: plan of every floor, the
 * current 3D view, a room list and the cost summary. It is plain HTML/CSS
 * so the browser's own "Save as PDF" makes the PDF (no library, offline).
 */
export function clientSheetHTML(opts: {
  projectName: string;
  design: Design;
  /** PNG data URL of the 3D view, if one is available. */
  render?: string;
  date: string;
}) {
  const { projectName, design, render, date } = opts,
    q = designQuantities(design),
    ids = levelIds(design),
    money = (cents: number) =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
      }).format(cents / 100),
    material = (id: string) =>
      [...MATERIALS, ...CUSTOM_MATERIALS].find((m) => m.id === id)?.name ?? id;

  const floors = ids.map((id) => {
    const view = levelView(design, id),
      rooms = detectRooms(view),
      seats = floorSeats(view);
    return {
      name: levelName(design, id),
      svg: exportSVG(view),
      area: rooms.reduce((s, r) => s + r.area, 0),
      rooms: rooms.map((r) => ({
        name: r.name,
        type: roomType(view.roomTypes?.[r.id])?.label ?? "",
        area: r.area,
        finish: material(roomFloorMaterial(view, r.id)),
        seats: seats.rooms.find((s) => s.id === r.id)?.seats ?? 0,
      })),
      seats: seats.total,
    };
  });
  const multi = floors.length > 1,
    totalSeats = floors.reduce((s, f) => s + f.seats, 0);

  const plans = floors
    .map(
      (f) => `<figure class="plan">
        <img alt="${esc(f.name)} plan" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(f.svg)}">
        <figcaption>${multi ? `${esc(f.name)} · ` : ""}${f.area.toFixed(2)} m²</figcaption>
      </figure>`,
    )
    .join("");

  const roomRows = floors
    .flatMap((f) =>
      f.rooms.map(
        (r) =>
          `<tr>${multi ? `<td>${esc(f.name)}</td>` : ""}<td>${esc(r.name)}</td><td>${esc(r.type)}</td><td>${esc(r.finish)}</td><td class="n">${r.seats || ""}</td><td class="n">${r.area.toFixed(2)} m²</td></tr>`,
      ),
    )
    .join("");

  // Area per room type, e.g. "Bedroom 24.0 m² · Bathroom 6.5 m²".
  const byType = new Map<string, number>();
  for (const f of floors)
    for (const r of f.rooms)
      if (r.type) byType.set(r.type, (byType.get(r.type) ?? 0) + r.area);
  const typeTotals = [...byType]
    .map(([t, a]) => `${esc(t)} ${a.toFixed(1)} m²`)
    .join(" · ");
  const costs: [string, number][] = [
    ["Furniture & fixtures", q.furniture],
    ["Floor finishes", q.floor],
    ["Wall finishes", q.wall],
    ["Doors & windows", q.openings],
  ];

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${esc(projectName)} – ${esc(design.name)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body { font: 9pt/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; color: #2f3529;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet { width: 277mm; height: 190mm; display: grid; gap: 5mm;
           grid-template-columns: 1.35fr 1fr; grid-template-rows: auto 1fr auto; }
  header { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: end;
           border-bottom: 0.6mm solid #55623f; padding-bottom: 2.5mm; }
  header h1 { margin: 0; font: 600 18pt/1.1 Georgia, serif; color: #3f4c31; }
  header p { margin: 1mm 0 0; color: #7d8770; }
  header .meta { text-align: right; color: #7d8770; }
  .plans { display: grid; gap: 3mm; grid-template-columns: repeat(${Math.min(floors.length, 2)}, 1fr);
           align-content: start; min-height: 0; }
  .plan { margin: 0; border: 0.3mm solid #dfe4d4; border-radius: 1.5mm; padding: 2mm; background: #fbfbf7; }
  .plan img { display: block; width: 100%; height: ${floors.length > 2 ? 62 : floors.length > 1 ? 128 : 140}mm; object-fit: contain; }
  figcaption { color: #6c765f; font-size: 8pt; margin-top: 1mm; }
  .side { display: flex; flex-direction: column; gap: 4mm; min-height: 0; }
  .render { width: 100%; height: 62mm; object-fit: cover; border-radius: 1.5mm; background: #ecebe3; }
  .norender { height: 62mm; display: grid; place-items: center; color: #9aa38b; border: 0.3mm dashed #d5dbc8; border-radius: 1.5mm; }
  h2 { margin: 0 0 1.5mm; font: 600 7pt/1 system-ui, sans-serif; letter-spacing: .12em; color: #8a9579; text-transform: uppercase; }
  table { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
  td, th { padding: 1.1mm 1.5mm; border-bottom: 0.2mm solid #e6eadc; text-align: left; }
  th { font-weight: 600; color: #6c765f; font-size: 7.5pt; }
  .n { text-align: right; white-space: nowrap; }
  .types { margin: 1.5mm 0 0; color: #6c765f; font-size: 7.5pt; }
  .total td { border-bottom: 0; border-top: 0.5mm solid #55623f; font-weight: 700; font-size: 10.5pt; color: #3f4c31; }
  footer { grid-column: 1 / -1; color: #9aa38b; font-size: 7pt; border-top: 0.2mm solid #e6eadc; padding-top: 1.5mm; }
</style></head>
<body><main class="sheet">
  <header>
    <div><h1>${esc(projectName)}</h1><p>${esc(design.name)} · ${floors.length} ${floors.length === 1 ? "floor" : "floors"} · ${q.floorArea.toFixed(2)} m² total floor area${totalSeats ? ` · ${seatLabel(totalSeats)}` : ""}</p></div>
    <div class="meta">${esc(date)}<br>Designed with Forma</div>
  </header>
  <section class="plans">${plans}</section>
  <section class="side">
    ${render ? `<img class="render" alt="3D view" src="${render}">` : `<div class="norender">Open the 3D view to include a render</div>`}
    <div><h2>Rooms</h2><table>
      <tr>${multi ? "<th>Floor</th>" : ""}<th>Room</th><th>Type</th><th>Floor finish</th><th class="n">Seats</th><th class="n">Area</th></tr>
      ${roomRows || `<tr><td colspan="${multi ? 6 : 5}">No closed rooms yet</td></tr>`}
    </table>${typeTotals ? `<p class="types">${typeTotals}</p>` : ""}</div>
    <div><h2>Estimated budget</h2><table>
      ${costs.map(([k, v]) => `<tr><td>${k}</td><td class="n">${money(v)}</td></tr>`).join("")}
      <tr class="total"><td>Total (USD)</td><td class="n">${money(q.total)}</td></tr>
    </table></div>
  </section>
  <footer>Sample prices, not vendor quotes. Areas use wall centrelines. Excludes labour, services, lighting fixtures and tax.</footer>
</main></body></html>`;
}

const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
