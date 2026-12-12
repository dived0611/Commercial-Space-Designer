import { useEffect, useRef, useState } from "react";
import { Focus, Minus, Plus } from "lucide-react";
import {
  CATALOG,
  CUSTOM_CATALOG,
  CUSTOM_MATERIALS,
  MATERIALS,
  BED_BATH_IDS,
  KITCHEN_IDS,
  LIVING_IDS,
  WALL_DECOR_IDS,
  GARDEN_IDS,
  OFFICE_IDS,
  isElevator,
  GARAGE_IDS,
  LAUNDRY_IDS,
  BALCONY_IDS,
  isPerson,
} from "./catalog";
import { isStair, stairKind, stairPath, stairSteps, type StairKind } from "./stairs";

/** Pale plan tint of a finish: its color mixed 60% toward the plan paper. */
function floorTint(materialId: string) {
  const color =
    [...MATERIALS, ...CUSTOM_MATERIALS].find((m) => m.id === materialId)
      ?.color ?? "#eeede3";
  const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return "#eeede3";
  const paper = [0xf4, 0xf3, 0xea];
  return (
    "#" +
    [0, 2, 4]
      .map((i, k) =>
        Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.4 + paper[k] * 0.6)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
import {
  addWall,
  checked,
  clone,
  detectRooms,
  distance,
  furnitureSize,
  openingPose,
  doorLeaves,
  doorStyle,
  garageSide,
  lightKind,
  nearestWallFace,
  storeyHeight,
  windowStyle,
  curtainPosts,
  polygonCentroid,
  projectPoint,
  slideOpen,
  roomFloorMaterial,
  floorToFloor,
  stairOpenings,
  liftOpenings,
  uid,
  wallArc,
  wallLength,
  wallPath,
  wallPointAt,
  wallPoints,
  straighten,
  wallProject,
  dimensionLabel,
  type Design,
  type Light,
  type LightKind,
  type Opening,
  type SectionLine,
  type Vec2,
  type Warning,
} from "./model";
import { calibrateUnderlay, type Underlay } from "./underlay";
import { roomType } from "./roomTypes";
import { floorSeats, seatLabel } from "./seats";

export type Tool =
  | "select"
  | "wall"
  | "door"
  | "window"
  | "furniture"
  | "light"
  | "pan"
  | "calibrate"
  | "underlay"
  | "measure"
  | "dimension"
  | "section";
type Props = {
  /** Fitting placed by the light tool. */
  lightKind?: LightKind;
  /** The floor below, drawn faded for alignment; its corners are snap targets. */
  ghost?: Design;
  underlay: Underlay | null;
  onUnderlayChange: (u: Underlay) => void;
  design: Design;
  selectedIds: string[];
  onSelect: (id: string, add?: boolean) => void;
  onChange: (d: Design, commit?: boolean) => void;
  onError: (message: string) => void;
  tool: Tool;
  setTool: (t: Tool) => void;
  placeId: string;
  warnings: Warning[];
  fitKey: number;
  /** Called right after a section line is committed so the host can open the view. */
  onSectionPlaced?: (id: string) => void;
};
/** Plan symbol of a door, in the opening's local frame (x along the wall,
 * y toward the swing side). */
function DoorSymbol({
  o,
  wallThickness,
  selected,
  side = 1,
}: {
  o: Opening;
  wallThickness: number;
  selected: boolean;
  /** Garage door: the room's side of the wall (local +y = 1). */
  side?: 1 | -1;
}) {
  const w = o.width,
    leaf = selected ? "#d68a53" : "#789075",
    style = doorStyle(o);
  if (style === "garage") {
    // Shut: a line at the inside face. Open: the panel's overhead run, dashed.
    // `side` puts both on the room's side of the wall.
    const y = side * (wallThickness / 2 + 0.03),
      run = o.height * slideOpen(o);
    return (
      <>
        {run > 0 && (
          <rect x="0" y={side > 0 ? y : y - run} width={w} height={run} fill="none" stroke="#9ca58e" strokeWidth=".014" strokeDasharray=".08 .05" data-testid="garage-door-run" />
        )}
        <rect x="0" y={y - 0.02} width={w} height=".04" fill={selected ? "#f3d9c4" : "#dfe6d6"} stroke={leaf} strokeWidth=".02" />
        <path d={`M${w / 2} ${y + side * 0.3} v${-side * 0.2}`} fill="none" stroke="#9ca58e" strokeWidth=".015" />
      </>
    );
  }
  if (style === "sliding") {
    const shift = w * slideOpen(o),
      y = wallThickness / 2 + 0.035;
    return (
      <>
        <line x1={-w} x2={w} y1={y + 0.03} y2={y + 0.03} stroke="#9ca58e" strokeWidth=".012" strokeDasharray=".05 .03" />
        <rect x={-shift} y={y - 0.02} width={w} height=".04" fill={selected ? "#f3d9c4" : "#dfe6d6"} stroke={leaf} strokeWidth=".02" />
        <path d={`M${w * 0.7 - shift} ${y + 0.12} h${-w * 0.4} m.08 -.06 l-.08 .06 .08 .06`} fill="none" stroke="#9ca58e" strokeWidth=".015" />
      </>
    );
  }
  const leaves = doorLeaves(o),
    arcs =
      style === "double"
        ? `M${w / 2} 0 A${w / 2} ${w / 2} 0 0 1 0 ${w / 2} M${w / 2} 0 A${w / 2} ${w / 2} 0 0 0 ${w} ${w / 2}`
        : `M${w} 0 A${w} ${w} 0 0 1 0 ${w}`;
  return (
    <>
      <path d={arcs} fill="none" stroke="#9ca58e" strokeWidth=".018" strokeDasharray=".05 .03" />
      {leaves.map((l, i) =>
        style === "glass" ? (
          <g key={i}>
            <path d={`M${l.hinge.x} ${l.hinge.y} L${l.tip.x} ${l.tip.y}`} stroke={leaf} strokeWidth=".05" />
            <path d={`M${l.hinge.x} ${l.hinge.y} L${l.tip.x} ${l.tip.y}`} stroke="#d4ecef" strokeWidth=".022" />
          </g>
        ) : (
          <path key={i} d={`M${l.hinge.x} ${l.hinge.y} L${l.tip.x} ${l.tip.y}`} stroke={leaf} strokeWidth=".045" />
        ),
      )}
      {/* Shaded swing area: one quarter circle per leaf. */}
      <path
        d={
          style === "double"
            ? `M0 0 L${w / 2} 0 A${w / 2} ${w / 2} 0 0 1 0 ${w / 2} Z M${w} 0 L${w / 2} 0 A${w / 2} ${w / 2} 0 0 0 ${w} ${w / 2} Z`
            : `M0 0 L${w} 0 A${w} ${w} 0 0 1 0 ${w} Z`
        }
        fill="#9aab73"
        opacity=".07"
      />
    </>
  );
}
/** Plan symbol of a staircase: treads, outline and the UP walking line. */
function StairSymbol({
  kind,
  w,
  d,
  color,
  stroke,
}: {
  kind: StairKind;
  w: number;
  d: number;
  color: string;
  stroke: string;
}) {
  const steps = stairSteps(kind, w, d),
    path = stairPath(kind, w, d),
    end = path[path.length - 1],
    prev = path[path.length - 2],
    a = Math.atan2(end.y - prev.y, end.x - prev.x),
    head = (k: number) =>
      `${end.x + Math.cos(a + k) * 0.18},${end.y + Math.sin(a + k) * 0.18}`;
  return (
    <>
      {steps.map((st, i) =>
        st.type === "rect" ? (
          <rect
            key={i}
            x={st.x0}
            y={st.y0}
            width={st.x1 - st.x0}
            height={st.y1 - st.y0}
            fill={color}
            fillOpacity=".3"
            stroke="#8c7a5c"
            strokeWidth=".012"
          />
        ) : (
          <path
            key={i}
            d={`M${Math.cos(st.a0) * st.r0} ${Math.sin(st.a0) * st.r0} L${Math.cos(st.a0) * st.r1} ${Math.sin(st.a0) * st.r1} A${st.r1} ${st.r1} 0 0 0 ${Math.cos(st.a1) * st.r1} ${Math.sin(st.a1) * st.r1} L${Math.cos(st.a1) * st.r0} ${Math.sin(st.a1) * st.r0} Z`}
            fill={color}
            fillOpacity={st.top === 1 ? 0.5 : 0.3}
            stroke="#8c7a5c"
            strokeWidth=".012"
          />
        ),
      )}
      {kind === "spiral" ? (
        <>
          <circle r={Math.min(w, d) / 2} fill="none" stroke={stroke} strokeWidth=".024" />
          <circle r=".08" fill="#5b5f59" />
        </>
      ) : (
        <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="none" stroke={stroke} strokeWidth=".024" strokeDasharray={kind === "straight" ? undefined : ".06 .05"} />
      )}
      <polyline
        points={path.map((q) => `${q.x},${q.y}`).join(" ")}
        fill="none"
        stroke="#6d5a3d"
        strokeWidth=".03"
      />
      <polyline points={`${head(Math.PI * 0.82)} ${end.x},${end.y} ${head(-Math.PI * 0.82)}`} fill="none" stroke="#6d5a3d" strokeWidth=".03" />
      <text x={path[0].x + 0.08} y={path[0].y - 0.1} fontSize=".2" fill="#6d5a3d" fontWeight="600">
        UP
      </text>
    </>
  );
}
/** Catalog card picture of a staircase type. */
function StairGlyph({ kind }: { kind: StairKind }) {
  const tread = "#c9ab80",
    edge = "#8b785c",
    rail = "#575b4b";
  if (kind === "spiral")
    return (
      <>
        <path d="M50 4v66" stroke="#5b5f59" strokeWidth="3" />
        {Array.from({ length: 9 }, (_, i) => {
          const y = 64 - i * 7,
            a = i * 0.75,
            x = 50 + Math.cos(a) * 22,
            z = Math.sin(a) * 6;
          return <path key={i} d={`M50 ${y} L${x} ${y + z} l${Math.sin(a) * 7} -2 L50 ${y - 2}Z`} fill={tread} stroke={edge} strokeWidth=".9" />;
        })}
      </>
    );
  if (kind === "l")
    return (
      <>
        <path d="M14 64h12v-7h12v-7h12v-7h10V22h-10v-7h12V8h12v14H60v42Z" fill={tread} stroke={edge} strokeWidth="1.3" />
        <path d="M60 43V22h24" fill="none" stroke={rail} strokeWidth="1.5" />
      </>
    );
  if (kind === "u")
    return (
      <>
        <path d="M10 64h10v-7h10v-7h10v-7h10V36h20v7h10v7h10v14Z" fill={tread} stroke={edge} strokeWidth="1.3" />
        <path d="M18 30h64v6H18Z" fill="#b89470" stroke={edge} strokeWidth="1.2" />
        <path d="M50 36v28" stroke={rail} strokeWidth="1.5" />
      </>
    );
  return (
    <>
      <path d="M16 62h14v-8h12v-8h12v-8h12v-8h12v-8h8v40Z" fill={tread} stroke={edge} strokeWidth="1.5" />
      <path d="M78 20V8M66 30V18M54 38V26M42 46V34" stroke={rail} strokeWidth="1.5" />
      <path d="M42 34 78 8" stroke={rail} strokeWidth="2" />
    </>
  );
}
/** Plan symbol of a kitchen unit, in its local frame (front = +y). */
function KitchenSymbol({
  id,
  w,
  d,
  color,
  stroke,
}: {
  id: string;
  w: number;
  d: number;
  color: string;
  stroke: string;
}) {
  const overhead = id === "kwall" || id === "khood",
    label = (text: string) => (
      <text
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={Math.min(0.16, w * 0.28)}
        fontWeight="600"
        fill="#6b6f62"
      >
        {text}
      </text>
    );
  return (
    <>
      <rect
        x={-w / 2}
        y={-d / 2}
        width={w}
        height={d}
        fill={overhead ? "none" : color}
        fillOpacity={id === "kisland" ? 0.55 : 0.7}
        stroke={stroke}
        strokeWidth=".024"
        strokeDasharray={overhead ? ".08 .05" : undefined}
      />
      {/* Front edge marks which way the unit faces. */}
      {!overhead && id !== "kisland" && (
        <line
          x1={-w / 2 + 0.03}
          x2={w / 2 - 0.03}
          y1={d / 2 - 0.05}
          y2={d / 2 - 0.05}
          stroke="#a99d84"
          strokeWidth=".012"
        />
      )}
      {id === "ksink" && (
        <>
          <rect x={-0.12 - 0.25} y={-0.17} width=".5" height=".38" rx=".05" fill="#f4f3ee" stroke="#8e938d" strokeWidth=".02" />
          <circle cx="-.12" cy=".03" r=".025" fill="#8e938d" />
          <circle cx="-.12" cy={-d / 2 + 0.09} r=".03" fill="#b39a62" />
        </>
      )}
      {id === "krange" &&
        [[-0.14, -0.12, 0.085], [0.14, -0.12, 0.07], [-0.14, 0.13, 0.07], [0.14, 0.13, 0.085]].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="none" stroke="#4d514b" strokeWidth=".018" />
        ))}
      {id === "kfridge" && label("REF")}
      {id === "kdish" && label("DW")}
      {id === "khood" && (
        <path
          d={`M${-w / 2} ${-d / 2} L${w / 2} ${d / 2} M${w / 2} ${-d / 2} L${-w / 2} ${d / 2}`}
          stroke="#8e938d"
          strokeWidth=".015"
        />
      )}
      {id === "kwall" && (
        <line x1="0" x2="0" y1={-d / 2} y2={d / 2} stroke="#a99d84" strokeWidth=".015" strokeDasharray=".05 .04" />
      )}
      {id === "kisland" && (
        <rect
          x={-w / 2 + 0.05}
          y={-d / 2}
          width={w - 0.1}
          height={d - 0.3}
          fill="#b9976d"
          fillOpacity=".55"
          stroke="#8b785c"
          strokeWidth=".014"
        />
      )}
    </>
  );
}
/** Plan symbol of an office item (the user sits on the +y side). */
/** A saved dimension line: end ticks and its length, readable along the line. */
function DimensionLine({ id, a, b, selected, size }: { id: string; a: Vec2; b: Vec2; selected: boolean; size: number }) {
  const l = distance(a, b),
    tick = size * 0.45,
    nx = ((b.y - a.y) / l) * tick,
    ny = (-(b.x - a.x) / l) * tick,
    deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
    up = deg >= 90 || deg < -90 ? deg + 180 : deg,
    mx = (a.x + b.x) / 2 + nx * 1.9,
    my = (a.y + b.y) / 2 + ny * 1.9,
    color = selected ? "#d68a53" : "#b5562f",
    sw = size * 0.07;
  return (
    <g data-entity={id || undefined} data-testid={id ? "dimension-line" : undefined} className="plan-dimension">
      {/* wide invisible line: easy to click */}
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={size * 0.9} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={sw} />
      {[a, b].map((q, i) => (
        <g key={i}>
          <line x1={q.x - nx} y1={q.y - ny} x2={q.x + nx} y2={q.y + ny} stroke={color} strokeWidth={sw} />
          {/* architectural slash */}
          <line x1={q.x - nx * 0.5 - ny * 0.5} y1={q.y - ny * 0.5 + nx * 0.5} x2={q.x + nx * 0.5 + ny * 0.5} y2={q.y + ny * 0.5 - nx * 0.5} stroke={color} strokeWidth={sw * 1.6} />
        </g>
      ))}
      <text
        data-testid={id ? "dimension-label" : undefined}
        x={mx}
        y={my}
        transform={`rotate(${up} ${mx} ${my})`}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={size * 0.75}
        fontWeight="600"
        fill={color}
        paintOrder="stroke"
        stroke="#f8f8f2"
        strokeWidth={size * 0.22}
      >
        {dimensionLabel(l)}
      </text>
    </g>
  );
}
/** Section-cut marker: dashed arrow line with labeled circles at both ends.
 *  When saved (id != ""), a small "view" button sits at the midpoint. */
function SectionMarker({ id, a, b, label, selected, size, onView }: {
  id: string; a: Vec2; b: Vec2; label: string; selected: boolean; size: number;
  onView?: () => void;
}) {
  const l = distance(a, b);
  if (l < 0.01) return null;
  const color = selected ? "#2a6fdb" : "#3f4c31";
  const sw = size * 0.07;
  const r = size * 0.45;
  const ex = (b.x - a.x) / l, ey = (b.y - a.y) / l;
  // Perpendicular unit vector (90° CCW).
  const nx = -ey, ny = ex;
  // Arrow at end b.
  const ax1 = b.x - ex * r * 0.7 + ey * r * 0.35;
  const ay1 = b.y - ey * r * 0.7 - ex * r * 0.35;
  const ax2 = b.x - ex * r * 0.7 - ey * r * 0.35;
  const ay2 = b.y - ey * r * 0.7 + ex * r * 0.35;
  // Midpoint "view section" button (only on saved lines).
  const mx = (a.x + b.x) / 2 + nx * r * 1.6;
  const my = (a.y + b.y) / 2 + ny * r * 1.6;
  return (
    <g data-entity={id || undefined} data-testid={id ? "section-line" : undefined}>
      {/* invisible wide line for easy clicking */}
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={size * 0.9} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={sw}
        strokeDasharray={`${size * 0.4} ${size * 0.15}`} />
      {/* arrowhead at b */}
      <polyline points={`${ax1},${ay1} ${b.x},${b.y} ${ax2},${ay2}`}
        fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
      {/* labelled circles at both ends */}
      {([a, b] as Vec2[]).map((q, i) => (
        <g key={i}>
          <circle cx={q.x} cy={q.y} r={r} fill={color} />
          <text x={q.x} y={q.y} textAnchor="middle" dominantBaseline="middle"
            fontSize={size * 0.65} fontWeight="700" fill="#fff"
            fontFamily="system-ui, sans-serif">
            {label}
          </text>
        </g>
      ))}
      {/* "Open section view" button at midpoint */}
      {id && onView && (
        <g
          onClick={(e) => { e.stopPropagation(); onView(); }}
          style={{ cursor: "pointer" }}
          data-testid="section-view-btn"
        >
          <circle cx={mx} cy={my} r={r * 0.9} fill={selected ? "#2a6fdb" : "#55623f"} />
          {/* eye icon (simple, inline) */}
          <ellipse cx={mx} cy={my} rx={r * 0.45} ry={r * 0.28}
            fill="none" stroke="#fff" strokeWidth={size * 0.055} />
          <circle cx={mx} cy={my} r={r * 0.14} fill="#fff" />
        </g>
      )}
    </g>
  );
}
/** People from above: shoulders and head (legs when seated, feet when walking). */
/** Balcony slab and railings from above. */
function BalconySymbol({ id, w, d, stroke }: { id: string; w: number; d: number; stroke: string }) {
  if (id === "balconySlab")
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="#e4e1d8" fillOpacity=".9" stroke={stroke} strokeWidth=".02" />
        {Array.from({ length: Math.max(1, Math.floor(w / 0.3)) }, (_, i) => -w / 2 + (i + 1) * 0.3)
          .filter((x) => x < w / 2 - 0.05)
          .map((x) => (
            <path key={x} d={`M${x} ${-d / 2} V${d / 2}`} stroke="#cbc6b8" strokeWidth=".008" />
          ))}
      </>
    );
  const glass = id === "glassRailing";
  return (
    <>
      <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={glass ? "#cfe3e8" : "#9aa09a"} fillOpacity=".8" stroke={stroke} strokeWidth=".015" />
      {glass
        ? Array.from({ length: Math.max(1, Math.round(w / 1.0)) + 1 }, (_, i) => -w / 2 + (w * i) / Math.max(1, Math.round(w / 1.0))).map((x) => (
            <circle key={x} cx={x} r=".035" fill="#6c765f" />
          ))
        : null}
    </>
  );
}
function BalconyGlyph({ id }: { id: string }) {
  const edge = "#7d7f74";
  if (id === "balconySlab")
    return (
      <>
        <path d="M10 44l40-16 40 16-40 16Z" fill="#e4e1d8" stroke={edge} strokeWidth="1.2" />
        <path d="M10 44v6l40 16 40-16v-6" fill="#c9c4b6" stroke={edge} strokeWidth="1.2" />
      </>
    );
  if (id === "glassRailing")
    return (
      <>
        <path d="M12 24h76v38H12Z" fill="#cfe3e8" fillOpacity=".7" stroke="#9fb9bf" strokeWidth="1.2" />
        <path d="M50 24v38" stroke="#9fb9bf" strokeWidth="1.2" />
        <path d="M10 22h80" stroke="#9aa09a" strokeWidth="4" strokeLinecap="round" />
        <path d="M12 64h76" stroke="#9aa09a" strokeWidth="3" />
      </>
    );
  return (
    <>
      <path d="M10 22h80M10 62h80" stroke="#3e4239" strokeWidth="3" />
      {Array.from({ length: 13 }, (_, i) => 14 + i * 6).map((x) => (
        <path key={x} d={`M${x} 22v40`} stroke="#3e4239" strokeWidth="1.5" />
      ))}
    </>
  );
}
/** Garage and laundry from above. Fronts face +y (down the plan). */
function GarageLaundrySymbol({ id, w, d, color, stroke }: { id: string; w: number; d: number; color: string; stroke: string }) {
  const sw = ".02";
  if (id === "car") {
    // Body with rounded ends, windscreen toward the front (+y), roof, mirrors.
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={w * 0.3} fill={color} fillOpacity=".75" stroke={stroke} strokeWidth={sw} />
        <path d={`M${-w * 0.4} ${d * 0.08} L${w * 0.4} ${d * 0.08} L${w * 0.34} ${-d * 0.2} L${-w * 0.34} ${-d * 0.2} Z`} fill="#dfe3e1" fillOpacity=".55" stroke={stroke} strokeWidth=".012" />
        <path d={`M${-w * 0.42} ${d * 0.08} L${-w * 0.38} ${d * 0.2} L${w * 0.38} ${d * 0.2} L${w * 0.42} ${d * 0.08} Z`} fill="#2c3540" fillOpacity=".7" />
        <path d={`M${-w * 0.38} ${-d * 0.2} L${-w * 0.36} ${-d * 0.29} L${w * 0.36} ${-d * 0.29} L${w * 0.38} ${-d * 0.2} Z`} fill="#2c3540" fillOpacity=".7" />
        {[-1, 1].map((s) => (
          <rect key={s} x={s * (w / 2 + 0.02) - 0.05} y={d * 0.22} width=".1" height=".14" rx=".03" fill={color} stroke={stroke} strokeWidth=".012" />
        ))}
        {[-1, 1].map((s) => (
          <rect key={`h${s}`} x={s * (w / 2 - 0.3) - 0.17} y={d / 2 - 0.07} width=".34" height=".05" rx=".02" fill="#f6f3e8" />
        ))}
      </>
    );
  }
  if (id === "bicycle")
    return (
      <>
        <path d={`M0 ${-d / 2 + 0.04} V${d / 2 - 0.04}`} stroke="#1f2120" strokeWidth=".05" strokeLinecap="round" />
        <path d={`M${-w / 2 + 0.04} ${d / 2 - 0.42} H${w / 2 - 0.04}`} stroke={color} strokeWidth=".035" strokeLinecap="round" />
        <rect x="-.07" y={-d / 2 + 0.36} width=".14" height=".22" rx=".05" fill="#1f2120" />
      </>
    );
  const base = (fill: string, o = 0.7) => (
    <rect x={-w / 2} y={-d / 2} width={w} height={d} rx=".02" fill={fill} fillOpacity={o} stroke={stroke} strokeWidth={sw} />
  );
  if (id === "washer" || id === "dryer" || id === "washerDryer")
    return (
      <>
        {base("#f2f2ee", 0.95)}
        <rect x={-w / 2 + 0.03} y={-d / 2 + 0.03} width={w - 0.06} height=".08" fill="#d9dbd6" />
        <circle r={Math.min(w, d) * 0.3} fill="none" stroke="#9aa09a" strokeWidth=".02" />
        <path d={`M${-w * 0.25} ${d / 2 + 0.02} H${w * 0.25}`} stroke={stroke} strokeWidth=".03" />
        {id === "washerDryer" && <text y=".06" textAnchor="middle" fontSize=".14" fill="#7d7f74">2</text>}
      </>
    );
  if (id === "utilitySink")
    return (
      <>
        {base("#e9e6dc", 0.9)}
        <rect x={-w / 2 + 0.05} y={-d / 2 + 0.08} width={w - 0.1} height={d - 0.14} rx=".04" fill="#cfd3d1" stroke="#9aa09a" strokeWidth=".015" />
        <circle cy={-d / 2 + 0.05} r=".03" fill="#9aa09a" />
      </>
    );
  if (id === "ironingBoard") {
    const n = 16,
      half = (x: number) =>
        x <= -w * 0.1 ? d / 2 : (d / 2) * Math.sqrt(Math.max(0, 1 - ((x + w * 0.1) / (w * 0.6)) ** 2)),
      xs = Array.from({ length: n + 1 }, (_, i) => -w / 2 + (i / n) * w),
      path = xs.map((x, i) => `${i ? "L" : "M"}${x} ${half(x)}`).join(" ") + " " + [...xs].reverse().map((x) => `L${x} ${-half(x)}`).join(" ") + " Z";
    return (
      <>
        <path d={path} fill={color} fillOpacity=".7" stroke={stroke} strokeWidth={sw} />
        <path d={`M${w * 0.05} -.05 L${w * 0.25} 0 L${w * 0.05} .05 Z`} fill="#3e5a6e" />
      </>
    );
  }
  if (id === "laundryBasket")
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx=".06" fill={color} fillOpacity=".7" stroke={stroke} strokeWidth={sw} />
        <rect x={-w * 0.4} y={-d * 0.37} width={w * 0.8} height={d * 0.74} rx=".04" fill="#e9e6dc" />
      </>
    );
  if (id === "workbench")
    return (
      <>
        {base("#c9a77b", 0.65)}
        <rect x={w / 2 - 0.28} y={d / 2 - 0.2} width=".16" height=".26" fill="#3e5a6e" />
      </>
    );
  if (id === "toolWall")
    return (
      <>
        {base(color, 0.9)}
        {Array.from({ length: 7 }, (_, i) => -w / 2 + 0.18 + i * ((w - 0.36) / 6)).map((x) => (
          <circle key={x} cx={x} cy={d / 2 + 0.03} r=".025" fill="#b3392f" />
        ))}
      </>
    );
  if (id === "garageShelf")
    return (
      <>
        {base("#c8cbc6", 0.6)}
        {[-1, 0, 1].map((i) => (
          <rect key={i} x={i * (w / 3) - (w / 3 - 0.06) / 2} y={-d / 2 + 0.05} width={w / 3 - 0.06} height={d - 0.1} fill="#d9cdb3" stroke="#9aa09a" strokeWidth=".01" />
        ))}
      </>
    );
  if (id === "toolChest")
    return (
      <>
        {base(color, 0.8)}
        <path d={`M${-w * 0.3} ${d / 2 - 0.05} H${w * 0.3}`} stroke="#d7dad6" strokeWidth=".025" />
      </>
    );
  return base(color);
}
function GarageLaundryGlyph({ id }: { id: string }) {
  const edge = "#7d7f74";
  switch (id) {
    case "car":
      return (
        <>
          <path d="M8 56V46l8-4 12-12q4-4 10-4h22q6 0 10 4l10 12 10 3v11Z" fill="#4f6b7a" stroke={edge} strokeWidth="1.2" />
          <path d="M31 40l7-10h11v10ZM54 40V30h8q3 0 5 3l5 7Z" fill="#2c3540" />
          <circle cx="26" cy="58" r="8" fill="#1f2120" />
          <circle cx="26" cy="58" r="4" fill="#d7dad6" />
          <circle cx="75" cy="58" r="8" fill="#1f2120" />
          <circle cx="75" cy="58" r="4" fill="#d7dad6" />
          <path d="M84 46h6" stroke="#f6f3e8" strokeWidth="3" />
        </>
      );
    case "bicycle":
      return (
        <>
          <circle cx="26" cy="50" r="15" fill="none" stroke="#1f2120" strokeWidth="2.5" />
          <circle cx="74" cy="50" r="15" fill="none" stroke="#1f2120" strokeWidth="2.5" />
          <path d="M26 50l16-20h26M42 30l10 20 16-20M52 50L26 50M68 30l6 20M66 22l4 8" fill="none" stroke="#2f6f86" strokeWidth="3" strokeLinejoin="round" />
          <path d="M36 26h12" stroke="#1f2120" strokeWidth="3.5" strokeLinecap="round" />
        </>
      );
    case "workbench":
      return (
        <>
          <path d="M14 34h72v6H14Z" fill="#c9a77b" stroke={edge} strokeWidth="1.2" />
          <path d="M18 40v28M82 40v28M18 60h64" stroke="#9aa09a" strokeWidth="3" />
          <path d="M66 26h12v8H66Z" fill="#3e5a6e" />
          <path d="M28 52h18v8H28Z" fill="#b3392f" />
        </>
      );
    case "toolWall":
      return (
        <>
          <path d="M14 10h72v50H14Z" fill="#d9cdb3" stroke={edge} strokeWidth="1.2" />
          <path d="M26 18v18M38 18v24M50 18v14M62 18v20M74 18v16" stroke="#3e5a6e" strokeWidth="3" />
          <path d="M24 16h4M36 16h4M48 16h4M60 16h4M72 16h4" stroke="#b3392f" strokeWidth="5" />
        </>
      );
    case "garageShelf":
      return (
        <>
          <path d="M22 8v62M78 8v62M22 26h56M22 46h56M22 66h56" stroke="#9aa09a" strokeWidth="2.5" />
          <path d="M26 14h16v12H26ZM46 14h16v12H46ZM28 34h18v12H28ZM52 34h20v12H52ZM30 54h22v12H30Z" fill="#d9cdb3" stroke={edge} strokeWidth="1" />
        </>
      );
    case "toolChest":
      return (
        <>
          <path d="M32 10h36v54H32Z" fill="#b3392f" stroke={edge} strokeWidth="1.2" />
          <path d="M38 18h24M38 26h24M38 34h24M38 42h24M38 50h24M38 58h24" stroke="#e3c9b8" strokeWidth="2" />
          <circle cx="36" cy="68" r="3" fill="#1f2120" />
          <circle cx="64" cy="68" r="3" fill="#1f2120" />
        </>
      );
    case "washer":
    case "dryer":
      return (
        <>
          <path d="M28 10h44v58H28Z" fill="#f2f2ee" stroke={edge} strokeWidth="1.2" />
          <path d="M28 20h44" stroke={edge} strokeWidth="1" />
          <circle cx="64" cy="15" r="2.5" fill="#9aa09a" />
          <circle cx="50" cy="44" r="14" fill={id === "washer" ? "#2c3540" : "#4a525c"} stroke="#c8ced3" strokeWidth="4" />
          {id === "washer" && <path d="M40 48q10 6 20 0" stroke="#8fa8b6" strokeWidth="3" fill="none" />}
        </>
      );
    case "washerDryer":
      return (
        <>
          <path d="M34 4h32v70H34Z" fill="#f2f2ee" stroke={edge} strokeWidth="1.2" />
          <path d="M34 39h32" stroke={edge} strokeWidth="1.2" />
          <circle cx="50" cy="23" r="9" fill="#4a525c" stroke="#c8ced3" strokeWidth="3" />
          <circle cx="50" cy="58" r="9" fill="#2c3540" stroke="#c8ced3" strokeWidth="3" />
        </>
      );
    case "utilitySink":
      return (
        <>
          <path d="M28 30h44v40H28Z" fill="#e9e6dc" stroke={edge} strokeWidth="1.2" />
          <path d="M26 24h48v8H26Z" fill="#f4f4f0" stroke={edge} strokeWidth="1.2" />
          <path d="M50 24V10h10v4" fill="none" stroke="#9aa09a" strokeWidth="3" />
        </>
      );
    case "ironingBoard":
      return (
        <>
          <path d="M10 30h56q24 0 24 4t-24 4H10Z" fill="#c9d3d8" stroke={edge} strokeWidth="1.2" />
          <path d="M26 38l30 32M56 38L26 70" stroke="#9aa09a" strokeWidth="3" />
          <path d="M44 22h20l4 8H40Z" fill="#3e5a6e" />
        </>
      );
    case "laundryBasket":
      return (
        <>
          <path d="M26 30h48l-4 38H30Z" fill="#c9a77b" stroke={edge} strokeWidth="1.2" />
          <path d="M28 40h44M29 50h42M30 60h40" stroke="#a98457" strokeWidth="2" />
          <path d="M30 22h40v8H30Z" fill="#e9e6dc" stroke={edge} strokeWidth="1" />
          <path d="M34 16h32v6H34Z" fill="#8fa8b6" />
        </>
      );
  }
  return null;
}
function PersonSymbol({ id, w, d, color, stroke }: { id: string; w: number; d: number; color: string; stroke: string }) {
  const seated = id === "personSeated",
    hy = seated ? -d * 0.22 : 0,
    r = Math.min(w, 0.5) * 0.24;
  return (
    <>
      {seated && (
        <path d={`M${-w * 0.2} ${hy} V${d * 0.42} M${w * 0.2} ${hy} V${d * 0.42}`} stroke={color} strokeWidth={w * 0.18} strokeLinecap="round" opacity=".7" />
      )}
      {id === "personWalking" && (
        <path d={`M${-w * 0.2} ${-d * 0.32} v.1 M${w * 0.2} ${d * 0.2} v.1`} stroke="#4c5149" strokeWidth=".09" strokeLinecap="round" />
      )}
      <ellipse cy={hy} rx={w / 2} ry={Math.min(d, 0.3) * 0.42} fill={color} fillOpacity=".75" stroke={stroke} strokeWidth=".02" />
      <circle cy={hy} r={r} fill="#d8c2a8" stroke={stroke} strokeWidth=".02" />
      <path d={`M${-r * 0.5} ${hy + r * 1.3} L0 ${hy + r * 1.9} L${r * 0.5} ${hy + r * 1.3}`} fill="none" stroke={stroke} strokeWidth=".02" />
    </>
  );
}
function PersonGlyph({ id }: { id: string }) {
  const fill = id === "personSeated" ? "#7f8fa0" : id === "personChild" ? "#b39a7a" : id === "personWalking" ? "#a08c74" : "#8a9a86",
    s = id === "personChild" ? 0.72 : 1;
  return (
    <g transform={`translate(50 70) scale(${s}) translate(-50 -70)`}>
      <circle cx="50" cy="14" r="7" fill="#d8c2a8" stroke="#7d7f74" strokeWidth="1.2" />
      {id === "personSeated" ? (
        <>
          <path d="M42 24h14l2 26H44Z" fill={fill} stroke="#7d7f74" strokeWidth="1.2" />
          <path d="M46 48h16v20" fill="none" stroke="#4c5149" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M30 50h32" stroke="#b9976d" strokeWidth="3" />
        </>
      ) : (
        <>
          <path d="M42 24h16l2 26H40Z" fill={fill} stroke="#7d7f74" strokeWidth="1.2" />
          <path d={id === "personWalking" ? "M46 50l-6 20M54 50l7 20M41 28l-6 18M59 28l6 18" : "M46 50v20M54 50v20M41 28l-3 20M59 28l3 20"} stroke="#4c5149" strokeWidth="5" strokeLinecap="round" />
        </>
      )}
    </g>
  );
}
function OfficeSymbol({ id, w, d, stroke }: { id: string; w: number; d: number; stroke: string }) {
  const line = "#8f8672";
  if (id === "officeChair")
    return (
      <>
        <circle r={w / 2 - 0.02} fill="#3e4239" fillOpacity=".35" stroke={stroke} strokeWidth=".024" />
        <rect x={-w / 2 + 0.08} y={-d / 2 + 0.04} width={w - 0.16} height=".08" rx=".03" fill="#2c2f2b" />
      </>
    );
  if (id === "meetingTable")
    return <rect x={-w / 2} y={-d / 2} width={w} height={d} rx=".2" fill="#c9a77b" fillOpacity=".55" stroke={stroke} strokeWidth=".024" />;
  const base = (fill: string) => <rect x={-w / 2} y={-d / 2} width={w} height={d} fill={fill} fillOpacity=".6" stroke={stroke} strokeWidth=".024" />;
  if (id === "officeDesk" || id === "benchDesk") {
    // Monitors: one at the back of a desk; a bench desk's two sit either
    // side of the central divider, facing the two users at the outer edges.
    const screens = id === "benchDesk" ? [-0.2, 0.2] : [-d / 2 + 0.25];
    return (
      <>
        {base("#ecebe6")}
        {id === "benchDesk" && <path d={`M${-w / 2} 0 H${w / 2}`} stroke="#8e9c78" strokeWidth=".03" />}
        {screens.map((y, i) => (
          <rect key={i} x="-.31" y={y - 0.02} width=".62" height=".04" fill="#2a2d2b" />
        ))}
      </>
    );
  }
  if (id === "whiteboard") return <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="#f7f7f4" stroke={line} strokeWidth=".016" />;
  return (
    <>
      {base(id === "fileCabinet" ? "#cfd2cc" : "#ecebe6")}
      <path d={`M${-w / 2 + 0.03} ${d / 2 - 0.05} H${w / 2 - 0.03}`} stroke={line} strokeWidth=".012" />
    </>
  );
}
/** Catalog card picture of an office item. */
function OfficeGlyph({ id }: { id: string }) {
  const edge = "#7d7f74",
    iso = (fill: string, d: string) => <path d={d} fill={fill} stroke={edge} strokeWidth="1.2" />;
  switch (id) {
    case "officeChair":
      return (
        <>
          <path d="M50 52v10M38 66l12-4 12 4M44 70l6-8 6 8" stroke="#3e4239" strokeWidth="2" fill="none" />
          {iso("#3e4239", "m32 46 18-8 18 8-18 8Z")}
          {iso("#2c2f2b", "M36 12h28v28H36Z")}
          <path d="M30 44v-8h6M70 44v-8h-6" stroke="#3e4239" strokeWidth="2" fill="none" />
        </>
      );
    case "meetingTable":
      return (
        <>
          <ellipse cx="50" cy="36" rx="40" ry="14" fill="#c9a77b" stroke={edge} strokeWidth="1.2" />
          <path d="M30 44v20M70 44v20" stroke="#3e4239" strokeWidth="3" />
        </>
      );
    case "fileCabinet":
      return (
        <>
          {iso("#cfd2cc", "m36 10 20-6 14 6v56L50 72 36 66Z")}
          <path d="m36 24 14 6M36 38l14 6M36 52l14 6M50 16v56" fill="none" stroke={edge} />
        </>
      );
    case "storageCabinet":
      return (
        <>
          {iso("#ecebe6", "m28 6 26-6 20 8v58L50 72 28 64Z")}
          <path d="m28 6 22 10 24-8M50 16v56M39 11v56" fill="none" stroke={edge} />
        </>
      );
    case "whiteboard":
      return (
        <>
          <path d="M12 10h76v46H12Z" fill="#f7f7f4" stroke="#9aa09a" strokeWidth="2" />
          <path d="M22 22h20M22 30h30M58 24l14 14" stroke="#2f7fa8" strokeWidth="2" />
          <path d="M38 56h24v4H38Z" fill="#9aa09a" />
        </>
      );
    default: // desks
      return (
        <>
          {iso("#ecebe6", "m10 38 46-16 32 12-46 16Z")}
          <path d="M14 40v24M42 50v20M84 36v22" stroke="#3e4239" strokeWidth="2.2" />
          {iso("#2a2d2b", "m40 30 0-16 22-8 0 16Z")}
          {id === "benchDesk" && iso("#8e9c78", "m22 34 46-16v8l-46 16Z")}
        </>
      );
  }
}
/** Plan symbol of a garden item. */
function GardenSymbol({ id, w, d, stroke }: { id: string; w: number; d: number; stroke: string }) {
  const green = "#8fa877";
  if (id === "tree" || id === "olive")
    return (
      <>
        <circle r={w / 2} fill={id === "tree" ? green : "#a8b493"} fillOpacity=".55" stroke={stroke} strokeWidth=".024" />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return <path key={i} d={`M0 0 L${Math.cos(a) * w * 0.38} ${Math.sin(a) * w * 0.38}`} stroke="#6f8a52" strokeWidth=".02" />;
        })}
        <circle r=".08" fill="#6b5440" />
      </>
    );
  if (id === "umbrellaTable")
    return (
      <>
        <circle r="1.3" fill="#e3d7bc" fillOpacity=".25" stroke="#b5a585" strokeWidth=".016" strokeDasharray=".08 .05" />
        <circle r={w / 2} fill="#c9a77b" fillOpacity=".6" stroke={stroke} strokeWidth=".024" />
      </>
    );
  const rect = (fill: string, o = 0.6) => (
    <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={id === "hedge" ? 0.15 : 0.02} fill={fill} fillOpacity={o} stroke={stroke} strokeWidth=".02" />
  );
  if (id === "pool")
    return (
      <>
        {rect("#e2dccb", 0.9)}
        <rect x={-w / 2 + 0.3} y={-d / 2 + 0.3} width={w - 0.6} height={d - 0.6} fill="#7fbcd6" stroke="#5a96b0" strokeWidth=".016" />
      </>
    );
  if (id === "deck")
    return (
      <>
        {rect("#c9a77b", 0.5)}
        {Array.from({ length: Math.round(w / 0.145) - 1 }, (_, i) => -w / 2 + (i + 1) * (w / Math.round(w / 0.145))).map((x) => (
          <path key={x} d={`M${x} ${-d / 2} V${d / 2}`} stroke="#a98457" strokeWidth=".008" />
        ))}
      </>
    );
  if (id === "lawn")
    return (
      <>
        {rect("#9cc285", 0.4)}
        <rect x={-w / 2} y={-d / 2} width={w} height={d} fill="url(#plan-grid)" />
      </>
    );
  if (id === "lounger")
    return (
      <>
        {rect("#e9e3d6", 0.9)}
        <rect x={-w / 2 + 0.03} y={-d / 2 + 0.03} width={w - 0.06} height={d * 0.36} fill="#d9d1bd" stroke={stroke} strokeWidth=".012" />
      </>
    );
  return rect(id === "hedge" ? "#6f8a52" : "#c9a77b", id === "hedge" ? 0.7 : 0.6);
}
/** Catalog card picture of a garden item. */
function GardenGlyph({ id }: { id: string }) {
  const edge = "#7d7f74";
  switch (id) {
    case "tree":
      return (
        <>
          <path d="M48 70V40h4v30Z" fill="#6b5440" />
          <circle cx="50" cy="28" r="18" fill="#6f8a52" />
          <circle cx="36" cy="34" r="11" fill="#7f9a5e" />
          <circle cx="64" cy="34" r="11" fill="#5f7a46" />
          <circle cx="52" cy="16" r="10" fill="#7f9a5e" />
        </>
      );
    case "olive":
      return (
        <>
          <path d="M38 52h24l-3 18H41Z" fill="#bc8668" />
          <path d="M50 52V30" stroke="#7a6a55" strokeWidth="2.5" />
          <circle cx="50" cy="24" r="12" fill="#9aa886" />
          <circle cx="40" cy="30" r="8" fill="#a8b493" />
          <circle cx="60" cy="29" r="8" fill="#8e9c78" />
        </>
      );
    case "hedge":
      return <path d="M12 60V36q4-10 12-6 6-10 14-4 8-8 14 0 8-8 14 0 8-6 12 4v30Z" fill="#5f7a46" stroke="#4d6639" strokeWidth="1.2" />;
    case "lawn":
      return (
        <>
          <path d="m8 44 42-18 42 18-42 18Z" fill="#8fb27a" stroke="#6f8a52" strokeWidth="1.2" />
          <path d="M30 42v-4M44 48v-4M58 40v-4M68 46v-4M40 36v-4" stroke="#6f8a52" strokeWidth="1.2" />
        </>
      );
    case "deck":
      return (
        <>
          <path d="m8 44 42-18 42 18-42 18Z" fill="#c9a77b" stroke="#a98457" strokeWidth="1.2" />
          <path d="m22 38 42 18M36 32l42 18M50 26l40 17" stroke="#a98457" strokeWidth="1" />
        </>
      );
    case "pool":
      return (
        <>
          <path d="m6 42 44-20 44 20-44 20Z" fill="#e2dccb" stroke={edge} strokeWidth="1.2" />
          <path d="m18 42 32-14 32 14-32 14Z" fill="#7fbcd6" />
          <path d="M6 42v8l44 20 44-20v-8L50 62Z" fill="#d6d0bf" stroke={edge} strokeWidth="1.2" />
        </>
      );
    case "lounger":
      return (
        <>
          <path d="m14 52 40-18 30 13-40 18Z" fill="#e9e3d6" stroke={edge} strokeWidth="1.2" />
          <path d="m54 34 10-18 22 10-2 22Z" fill="#e9e3d6" stroke={edge} strokeWidth="1.2" />
          <path d="M18 54v10M44 64v6M82 48v10" stroke="#a98457" strokeWidth="2.2" />
        </>
      );
    case "umbrellaTable":
      return (
        <>
          <path d="M14 26 50 6l36 20Z" fill="#e3d7bc" stroke={edge} strokeWidth="1.2" />
          <path d="M50 26v42" stroke="#9aa09a" strokeWidth="2" />
          <ellipse cx="50" cy="52" rx="16" ry="6" fill="#c9a77b" stroke={edge} strokeWidth="1.2" />
          <path d="M40 56v12M60 56v12" stroke="#a98457" strokeWidth="2" />
        </>
      );
    default: // garden bench
      return (
        <>
          <path d="m12 40 46-16 30 11-46 17Z" fill="#c9a77b" stroke={edge} strokeWidth="1.2" />
          <path d="M58 24V10l30 12v13" fill="#c9a77b" stroke={edge} strokeWidth="1.2" />
          <path d="M16 42v18M42 52v18M84 36v18" stroke="#3e4239" strokeWidth="2.2" />
        </>
      );
  }
}
/** Plan symbol of a curtain, blind, mirror or artwork (back on the wall). */
function WallDecorSymbol({ id, w, d, stroke }: { id: string; w: number; d: number; stroke: string }) {
  if (id === "curtains")
    return (
      <>
        <path d={`M${-w / 2 - 0.1} ${-d / 2 + 0.01} H${w / 2 + 0.1}`} stroke="#b39a62" strokeWidth=".02" />
        {[-1, 1].map((side) => (
          <path
            key={side}
            d={Array.from({ length: 8 }, (_, i) => {
              const x = side * (w / 2 - w * 0.32) + side * ((i + 0.5) * w * 0.32) / 8;
              return `${i ? "L" : "M"}${x} ${i % 2 ? d / 2 : -d / 4}`;
            }).join(" ")}
            fill="none"
            stroke={stroke}
            strokeWidth=".02"
          />
        ))}
      </>
    );
  return (
    <rect
      x={-w / 2}
      y={-d / 2}
      width={w}
      height={d}
      rx={id === "mirrorRound" ? d / 2 : 0}
      fill={id.startsWith("mirror") ? "#cfdcde" : id === "blind" ? "#e6dfcf" : "#3e4239"}
      stroke={stroke}
      strokeWidth=".016"
    />
  );
}
/** Catalog card picture of a wall decor item. */
function WallDecorGlyph({ id }: { id: string }) {
  const edge = "#7d7f74";
  switch (id) {
    case "curtains":
      return (
        <>
          <path d="M14 8h72" stroke="#b39a62" strokeWidth="2.5" />
          {[0, 1].map((k) => (
            <path key={k} d={k ? "M66 10h18v58H70q4-30-4-58Z" : "M16 10h18q-8 28-4 58H16Z"} fill="#cfc3a8" stroke={edge} strokeWidth="1.2" />
          ))}
          <path d="M22 12v54M28 12v54M72 12v54M78 12v54" stroke="#b9ad92" strokeWidth=".8" />
        </>
      );
    case "blind":
      return (
        <>
          <path d="M18 8h64v6H18Z" fill="#f1efe8" stroke={edge} strokeWidth="1.2" />
          <path d="M20 14h60v36H20Z" fill="#e6dfcf" stroke={edge} strokeWidth="1" />
          <path d="M20 50h60" stroke="#9aa09a" strokeWidth="2" />
          <path d="M70 14v24" stroke="#9aa09a" strokeWidth=".8" />
        </>
      );
    case "mirrorRound":
      return (
        <>
          <circle cx="50" cy="36" r="26" fill="#b39a62" />
          <circle cx="50" cy="36" r="22" fill="#d6e2e3" />
          <path d="M38 26l10-8" stroke="#fff" strokeWidth="2.5" opacity=".7" />
        </>
      );
    case "artwork":
      return (
        <>
          <path d="M26 10h48v54H26Z" fill="#3e4239" />
          <path d="M30 14h40v46H30Z" fill="#f1ede2" />
          <path d="M33 18h16v16H33Z" fill="#c47a52" />
          <path d="M52 28h14v26H52Z" fill="#7c8466" />
          <path d="M34 50h22v6H34Z" fill="#d9b77a" />
        </>
      );
    default:
      return (
        <>
          <path d="M36 4h28v66H36Z" fill="#b9976d" />
          <path d="M40 8h20v58H40Z" fill="#d6e2e3" />
          <path d="M44 16l10-8" stroke="#fff" strokeWidth="2.5" opacity=".7" />
        </>
      );
  }
}
/** Plan symbol of a living-room or dining item (front = +y, back = -y). */
function LivingSymbol({
  id,
  w,
  d,
  color,
  stroke,
}: {
  id: string;
  w: number;
  d: number;
  color: string;
  stroke: string;
}) {
  const line = "#8f8672",
    fill = (o = 0.6) => ({ fill: color, fillOpacity: o, stroke, strokeWidth: ".024" });
  if (id === "sidetable" || id === "rugRound")
    return (
      <>
        <circle r={w / 2} {...fill(id === "rugRound" ? 0.45 : 0.6)} />
        {id === "rugRound" && <circle r={w / 2 - 0.12} fill="none" stroke={line} strokeWidth=".012" />}
      </>
    );
  if (id === "sofa3")
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx=".06" {...fill()} />
        <rect x={-w / 2 + 0.16} y={-d / 2} width={w - 0.32} height=".2" fill={color} stroke={line} strokeWidth=".012" />
        {[1, 2].map((i) => (
          <path key={i} d={`M${-w / 2 + 0.16 + ((w - 0.32) * i) / 3} ${-d / 2 + 0.2} V${d / 2}`} stroke={line} strokeWidth=".012" />
        ))}
      </>
    );
  if (id === "sofaL") {
    const sd = 0.95;
    return (
      <>
        <path
          d={`M${-w / 2} ${-d / 2} H${w / 2} V${d / 2} H${w / 2 - sd} V${-d / 2 + sd} H${-w / 2} Z`}
          {...fill()}
        />
        <path d={`M${-w / 2 + 0.16} ${-d / 2 + 0.2} H${w / 2 - 0.2} V${d / 2 - 0.14}`} fill="none" stroke={line} strokeWidth=".012" />
        {[1, 2].map((i) => (
          <path key={i} d={`M${-w / 2 + 0.16 + ((w - sd - 0.16) * i) / 3} ${-d / 2 + 0.2} V${-d / 2 + sd}`} stroke={line} strokeWidth=".012" />
        ))}
      </>
    );
  }
  if (id === "tvunit")
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} {...fill()} />
        <rect x="-.62" y={-0.09} width="1.24" height=".05" fill="#2a2d2b" />
        <text y=".14" textAnchor="middle" fontSize=".13" fontWeight="600" fill="#6b6f62">
          TV
        </text>
      </>
    );
  if (id === "bookcase")
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} {...fill()} />
        {Array.from({ length: 9 }, (_, i) => -w / 2 + 0.1 + (i * (w - 0.2)) / 8).map((x) => (
          <path key={x} d={`M${x} ${-d / 2 + 0.04} V${d / 2 - 0.04}`} stroke={line} strokeWidth=".01" />
        ))}
      </>
    );
  if (id === "dtable4" || id === "dtable6")
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height={d} rx=".02" {...fill(0.55)} />
        <ellipse rx=".14" ry=".1" fill="#9aa886" fillOpacity=".7" />
      </>
    );
  // coffee table, sideboard
  return (
    <>
      <rect x={-w / 2} y={-d / 2} width={w} height={d} rx=".02" {...fill()} />
      {id === "coffee" && <rect x={-w / 2 + 0.05} y={-d / 2 + 0.05} width={w - 0.1} height={d - 0.1} fill="none" stroke={line} strokeWidth=".01" strokeDasharray=".04 .03" />}
      {id === "sideboard" && <path d={`M${-w / 2 + 0.03} ${d / 2 - 0.05} H${w / 2 - 0.03}`} stroke={line} strokeWidth=".012" />}
    </>
  );
}
/** Catalog card picture of a living-room or dining item. */
function LivingGlyph({ id }: { id: string }) {
  const edge = "#7d7f74",
    fabric = "#b3ad99",
    light = "#cfc9b6",
    oak = "#c9a77b",
    iso = (fill: string, d: string, k?: number) => <path key={k} d={d} fill={fill} stroke={edge} strokeWidth="1.2" />;
  switch (id) {
    case "sofa3":
    case "sofaL":
      return (
        <>
          <ellipse cx="50" cy="64" rx="34" ry="5" fill="#373e2b" opacity=".07" />
          {iso(fabric, "m10 30 44-16 30 12v14L40 58 10 46Z")}
          {iso(light, "m14 42 40-14 26 10-40 15Z")}
          {iso(fabric, "M10 46v10l30 14 44-18V40L40 58Z")}
          {id === "sofaL" && iso(light, "m54 52 26-10 10 4v8L64 64Z")}
          {[0, 1, 2].map((i) => iso(light, `m${18 + i * 13} ${27 - i * 5}l11-4v10l-11 4Z`, i))}
        </>
      );
    case "tvunit":
      return (
        <>
          {iso("#2a2d2b", "m24 8 48-8v30l-48 8Z")}
          {iso(oak, "m12 46 50-14 28 10v12L40 68 12 56Z")}
          {iso("#d9c4a2", "m12 46 28 12 50-16")}
        </>
      );
    case "bookcase":
      return (
        <>
          {iso(oak, "m30 6 24-6 18 6v60L50 72 30 64Z")}
          {[14, 26, 38, 50].map((y, i) => (
            <path key={i} d={`m30 ${y} 20 8 22-6`} fill="none" stroke={edge} />
          ))}
          {[9, 21, 33, 45].map((y, i) => (
            <path key={y} d={`M${34 + (i % 2) * 6} ${y + 2}v6m3 1v-6m3 1v6`} stroke={["#7c8466", "#8e6a52", "#c0ad91", "#7c8466"][i]} strokeWidth="2.2" />
          ))}
        </>
      );
    case "rugRound":
      return (
        <>
          <ellipse cx="50" cy="44" rx="38" ry="16" fill="#cdbb98" stroke="#a99474" strokeWidth="1.5" />
          <ellipse cx="50" cy="44" rx="30" ry="12" fill="none" stroke="#b39e78" strokeWidth="1.2" />
        </>
      );
    case "sidetable":
      return (
        <>
          <ellipse cx="50" cy="22" rx="16" ry="6" fill={oak} stroke={edge} strokeWidth="1.2" />
          <path d="M50 26v38" stroke="#3e4239" strokeWidth="2.5" />
          <ellipse cx="50" cy="64" rx="12" ry="4" fill="#3e4239" />
        </>
      );
    case "dtable4":
    case "dtable6":
      return (
        <>
          {iso(oak, id === "dtable6" ? "m6 34 56-20 32 12-56 20Z" : "m14 34 46-16 28 11-46 17Z")}
          <path d={id === "dtable6" ? "M12 38v26M38 48v24M88 30v24M60 20v22" : "M20 38v24M42 46v24M82 31v24M58 22v20"} stroke="#9c7b56" strokeWidth="2.5" />
          <ellipse cx="50" cy="29" rx="6" ry="3" fill="#9aa886" />
        </>
      );
    case "sideboard":
      return (
        <>
          {iso(oak, "m10 30 50-16 30 10v26L40 66 10 54Z")}
          <path d="m10 30 30 12 50-18M40 42v24M20 34v24M30 38v24" fill="none" stroke={edge} />
          <path d="M60 10v-8" stroke="#a99474" strokeWidth="5" />
        </>
      );
    default: // coffee
      return (
        <>
          {iso(oak, "m12 38 46-16 30 11-46 17Z")}
          <path d="M16 41v16M44 51v16M84 36v16M58 25v14" stroke="#3e4239" strokeWidth="2" />
          {iso("#7c8466", "m50 33 10-4 8 3-10 4Z")}
        </>
      );
  }
}
/** Plan symbol of a bedroom or bathroom item (front = +y, back = -y). */
function BedBathSymbol({
  id,
  w,
  d,
  color,
  stroke,
}: {
  id: string;
  w: number;
  d: number;
  color: string;
  stroke: string;
}) {
  const line = "#8f8672",
    porcelain = "#f7f6f2",
    base = (fill = color, opacity = 0.65, rx = 0.02) => (
      <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={rx} fill={fill} fillOpacity={opacity} stroke={stroke} strokeWidth=".024" />
    );
  if (id === "bed2" || id === "bed1") {
    const pillows = w > 1.2 ? [-w / 4, w / 4] : [0],
      pw = Math.min(0.62, w - 0.14);
    return (
      <>
        {base("#f3efe6", 0.95)}
        <rect x={-w / 2} y={-d / 2} width={w} height=".09" fill={color} stroke={stroke} strokeWidth=".02" />
        {pillows.map((x) => (
          <rect key={x} x={x - pw / 2} y={-d / 2 + 0.12} width={pw} height=".36" rx=".06" fill="#ffffff" stroke={line} strokeWidth=".014" />
        ))}
        <rect x={-w / 2 + 0.01} y={-d / 2 + 0.62} width={w - 0.02} height={d - 0.63} fill={color} fillOpacity=".75" stroke={line} strokeWidth=".014" />
        <path d={`M${-w / 2 + 0.01} ${-d / 2 + 0.85} H${w / 2 - 0.01}`} stroke={line} strokeWidth=".012" />
      </>
    );
  }
  if (id === "wardrobe")
    return (
      <>
        {base()}
        <path d={`M${-w / 2 + 0.06} 0 H${w / 2 - 0.06}`} stroke={line} strokeWidth=".02" />
        {Array.from({ length: 7 }, (_, i) => -w / 2 + 0.15 + (i * (w - 0.3)) / 6).map((x) => (
          <path key={x} d={`M${x} -.12 L${x} .12`} stroke={line} strokeWidth=".012" />
        ))}
        <path d={`M0 ${-d / 2} V${d / 2}`} stroke={line} strokeWidth=".012" strokeDasharray=".04 .03" />
      </>
    );
  if (id === "deskchair")
    return (
      <>
        <circle r={w / 2} fill={color} fillOpacity=".55" stroke={stroke} strokeWidth=".024" />
        <rect x={-w / 2 + 0.06} y={-d / 2 + 0.02} width={w - 0.12} height=".08" rx=".03" fill={color} stroke={stroke} strokeWidth=".016" />
      </>
    );
  if (id === "toilet")
    return (
      <>
        <rect x={-w / 2} y={-d / 2} width={w} height=".18" rx=".03" fill={porcelain} stroke={stroke} strokeWidth=".02" />
        <ellipse cx="0" cy={-d / 2 + 0.42} rx={w / 2 - 0.01} ry=".25" fill={porcelain} stroke={stroke} strokeWidth=".02" />
        <ellipse cx="0" cy={-d / 2 + 0.44} rx={w / 2 - 0.08} ry=".17" fill="none" stroke={line} strokeWidth=".012" />
      </>
    );
  if (id === "vanity")
    return (
      <>
        {base()}
        <ellipse cx="0" cy=".03" rx=".23" ry=".15" fill={porcelain} stroke={line} strokeWidth=".016" />
        <circle cx="0" cy={-d / 2 + 0.07} r=".025" fill="#9aa09a" />
        <path d={`M${-w / 2 + 0.04} ${-d / 2 + 0.015} H${w / 2 - 0.04}`} stroke="#9fb2b6" strokeWidth=".02" />
      </>
    );
  if (id === "shower")
    return (
      <>
        {base(porcelain, 1, 0.01)}
        <path d={`M${-w / 2} ${-d / 2} L${w / 2} ${d / 2} M${w / 2} ${-d / 2} L${-w / 2} ${d / 2}`} stroke={line} strokeWidth=".01" />
        <circle r=".04" fill="#9aa09a" />
        <path d={`M${-w / 2} ${d / 2 - 0.02} H${w * 0.2}`} stroke="#7fa3a6" strokeWidth=".025" />
      </>
    );
  if (id === "bathtub")
    return (
      <>
        {base(porcelain, 1, 0.08)}
        <rect x={-w / 2 + 0.07} y={-d / 2 + 0.07} width={w - 0.14} height={d - 0.14} rx=".2" fill="none" stroke={line} strokeWidth=".014" />
        <circle cx={-w / 2 + 0.18} cy="0" r=".03" fill="#9aa09a" />
        <circle cx={-w / 2 + 0.12} cy={-d / 2 + 0.06} r=".025" fill="#9aa09a" />
      </>
    );
  if (id === "towelrad")
    return base("#d7dad6", 0.9, 0.01);
  // Nightstand, chest of drawers, desk: furniture box with a front edge.
  return (
    <>
      {base()}
      <path d={`M${-w / 2 + 0.03} ${d / 2 - 0.05} H${w / 2 - 0.03}`} stroke={line} strokeWidth=".012" />
      {id === "desk" && <rect x=".0" y="-.1" width=".34" height=".24" fill="#3f423d" fillOpacity=".55" />}
    </>
  );
}
/** Catalog card picture of a bedroom or bathroom item. */
function BedBathGlyph({ id }: { id: string }) {
  const edge = "#7d7f74",
    oak = "#c9a77b",
    white = "#f3f1ea",
    iso = (fill: string, d: string) => <path d={d} fill={fill} stroke={edge} strokeWidth="1.2" />;
  switch (id) {
    case "bed2":
    case "bed1":
      return (
        <>
          <ellipse cx="50" cy="64" rx="32" ry="5" fill="#373e2b" opacity=".07" />
          {iso(id === "bed2" ? "#c9b9a0" : "#a9b49a", "M14 22v20l12 6V28Z")}
          {iso(white, "m14 42 40-18 34 16-40 20Z")}
          {iso(white, "m14 42v6l34 18 40-20v-6L48 58Z")}
          {iso(id === "bed2" ? "#c9b9a0" : "#a9b49a", "m30 50 34-16 24 10-40 20Z")}
          <ellipse cx="30" cy="38" rx="9" ry="4" fill="#fff" stroke={edge} strokeWidth=".8" />
          {id === "bed2" && <ellipse cx="44" cy="31" rx="9" ry="4" fill="#fff" stroke={edge} strokeWidth=".8" />}
        </>
      );
    case "wardrobe":
      return (
        <>
          {iso("#e8e1d1", "m28 8 26-6 20 8v56L48 72 28 62Z")}
          <path d="m28 8 20 10 26-8M48 18v54M38 13v54" fill="none" stroke={edge} />
          <path d="M35 34v12M41 37v12" stroke="#b39a62" strokeWidth="1.8" />
        </>
      );
    case "toilet":
      return (
        <>
          {iso(white, "M36 14h28v20H36Z")}
          <ellipse cx="50" cy="44" rx="18" ry="8" fill={white} stroke={edge} strokeWidth="1.2" />
          {iso(white, "M40 46h20l-2 18H42Z")}
          <ellipse cx="50" cy="43" rx="12" ry="4.5" fill="#dfe6e4" stroke={edge} strokeWidth=".8" />
        </>
      );
    case "vanity":
      return (
        <>
          {iso("#dfe7e8", "M32 4h36v26H32Z")}
          {iso(oak, "m22 44 30-10 26 10v20L50 72 22 62Z")}
          {iso(white, "m21 43 31-11 27 11-30 11Z")}
          <ellipse cx="50" cy="43" rx="10" ry="3.5" fill="#cfd6d4" stroke={edge} strokeWidth=".8" />
        </>
      );
    case "shower":
      return (
        <>
          {iso(white, "m16 56 34-14 34 14-34 14Z")}
          <path d="M18 54V8l32-6v40" fill="#bcd2ce" fillOpacity=".35" stroke="#7fa3a6" strokeWidth="1.2" />
          <path d="M68 46V12h-8" fill="none" stroke="#9aa09a" strokeWidth="2" />
          <ellipse cx="58" cy="14" rx="6" ry="2" fill="#9aa09a" />
        </>
      );
    case "bathtub":
      return (
        <>
          {iso(white, "m8 40 54-20 30 12v14L38 66 8 54Z")}
          {iso(white, "m8 40 54-20 30 12-54 20Z")}
          <path d="m18 40 44-16 20 8-44 16Z" fill="#cfe0dd" stroke={edge} strokeWidth=".8" />
          <path d="M66 24v-8h5" fill="none" stroke="#9aa09a" strokeWidth="2" />
        </>
      );
    case "towelrad":
      return (
        <>
          <path d="M38 6v60M62 6v60" stroke="#9aa09a" strokeWidth="2.5" />
          {[12, 20, 28, 36, 44, 52, 60].map((y) => (
            <path key={y} d={`M38 ${y}h24`} stroke="#b6bab4" strokeWidth="2" />
          ))}
          {iso("#a9b49a", "M42 10h16v22H42Z")}
        </>
      );
    case "deskchair":
      return (
        <>
          <path d="M50 52v10M38 66l12-4 12 4M44 70l6-8 6 8" stroke="#3e4239" strokeWidth="2" fill="none" />
          {iso("#7c8466", "m32 46 18-8 18 8-18 8Z")}
          {iso("#7c8466", "M36 14h28v26H36Z")}
        </>
      );
    case "desk":
      return (
        <>
          {iso(oak, "m12 34 46-16 30 12-46 16Z")}
          <path d="M16 36v26M42 46v24M84 32v26M56 20v22" stroke="#3e4239" strokeWidth="2" />
          {iso("#3f423d", "m46 28 12-4 8 3-12 4Z")}
        </>
      );
    default: // nightstand, dresser
      return (
        <>
          <ellipse cx="50" cy="64" rx="26" ry="4" fill="#373e2b" opacity=".07" />
          {iso(oak, id === "dresser" ? "m18 22 36-12 28 10v34L46 66 18 54Z" : "m28 30 24-9 20 8v26L48 64 28 54Z")}
          <path d={id === "dresser" ? "m18 22 28 12 36-14M46 34v32M18 30l28 12M18 38l28 12M18 46l28 12" : "m28 30 20 9 24-10M48 39v25M28 40l20 9"} fill="none" stroke={edge} />
          {id === "nightstand" && <path d="M54 22v-10" stroke="#b39a62" strokeWidth="1.5" />}
          {id === "nightstand" && <path d="m48 12 6-6 6 6Z" fill="#f1e6cc" stroke={edge} />}
        </>
      );
  }
}
/** Catalog card picture of a kitchen unit (isometric sketch). */
function KitchenGlyph({ id }: { id: string }) {
  const body = id === "krange" || id === "kfridge" || id === "kdish" || id === "khood" ? "#c9ccc6" : id === "kisland" ? "#c9a77b" : "#e8e1d1",
    edge = "#7d7f74";
  if (id === "kfridge")
    return (
      <>
        <path d="m34 10 22-8 16 8v54L50 72 34 64Z" fill={body} stroke={edge} strokeWidth="1.3" />
        <path d="m34 10 16 8 22-8M50 18v54" fill="none" stroke={edge} strokeWidth="1" />
        <path d="m34 44 16 8" stroke={edge} strokeWidth="1" />
        <path d="M46 24v14M46 54v8" stroke="#b39a62" strokeWidth="2" />
      </>
    );
  if (id === "khood")
    return (
      <>
        <path d="M44 4h12v26H44Z" fill={body} stroke={edge} strokeWidth="1.2" />
        <path d="m30 30h40l8 14H22Z" fill={body} stroke={edge} strokeWidth="1.3" />
        <path d="M22 44h56v4H22Z" fill="#9ea39c" stroke={edge} strokeWidth="1" />
      </>
    );
  if (id === "kwall")
    return (
      <>
        <path d="m20 16 38-12 24 10v30L44 56 20 46Z" fill={body} stroke={edge} strokeWidth="1.3" />
        <path d="m20 16 24 10 38-12M44 26v30M32 21v30" fill="none" stroke={edge} strokeWidth="1" />
        <path d="M27 40v6M39 45v6" stroke="#b39a62" strokeWidth="1.8" />
        <path d="M20 64h62" stroke="#c3c4b5" strokeWidth="1" strokeDasharray="3 3" />
      </>
    );
  const wide = id === "ksink" || id === "kisland";
  return (
    <>
      <ellipse cx="51" cy="64" rx="30" ry="5" fill="#373e2b" opacity=".07" />
      <path
        d={wide ? "m12 32 46-16 30 12v26L42 70 12 56Z" : "m22 30 34-13 24 11v28L46 68 22 56Z"}
        fill={body}
        stroke={edge}
        strokeWidth="1.3"
      />
      <path
        d={wide ? "m12 32 30 14 46-18M42 46v24" : "m22 30 24 12 34-14M46 42v26"}
        fill="none"
        stroke={edge}
        strokeWidth="1"
      />
      <path
        d={wide ? "m11 31 47-17 31 13-47 18Z" : "m21 29 35-13 25 11-35 14Z"}
        fill="#ece7dd"
        stroke="#a5987d"
      />
      {id === "ksink" && <ellipse cx="44" cy="30" rx="10" ry="4" fill="#9ea39c" stroke={edge} strokeWidth=".8" />}
      {id === "ksink" && <path d="M58 26v-9h6" fill="none" stroke="#b39a62" strokeWidth="2" />}
      {id === "krange" &&
        [[42, 24], [56, 19], [52, 31], [66, 26]].map(([x, y], i) => (
          <ellipse key={i} cx={x} cy={y} rx="5" ry="2.2" fill="none" stroke="#3f423d" strokeWidth="1.3" />
        ))}
      {id === "krange" && <path d="M26 44l16 8v10l-16-8Z" fill="#2c2f2b" />}
      {id === "kdish" && <path d="M24 40l20 10" stroke="#8e938d" strokeWidth="2" />}
      {id === "kbase" && <path d="M28 40l12 6M34 50v6" stroke="#b39a62" strokeWidth="1.8" />}
    </>
  );
}
export function ItemGlyph({
  id,
  color = "#b89c75",
}: {
  id: string;
  color?: string;
}) {
  const common = { fill: color, stroke: "#6d715e", strokeWidth: 1.5 };
  return (
    <svg
      viewBox="0 0 100 74"
      aria-hidden="true"
      className={`item-glyph glyph-${id}`}
    >
      <ellipse cx="51" cy="61" rx="29" ry="5" fill="#373e2b" opacity=".07" />
      {id === "bistro" ? (
        <>
          <path
            d="M49 31v27m-14 5 15-7 15 7"
            fill="none"
            stroke="#575b4b"
            strokeWidth="3"
          />
          <ellipse cx="50" cy="29" rx="29" ry="12" {...common} />
          <ellipse
            cx="50"
            cy="27"
            rx="29"
            ry="11"
            fill="#c3a57e"
            stroke="#8b785c"
          />
        </>
      ) : ["chair", "lounge", "banquette"].includes(id) ? (
        <>
          <path
            d="m29 43-3 20m42-20 4 20M39 36v21m20-21v21"
            stroke="#7d674b"
            strokeWidth="3"
          />
          <path d="M29 39V19q22-10 40 0v21l-8 7H37Z" {...common} />
          <path d="m29 40 16-7 25 6-17 12Z" fill="#ccb794" stroke="#8c785c" />
          <path d="M29 19v17m40-17v17" stroke="#f8f4e9" opacity=".6" />
        </>
      ) : id === "plant" ? (
        <>
          <path d="m38 46 5 17h17l5-17" fill="#bc8668" />
          <ellipse cx="51" cy="46" rx="14" ry="4" fill="#9c7359" />
          <path d="M51 48V14" stroke="#77825b" strokeWidth="2" />
          {[
            [-11, 13, 25],
            [10, 22, -30],
            [-12, 30, 35],
            [13, 9, -40],
            [0, 0, 5],
          ].map(([x, y, r], i) => (
            <ellipse
              key={i}
              cx={51 + x}
              cy={14 + y}
              rx="11"
              ry="5"
              fill={i % 2 ? "#8c9a72" : "#6f825a"}
              transform={`rotate(${r} ${51 + x} ${14 + y})`}
            />
          ))}
        </>
      ) : id === "lamp" ? (
        <>
          <ellipse cx="50" cy="61" rx="13" ry="4" fill="#a79a79" />
          <path d="M50 23v38" stroke="#a79a79" strokeWidth="3" />
          <circle cx="50" cy="21" r="13" fill="#eee8cf" stroke="#bfb59a" />
        </>
      ) : id === "rack" ? (
        <>
          <path
            d="M25 61V14h50v47M22 61h9m39 0h10"
            stroke="#656e5c"
            strokeWidth="3"
            fill="none"
          />
          {[33, 43, 53, 63].map((x, i) => (
            <path
              key={x}
              d={`m${x} 19 -6 8 3 4v19h12V30l3-3-7-8Z`}
              fill={["#c5ba9f", "#8c967e", "#b7a287", "#e0d7c4"][i]}
              stroke="#6f755f"
              strokeWidth=".6"
            />
          ))}
        </>
      ) : id === "shelf" || id === "partition" ? (
        <>
          <path
            d="M23 61V12h54v49"
            fill="none"
            stroke="#857354"
            strokeWidth="3"
          />
          {(id === "shelf" ? [22, 35, 48, 61] : [31, 41, 51, 61, 71]).map(
            (n) =>
              id === "shelf" ? (
                <path
                  key={n}
                  d={`M23 ${n}h54`}
                  stroke="#b49870"
                  strokeWidth="4"
                />
              ) : (
                <path
                  key={n}
                  d={`M${n} 12v49`}
                  stroke="#b49870"
                  strokeWidth="5"
                />
              ),
          )}
          {id === "shelf" && (
            <>
              <path
                d="M30 20v-6m5 6v-7m5 7v-6M57 33v-6m6 6v-8M38 46v-7m8 7v-5"
                stroke="#7c896b"
                strokeWidth="5"
              />
            </>
          )}
        </>
      ) : BALCONY_IDS.has(id) ? (
        <BalconyGlyph id={id} />
      ) : GARAGE_IDS.has(id) || LAUNDRY_IDS.has(id) ? (
        <GarageLaundryGlyph id={id} />
      ) : isPerson(id) ? (
        <PersonGlyph id={id} />
      ) : OFFICE_IDS.has(id) ? (
        <OfficeGlyph id={id} />
      ) : GARDEN_IDS.has(id) ? (
        <GardenGlyph id={id} />
      ) : WALL_DECOR_IDS.has(id) ? (
        <WallDecorGlyph id={id} />
      ) : LIVING_IDS.has(id) ? (
        <LivingGlyph id={id} />
      ) : BED_BATH_IDS.has(id) ? (
        <BedBathGlyph id={id} />
      ) : KITCHEN_IDS.has(id) ? (
        <KitchenGlyph id={id} />
      ) : id === "elevator" ? (
        <>
          <path d="M30 8h40v62H30Z" fill="#e4e0d6" stroke="#7d7f74" strokeWidth="1.2" />
          <path d="M40 30h20v40H40Z" fill="#c8ccc8" stroke="#7d7f74" strokeWidth="1" />
          <path d="M50 30v40" stroke="#7d7f74" strokeWidth="1" />
          <path d="M44 20l6-6 6 6M44 22h12" fill="none" stroke="#3e4239" strokeWidth="1.5" />
        </>
      ) : isStair(id) ? (
        <StairGlyph kind={stairKind(id)!} />
      ) : id === "rug" ? (
        <path
          d="m14 45 42-21 32 18-42 22Z"
          fill="#cbbb9d"
          stroke="#a99474"
          strokeWidth="2"
        />
      ) : id === "stool" ? (
        <>
          <path
            d="m37 27-5 35m30-35 6 35M34 49h32"
            stroke="#626951"
            strokeWidth="3"
          />
          <ellipse cx="50" cy="26" rx="19" ry="8" {...common} />
        </>
      ) : (
        <>
          <path d="m21 30 37-15 24 12v29L45 67 21 52Z" {...common} />
          <path d="m21 30 24 12 37-15M45 42v25" stroke="#766d59" fill="none" />
          {["counter", "communal", "bench"].includes(id) && (
            <path
              d="m21 29 37-15 25 11-38 16Z"
              fill="#ded6bf"
              stroke="#a5987d"
            />
          )}
          {id === "counter" &&
            [27, 32, 37, 42].map((x) => (
              <path
                key={x}
                d={`M${x} ${34 + (x - 27) * 0.5}v18`}
                stroke="#dfc09a"
              />
            ))}
        </>
      )}
    </svg>
  );
}

export default function Plan(p: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: -1.5, y: -1.5, w: 13, h: 11 });
  const [cursor, setCursor] = useState<Vec2 | null>(null),
    [start, setStart] = useState<Vec2 | null>(null),
    [snapLabel, setSnapLabel] = useState("");
  // Calibration: two picked plan points, then a real-length entry.
  const wallPress = useRef<Vec2 | null>(null); // client px of a wall-tool press
  // Measure tool: the last measured line stays until the next one.
  const [measure, setMeasure] = useState<{ a: Vec2; b: Vec2 } | null>(null),
    measuring = useRef(false);
  const [calPts, setCalPts] = useState<Vec2[]>([]),
    [calLength, setCalLength] = useState("");
  const drag = useRef<{
    type: "entity" | "vertex" | "pan" | "underlay" | "bulge";
    underlay?: Underlay;
    id: string;
    point: Vec2;
    client: Vec2;
    base: Design;
    view: typeof view;
    ids: string[];
    moved: boolean;
    last: Design;
    error?: string;
  } | null>(null);
  function fit() {
    const vs = p.design.vertices,
      el = svg.current;
    if (!el) return;
    const minX = vs.length ? Math.min(...vs.map((v) => v.x)) : 0,
      maxX = vs.length ? Math.max(...vs.map((v) => v.x)) : 10,
      minY = vs.length ? Math.min(...vs.map((v) => v.y)) : 0,
      maxY = vs.length ? Math.max(...vs.map((v) => v.y)) : 8;
    const ratio = el.clientWidth / Math.max(1, el.clientHeight),
      w = Math.max(maxX - minX + 2.6, (maxY - minY + 2.6) * ratio),
      h = w / ratio;
    setView({ x: (minX + maxX - w) / 2, y: (minY + maxY - h) / 2, w, h });
  }
  useEffect(() => {
    fit();
  }, [p.fitKey, p.design.id]);
  useEffect(() => {
    const observer = new ResizeObserver(fit);
    if (svg.current) observer.observe(svg.current);
    return () => observer.disconnect();
  }, [p.design.id]);
  useEffect(() => {
    setStart(null);
    setCalPts([]);
    setCalLength("");
    setMeasure(null);
    measuring.current = false;
  }, [p.tool]);
  function applyCalibration() {
    if (!p.underlay || calPts.length < 2) return;
    try {
      p.onUnderlayChange(
        calibrateUnderlay(p.underlay, calPts[0], calPts[1], Number(calLength)),
      );
      p.setTool("select");
    } catch (e) {
      p.onError((e as Error).message);
    }
  }
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setStart(null);
        p.setTool("select");
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [p.setTool]);
  const coordinate = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect();
    return {
      x: view.x + ((e.clientX - r.left) / r.width) * view.w,
      y: view.y + ((e.clientY - r.top) / r.height) * view.h,
    };
  };
  /** Snap the direction from `from` to `q` to 45° steps when close. */
  /** Ctrl or Shift held: strictly horizontal or vertical from `from`. */
  function locked(e: { ctrlKey: boolean; shiftKey: boolean; metaKey: boolean }, from: Vec2, q: Vec2) {
    if (!(e.ctrlKey || e.shiftKey || e.metaKey)) return null;
    const s = straighten(from, q);
    setSnapLabel(s.y === from.y ? "Straight: horizontal" : "Straight: vertical");
    return s;
  }
  function angleSnap(from: Vec2, q: Vec2) {
    const angle = Math.atan2(q.y - from.y, q.x - from.x),
      target = (Math.round(angle / (Math.PI / 4)) * Math.PI) / 4;
    if (Math.abs(angle - target) >= 0.08) return q;
    const l = distance(from, q);
    setSnapLabel(`${Math.round((target * 180) / Math.PI)}° angle`);
    return { x: from.x + Math.cos(target) * l, y: from.y + Math.sin(target) * l };
  }
  function snap(point: Vec2) {
    const threshold = view.w * 0.018;
    const v = p.design.vertices.find((v) => distance(v, point) < threshold);
    if (v) {
      setSnapLabel("Endpoint");
      return { x: v.x, y: v.y };
    }
    const below = p.ghost?.vertices.find((v) => distance(v, point) < threshold);
    if (below) {
      setSnapLabel("Floor below");
      return { x: below.x, y: below.y };
    }
    for (const w of p.design.walls) {
      if (wallArc(p.design, w)) continue;
      const q = projectPoint(point, ...wallPoints(p.design, w));
      if (distance(point, q) < threshold * 0.6) {
        setSnapLabel("Wall junction");
        return { x: q.x, y: q.y };
      }
    }
    let s = {
      x: Math.round(point.x * 10) / 10,
      y: Math.round(point.y * 10) / 10,
    };
    setSnapLabel("100 mm grid");
    if (start) {
      const angle = Math.atan2(s.y - start.y, s.x - start.x),
        target = (Math.round(angle / (Math.PI / 4)) * Math.PI) / 4;
      if (Math.abs(angle - target) < 0.08) {
        const l = distance(start, s);
        s = {
          x: start.x + Math.cos(target) * l,
          y: start.y + Math.sin(target) * l,
        };
        setSnapLabel(`${Math.round((target * 180) / Math.PI)}° angle`);
      }
    }
    return s;
  }
  const apply = (d: Design, commit = true) => {
    try {
      p.onChange(checked(d), commit);
      return true;
    } catch (e) {
      if (commit) p.onError((e as Error).message);
      return false;
    }
  };
  function down(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 && e.button !== 1) return;
    const point = coordinate(e),
      target = e.target as SVGElement,
      id = target.closest("[data-entity]")?.getAttribute("data-entity") || "",
      vertex = target.getAttribute("data-vertex"),
      bulge = target.getAttribute("data-bulge");
    if (p.tool === "pan" || e.button === 1 || e.altKey) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = {
        type: "pan",
        id: "",
        point,
        client: { x: e.clientX, y: e.clientY },
        base: p.design,
        view,
        ids: [],
        moved: false,
        last: p.design,
      };
      return;
    }
    if (p.tool === "measure" || p.tool === "dimension" || p.tool === "section") {
      const q = snap(point);
      setMeasure({ a: q, b: q });
      measuring.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (p.tool === "calibrate") {
      if (!p.underlay) {
        p.onError("Upload a plan image before calibrating.");
        return;
      }
      // Raw (unsnapped) points: calibration must follow the image, not the grid.
      setCalPts((pts) => (pts.length >= 2 ? [point] : [...pts, point]));
      return;
    }
    if (p.tool === "underlay") {
      if (!p.underlay) {
        p.onError("Upload a plan image first.");
        return;
      }
      if (p.underlay.locked) {
        p.onError("The plan image is locked. Unlock it to move it.");
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = {
        type: "underlay",
        underlay: p.underlay,
        id: "",
        point,
        client: { x: e.clientX, y: e.clientY },
        base: p.design,
        view,
        ids: [],
        moved: false,
        last: p.design,
      };
      return;
    }
    if (p.tool === "wall") {
      // Press-drag-release draws one wall from the press point to the release
      // point (committed in up()). A plain click draws nothing.
      setStart(snap(point));
      e.currentTarget.setPointerCapture(e.pointerId);
      wallPress.current = { x: e.clientX, y: e.clientY };
      return;
    }
    if (p.tool === "furniture") {
      const d = clone(p.design),
        q = snap(point),
        item = [...CATALOG, ...CUSTOM_CATALOG].find((c) => c.id === p.placeId),
        // Wall pieces snap to the nearest wall, back against it.
        face = item?.wall ? nearestWallFace(p.design, point, 1.2) : null,
        f = {
          id: uid("f"),
          catalogId: p.placeId,
          x: face ? face.x + face.nx * ((item?.depth ?? 0) / 2 + 0.005) : q.x,
          y: face ? face.y + face.ny * ((item?.depth ?? 0) / 2 + 0.005) : q.y,
          rotation: face
            ? Math.round(((Math.atan2(-face.nx, face.ny) * 180) / Math.PI) * 100) / 100
            : 0,
          // A staircase rises exactly to the floor above.
          ...(isStair(p.placeId) || isElevator(p.placeId) ? { height: floorToFloor(p.design) } : {}),
        };
      d.furniture.push(f);
      if (apply(d)) {
        p.onSelect(f.id);
        p.setTool("select");
      }
      return;
    }
    if (p.tool === "light") {
      const kind = p.lightKind ?? "pendant",
        d = clone(p.design),
        q = snap(point),
        face = kind === "wall" ? nearestWallFace(p.design, point) : null;
      if (kind === "wall" && !face) {
        p.onError("Click near a wall to hang a wall lamp.");
        return;
      }
      const l: Light = {
        id: uid("light"),
        // A wall lamp sits 7 cm out from the wall face.
        x: face ? face.x + face.nx * 0.07 : q.x,
        y: face ? face.y + face.ny * 0.07 : q.y,
        height:
          kind === "wall" ? 1.8 : kind === "ceiling" ? Math.round((storeyHeight(p.design) - 0.05) * 100) / 100 : 2.6,
        intensity: kind === "wall" ? 10 : 40,
        color: "#ffe4b8",
        ...(kind === "pendant" ? {} : { kind }),
      };
      d.lights.push(l);
      if (apply(d)) {
        p.onSelect(l.id);
        p.setTool("select");
      }
      return;
    }
    if (p.tool === "door" || p.tool === "window") {
      const w =
        p.design.walls.find((w) => w.id === id) ||
        p.design.walls.find((w) => wallProject(p.design, w, point).dist < 0.3);
      if (!w) {
        p.onError("Click a wall to host the opening.");
        return;
      }
      const along = wallProject(p.design, w, point).t,
        length = wallLength(p.design, w),
        d = clone(p.design),
        width = p.tool === "door" ? 1 : 1.4,
        o = {
          id: uid(p.tool),
          wallId: w.id,
          type: p.tool,
          offset: Math.max(
            0.05,
            Math.min(length - width - 0.05, along - width / 2),
          ),
          width,
          height:
            p.tool === "door"
              ? Math.min(2.2, w.height)
              : Math.min(1.3, w.height - 0.9),
          sill: p.tool === "door" ? 0 : 0.9,
          angle: p.tool === "door" ? 85 : 0,
        };
      d.openings.push(o);
      if (apply(d)) {
        p.onSelect(o.id);
        p.setTool("select");
      }
      return;
    }
    const ids = id
      ? e.shiftKey
        ? p.selectedIds.includes(id)
          ? p.selectedIds.filter((v) => v !== id)
          : [...p.selectedIds, id]
        : p.selectedIds.includes(id)
          ? p.selectedIds
          : [id]
      : [];
    if ((id && !p.selectedIds.includes(id)) || e.shiftKey || !id)
      p.onSelect(id, e.shiftKey);
    if (bulge) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = {
        type: "bulge",
        id: bulge,
        point,
        client: { x: e.clientX, y: e.clientY },
        base: clone(p.design),
        view,
        ids,
        moved: false,
        last: p.design,
      };
      return;
    }
    if (
      vertex ||
      (id &&
        (p.design.walls.some((w) => w.id === id) ||
          p.design.furniture.some((f) => f.id === id) ||
          p.design.openings.some((o) => o.id === id) ||
          p.design.lights.some((l) => l.id === id) ||
          p.design.dimensions?.some((m) => m.id === id)))
    ) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = {
        type: vertex ? "vertex" : "entity",
        id: vertex || id,
        point,
        client: { x: e.clientX, y: e.clientY },
        base: clone(p.design),
        view,
        ids,
        moved: false,
        last: p.design,
      };
    }
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const raw = coordinate(e);
    if (!drag.current) {
      if (p.tool === "measure" || p.tool === "dimension" || p.tool === "section") {
        const q = snap(raw);
        setCursor(q);
        if (measuring.current)
          setMeasure((m) => (m ? { ...m, b: locked(e, m.a, q) ?? angleSnap(m.a, q) } : m));
        return;
      }
      if (p.tool === "wall" && start) {
        const q = snap(raw);
        setCursor(locked(e, start, q) ?? q);
        return;
      }
      if (p.tool === "calibrate") setCursor(raw);
      else if (p.tool !== "select" && p.tool !== "pan" && p.tool !== "underlay")
        setCursor(snap(raw));
      return;
    }
    const t = drag.current;
    if (
      Math.hypot(e.clientX - t.client.x, e.clientY - t.client.y) < 3 &&
      !t.moved
    )
      return;
    t.moved = true;
    if (t.type === "pan") {
      setView({
        ...t.view,
        x:
          t.view.x -
          ((e.clientX - t.client.x) / svg.current!.clientWidth) * t.view.w,
        y:
          t.view.y -
          ((e.clientY - t.client.y) / svg.current!.clientHeight) * t.view.h,
      });
      return;
    }
    if (t.type === "underlay" && t.underlay) {
      p.onUnderlayChange({
        ...t.underlay,
        x: t.underlay.x + raw.x - t.point.x,
        y: t.underlay.y + raw.y - t.point.y,
      });
      return;
    }
    const d = clone(t.base),
      dx = Math.round((raw.x - t.point.x) * 10) / 10,
      dy = Math.round((raw.y - t.point.y) * 10) / 10;
    if (t.type === "bulge") {
      // Bend: the handle's distance from the chord along its normal, to the
      // centimetre; near the chord it snaps back to straight.
      const w = d.walls.find((w) => w.id === t.id)!,
        [a, b] = wallPoints(d, w),
        c = distance(a, b),
        n = { x: -(b.y - a.y) / c, y: (b.x - a.x) / c },
        s =
          (raw.x - (a.x + b.x) / 2) * n.x + (raw.y - (a.y + b.y) / 2) * n.y,
        bulge = Math.max(-c / 2, Math.min(c / 2, Math.round(s * 100) / 100));
      if (Math.abs(bulge) < view.w * 0.012) delete w.bulge;
      else w.bulge = bulge;
      setSnapLabel(w.bulge ? "" : "Straight");
    } else if (t.type === "vertex") {
      const v = d.vertices.find((v) => v.id === t.id)!;
      v.x += dx;
      v.y += dy;
    } else {
      const vs = new Set<string>();
      for (const id of t.ids) {
        const f =
          d.furniture.find((f) => f.id === id) ||
          d.lights.find((l) => l.id === id);
        if (f) {
          f.x += dx;
          f.y += dy;
        }
        const m = d.dimensions?.find((m) => m.id === id);
        if (m) {
          m.a = { x: m.a.x + dx, y: m.a.y + dy };
          m.b = { x: m.b.x + dx, y: m.b.y + dy };
        }
        const w = d.walls.find((w) => w.id === id);
        if (w) {
          vs.add(w.a);
          vs.add(w.b);
        }
        const o = d.openings.find((o) => o.id === id);
        if (o && !t.ids.includes(o.wallId)) {
          const host = d.walls.find((w) => w.id === o.wallId)!,
            along = wallPointAt(d, host, o.offset + o.width / 2);
          o.offset += dx * along.ux + dy * along.uy;
        }
      }
      for (const v of d.vertices)
        if (vs.has(v.id)) {
          v.x += dx;
          v.y += dy;
        }
    }
    try {
      checked(d);
      p.onChange(d, false);
      t.last = d;
      t.error = undefined;
    } catch (e) {
      t.error = (e as Error).message;
    }
  }
  function up(e: React.PointerEvent<SVGSVGElement>) {
    if (measuring.current) {
      measuring.current = false;
      // The dimension tool keeps the line in the design.
      if (p.tool === "dimension" && measure) {
        if (distance(measure.a, measure.b) >= 0.05) {
          const d = clone(p.design),
            m = { id: uid("dim"), a: measure.a, b: measure.b };
          (d.dimensions ??= []).push(m);
          apply(d);
        }
        setMeasure(null);
      }
      if (p.tool === "section" && measure) {
        if (distance(measure.a, measure.b) >= 0.1) {
          const d = clone(p.design),
            idx = (d.sections?.length ?? 0),
            name = String.fromCharCode(65 + (idx % 26)),
            s: SectionLine = { id: uid("sec"), a: measure.a, b: measure.b, name };
          (d.sections ??= []).push(s);
          apply(d);
          p.onSectionPlaced?.(s.id);
        }
        setMeasure(null);
      }
      return;
    }
    const press = wallPress.current;
    wallPress.current = null;
    if (press) {
      const dragged =
        start &&
        e.type === "pointerup" &&
        Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6;
      if (dragged) {
        try {
          const end = snap(coordinate(e));
          p.onChange(addWall(p.design, start, locked(e, start, end) ?? end), true);
        } catch (err) {
          p.onError((err as Error).message);
        }
      }
      setStart(null);
      return;
    }
    const t = drag.current;
    drag.current = null;
    if (t?.moved && t.type !== "pan" && t.type !== "underlay") {
      apply(t.last, true);
      if (t.error) p.onError(t.error + " Kept the last valid position.");
    }
  }
  function zoom(factor: number, point?: Vec2) {
    setView((v) => {
      const w = Math.max(2, Math.min(100, v.w * factor)),
        h = (w / v.w) * v.h,
        c = point || { x: v.x + v.w / 2, y: v.y + v.h / 2 };
      return {
        x: c.x - ((c.x - v.x) * w) / v.w,
        y: c.y - ((c.y - v.y) * h) / v.h,
        w,
        h,
      };
    });
  }
  const rooms = detectRooms(p.design),
    seats = floorSeats(p.design).rooms,
    textSize = Math.max(0.22, view.w * 0.023),
    wallEnds = new Map<string, number>();
  for (const w of p.design.walls)
    for (const id of [w.a, w.b]) wallEnds.set(id, (wallEnds.get(id) || 0) + 1);
  const openEnds = p.design.vertices.filter((v) => wallEnds.get(v.id) === 1),
    calLine =
      calPts.length === 2
        ? calPts
        : calPts.length === 1 && cursor
          ? [calPts[0], cursor]
          : null;
  return (
    <div className={`plan-host tool-${p.tool}`}>
      <svg
        ref={svg}
        data-testid="plan-canvas"
        aria-label="Measured floor plan"
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={(e) => {
          zoom(e.deltaY > 0 ? 1.08 : 1 / 1.08, coordinate(e));
        }}
      >
        <defs>
          <pattern
            id="plan-grid"
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
          >
            <rect width="5" height="5" fill="#f0f0ea" />
            {/* minor 1 m lines */}
            <path
              d="M1,0 V5 M2,0 V5 M3,0 V5 M4,0 V5 M0,1 H5 M0,2 H5 M0,3 H5 M0,4 H5"
              fill="none"
              stroke="#c8cebc"
              strokeWidth=".012"
            />
            {/* major 5 m lines */}
            <path
              d="M0,0 V5 M0,0 H5"
              fill="none"
              stroke="#9aa48a"
              strokeWidth=".028"
            />
          </pattern>
          <pattern
            id="floor-grid"
            width=".6"
            height=".6"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M.6 0H0V.6"
              fill="none"
              stroke="#c3c4b5"
              strokeWidth=".01"
            />
          </pattern>
          <pattern
            id="counter-lines"
            width=".1"
            height=".1"
            patternUnits="userSpaceOnUse"
          >
            <path d="M0 0V.1" stroke="#ac9471" strokeWidth=".015" />
          </pattern>
        </defs>
        <rect
          x={view.x}
          y={view.y}
          width={view.w}
          height={view.h}
          fill="url(#plan-grid)"
        />
        {rooms.map((r) => (
          <g key={r.id}>
            <polygon
              data-entity={r.id}
              points={r.points.map((p) => `${p.x},${p.y}`).join(" ")}
              fill={floorTint(roomFloorMaterial(p.design, r.id))}
            />
            <polygon
              points={r.points.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="url(#floor-grid)"
              pointerEvents="none"
            />
            {roomType(p.design.roomTypes?.[r.id]) && (
              <polygon
                data-testid="room-type-tint"
                points={r.points.map((p) => `${p.x},${p.y}`).join(" ")}
                fill={roomType(p.design.roomTypes?.[r.id])!.color}
                fillOpacity=".16"
                pointerEvents="none"
              />
            )}
          </g>
        ))}
        {p.ghost && (
          <g className="plan-ghost" pointerEvents="none" data-testid="plan-ghost">
            {p.ghost.walls.map((w) => {
              return (
                <path
                  key={w.id}
                  d={wallPath(p.ghost!, w)}
                  fill="none"
                  stroke="#9aa08f"
                  strokeOpacity=".35"
                  strokeWidth={w.thickness}
                  strokeLinecap="square"
                />
              );
            })}
            {/* Stairs from the floor below arrive here: an open hole. */}
            {stairOpenings(p.ghost).map((poly, i) => {
              const pts = poly.map((q) => `${q.x},${q.y}`).join(" "),
                { x: cx, y: cy } = polygonCentroid(poly);
              return (
                <g key={`stair-${i}`} data-testid="stair-opening">
                  <polygon
                    points={pts}
                    fill="#f8f8f2"
                    stroke="#8c7a5c"
                    strokeWidth=".025"
                    strokeDasharray=".1 .06"
                  />
                  {poly.length === 4 && (
                    <path
                      d={`M${poly[0].x} ${poly[0].y} L${poly[2].x} ${poly[2].y} M${poly[1].x} ${poly[1].y} L${poly[3].x} ${poly[3].y}`}
                      stroke="#b5a585"
                      strokeWidth=".012"
                    />
                  )}
                  <text
                    x={cx}
                    y={cy}
                    textAnchor="middle"
                    fontSize=".16"
                    fill="#6d5a3d"
                    paintOrder="stroke"
                    stroke="#f8f8f2"
                    strokeWidth=".05"
                  >
                    Stairs from below
                  </text>
                </g>
              );
            })}
            {liftOpenings(p.ghost).map((poly, i) => {
              const c = polygonCentroid(poly);
              return (
                <g key={`lift-${i}`} pointerEvents="none" data-testid="lift-opening">
                  <polygon points={poly.map((q) => `${q.x},${q.y}`).join(" ")} fill="#f8f8f2" stroke="#8c7a5c" strokeWidth=".025" strokeDasharray=".1 .06" />
                  <path d={`M${poly[0].x} ${poly[0].y} L${poly[2].x} ${poly[2].y} M${poly[1].x} ${poly[1].y} L${poly[3].x} ${poly[3].y}`} stroke="#b5a585" strokeWidth=".012" />
                  <text x={c.x} y={c.y} textAnchor="middle" fontSize=".16" fill="#6d5a3d" paintOrder="stroke" stroke="#f8f8f2" strokeWidth=".05">
                    Lift shaft
                  </text>
                </g>
              );
            })}
          </g>
        )}
        {/* Above the opaque room floors so it stays visible, below walls so
            traced walls read clearly on top of it. */}
        {p.underlay?.visible && (
          <image
            data-testid="plan-underlay"
            href={p.underlay.src}
            x={p.underlay.x}
            y={p.underlay.y}
            width={p.underlay.width * p.underlay.scale}
            height={p.underlay.height * p.underlay.scale}
            opacity={p.underlay.opacity}
            preserveAspectRatio="none"
            pointerEvents="none"
          />
        )}
        {p.design.walls.map((w) => {
          const [a, b] = wallPoints(p.design, w),
            l = wallLength(p.design, w),
            chord = distance(a, b),
            arc = wallArc(p.design, w),
            selected = p.selectedIds.includes(w.id),
            dx = ((b.y - a.y) / chord) * 0.52,
            dy = (-(b.x - a.x) / chord) * 0.52,
            // Bend handle: the arc's midpoint (chord midpoint when straight).
            handle = arc?.mid ?? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          return (
            <g key={w.id}>
              <path
                data-entity={w.id}
                data-testid={w.id}
                d={wallPath(p.design, w)}
                fill="none"
                stroke={selected ? "#cc8352" : "#66705d"}
                strokeWidth={w.thickness}
                strokeLinecap="square"
              />
              <path
                data-entity={w.id}
                d={wallPath(p.design, w)}
                fill="none"
                stroke="transparent"
                strokeWidth={Math.max(0.25, w.thickness)}
              />
              {arc ? (
                <text
                  className="dimensions"
                  pointerEvents="none"
                  x={handle.x + (handle.x - arc.o.x) / arc.r * 0.45}
                  y={handle.y + (handle.y - arc.o.y) / arc.r * 0.45}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={textSize}
                  fill="#727b69"
                  paintOrder="stroke"
                  stroke="#f8f8f2"
                  strokeWidth=".07"
                >
                  {l.toFixed(2)} m
                </text>
              ) : (
              <g className="dimensions" pointerEvents="none">
                <path
                  d={`M${a.x + dx * 0.6} ${a.y + dy * 0.6} L${a.x + dx * 1.35} ${a.y + dy * 1.35} M${b.x + dx * 0.6} ${b.y + dy * 0.6} L${b.x + dx * 1.35} ${b.y + dy * 1.35} M${a.x + dx} ${a.y + dy} L${b.x + dx} ${b.y + dy}`}
                  stroke="#9aa08f"
                  strokeWidth=".012"
                />
                <text
                  x={(a.x + b.x) / 2 + dx}
                  y={(a.y + b.y) / 2 + dy}
                  dy="-.07"
                  textAnchor="middle"
                  fontSize={textSize}
                  fill="#727b69"
                  paintOrder="stroke"
                  stroke="#f8f8f2"
                  strokeWidth=".07"
                >
                  {l.toFixed(2)} m
                </text>
              </g>
              )}
              {selected && (
                <rect
                  data-entity={w.id}
                  data-bulge={w.id}
                  data-testid="bulge-handle"
                  x={handle.x - 0.09}
                  y={handle.y - 0.09}
                  width=".18"
                  height=".18"
                  transform={`rotate(45 ${handle.x} ${handle.y})`}
                  fill="#fff9ed"
                  stroke="#cb8556"
                  strokeWidth=".035"
                  className="bulge-handle"
                >
                  <title>Drag to curve the wall; drag back to the line to straighten</title>
                </rect>
              )}
              {selected &&
                [a, b].map((v) => (
                  <circle
                    key={v.id}
                    data-entity={w.id}
                    data-vertex={v.id}
                    cx={v.x}
                    cy={v.y}
                    r=".11"
                    fill="#fff9ed"
                    stroke="#cb8556"
                    strokeWidth=".035"
                    className="vertex-handle"
                  />
                ))}
            </g>
          );
        })}
        {p.design.openings.map((o) => {
          const pose = openingPose(p.design, o),
            selected = p.selectedIds.includes(o.id),
            w = p.design.walls.find((w) => w.id === o.wallId)!,
            r = o.width;
          return (
            <g
              key={o.id}
              data-entity={o.id}
              data-testid={o.id}
              transform={`translate(${pose.x} ${pose.y}) rotate(${(pose.rotation * 180) / Math.PI})`}
            >
              <rect
                x="0"
                y={-w.thickness / 2 - 0.015}
                width={r}
                height={w.thickness + 0.03}
                fill="#f4f3ea"
                stroke={selected ? "#d68a53" : "#9aab9c"}
                strokeWidth=".02"
              />
              {o.type === "door" ? (
                <DoorSymbol o={o} wallThickness={w.thickness} selected={selected} side={doorStyle(o) === "garage" ? garageSide(p.design, o) : 1} />
              ) : (
                <>
                  <line
                    x1="0"
                    x2={r}
                    y1="-.045"
                    y2="-.045"
                    stroke="#87a4a4"
                    strokeWidth=".025"
                  />
                  <line
                    x1="0"
                    x2={r}
                    y1=".045"
                    y2=".045"
                    stroke="#87a4a4"
                    strokeWidth=".025"
                  />
                  {/* Mullions: centre post, thirds for a grid, none for a
                      picture window; a round window shows its circle. */}
                  {(windowStyle(o) === "grid"
                    ? [r / 3, (2 * r) / 3]
                    : windowStyle(o) === "standard"
                      ? [r / 2]
                      : windowStyle(o) === "curtain"
                        ? curtainPosts(r).map((f) => f * r)
                        : []
                  ).map((x) => (
                    <line key={x} x1={x} x2={x} y1="-.09" y2=".09" stroke="#87a4a4" strokeWidth=".025" />
                  ))}
                  {windowStyle(o) === "round" && (
                    <circle cx={r / 2} cy="0" r=".08" fill="none" stroke="#87a4a4" strokeWidth=".02" />
                  )}
                </>
              )}
            </g>
          );
        })}
        {p.design.furniture.map((f) => {
          const c = [...CATALOG, ...CUSTOM_CATALOG].find((c) => c.id === f.catalogId),
            s = furnitureSize(f),
            selected = p.selectedIds.includes(f.id),
            warning = p.warnings.find(
              (w) => w.ids.includes(f.id) && w.kind !== "contact",
            ),
            stroke = warning ? "#d28c48" : selected ? "#dc925b" : "#96957c",
            id = f.catalogId;
          return (
            <g
              key={f.id}
              data-entity={f.id}
              data-testid={f.id}
              transform={`translate(${f.x} ${f.y}) rotate(${f.rotation})`}
              className="plan-furniture"
            >
              <rect
                x={-s.width / 2 - 0.06}
                y={-s.depth / 2 - 0.06}
                width={s.width + 0.12}
                height={s.depth + 0.12}
                rx=".035"
                fill="transparent"
                stroke={selected ? "#de925c" : warning ? "#d2a060" : "none"}
                strokeWidth=".025"
                strokeDasharray={warning ? ".08 .04" : undefined}
              />
              {BALCONY_IDS.has(id) ? (
                <BalconySymbol id={id} w={s.width} d={s.depth} stroke={stroke} />
              ) : GARAGE_IDS.has(id) || LAUNDRY_IDS.has(id) ? (
                <GarageLaundrySymbol id={id} w={s.width} d={s.depth} color={f.color ?? c?.color ?? "#a7a08c"} stroke={stroke} />
              ) : isPerson(id) ? (
                <PersonSymbol id={id} w={s.width} d={s.depth} color={f.color ?? c?.color ?? "#8a9a86"} stroke={stroke} />
              ) : OFFICE_IDS.has(id) ? (
                <OfficeSymbol id={id} w={s.width} d={s.depth} stroke={stroke} />
              ) : GARDEN_IDS.has(id) ? (
                <GardenSymbol id={id} w={s.width} d={s.depth} stroke={stroke} />
              ) : WALL_DECOR_IDS.has(id) ? (
                <WallDecorSymbol id={id} w={s.width} d={s.depth} stroke={stroke} />
              ) : LIVING_IDS.has(id) ? (
                <LivingSymbol
                  id={id}
                  w={s.width}
                  d={s.depth}
                  color={f.color ?? c?.color ?? "#a7a08c"}
                  stroke={stroke}
                />
              ) : BED_BATH_IDS.has(id) ? (
                <BedBathSymbol
                  id={id}
                  w={s.width}
                  d={s.depth}
                  color={f.color ?? c?.color ?? "#e4dccb"}
                  stroke={stroke}
                />
              ) : KITCHEN_IDS.has(id) ? (
                <KitchenSymbol
                  id={id}
                  w={s.width}
                  d={s.depth}
                  color={f.color ?? c?.color ?? "#e4dccb"}
                  stroke={stroke}
                />
              ) : id === "elevator" ? (
                <>
                  {/* Shaft walls, the classic lift cross, and the doors at the front. */}
                  <rect x={-s.width / 2} y={-s.depth / 2} width={s.width} height={s.depth} fill="#e4e0d6" stroke={stroke} strokeWidth=".03" />
                  <rect x={-s.width / 2 + 0.15} y={-s.depth / 2 + 0.15} width={s.width - 0.3} height={s.depth - 0.3} fill="#f6f4ee" stroke={stroke} strokeWidth=".015" />
                  <path d={`M${-s.width / 2 + 0.15} ${-s.depth / 2 + 0.15} L${s.width / 2 - 0.15} ${s.depth / 2 - 0.15} M${s.width / 2 - 0.15} ${-s.depth / 2 + 0.15} L${-s.width / 2 + 0.15} ${s.depth / 2 - 0.15}`} stroke="#9aa09a" strokeWidth=".015" />
                  <rect x="-.5" y={s.depth / 2 - 0.16} width="1" height=".17" fill="#c8ccc8" stroke={stroke} strokeWidth=".012" />
                </>
              ) : isStair(id) ? (
                <StairSymbol
                  kind={stairKind(id)!}
                  w={s.width}
                  d={s.depth}
                  color={f.color ?? c?.color ?? "#b89c75"}
                  stroke={stroke}
                />
              ) : ["bistro", "stool", "plant", "lamp"].includes(id) ? (
                <>
                  <circle
                    r={s.width / 2}
                    fill={id === "plant" ? "#9aa886" : f.color ?? c?.color ?? "#b89c75"}
                    fillOpacity=".45"
                    stroke={stroke}
                    strokeWidth=".024"
                  />
                  {id === "plant" ? (
                    Array.from({ length: 6 }, (_, i) => (
                      <ellipse
                        key={i}
                        cx=".1"
                        cy="0"
                        rx=".15"
                        ry=".06"
                        fill={i % 2 ? "#91a17d" : "#a2b08d"}
                        transform={`rotate(${i * 60})`}
                      />
                    ))
                  ) : (
                    <circle
                      r={s.width * 0.12}
                      fill="#efe7d2"
                      stroke={stroke}
                      strokeWidth=".018"
                    />
                  )}
                </>
              ) : (
                <>
                  <rect
                    x={-s.width / 2}
                    y={-s.depth / 2}
                    width={s.width}
                    height={s.depth}
                    rx={["chair", "lounge"].includes(id) ? ".09" : ".025"}
                    fill={f.color ?? c?.color ?? "#b89c75"}
                    fillOpacity=".5"
                    stroke={stroke}
                    strokeWidth=".024"
                  />
                  {["chair", "lounge", "banquette"].includes(id) && (
                    <rect
                      x={-s.width / 2 + 0.015}
                      y={-s.depth / 2}
                      width={s.width - 0.03}
                      height={s.depth * 0.18}
                      rx=".03"
                      fill={f.color ?? c?.color ?? "#b89c75"}
                      stroke={stroke}
                      strokeWidth=".015"
                    />
                  )}
                  {["counter", "shelf", "partition"].includes(id) && (
                    <rect
                      x={-s.width / 2 + 0.04}
                      y={-s.depth / 2 + 0.04}
                      width={s.width - 0.08}
                      height={s.depth - 0.08}
                      fill="url(#counter-lines)"
                    />
                  )}
                </>
              )}
            </g>
          );
        })}
        {p.design.lights.map((l) => {
          const kind = lightKind(l),
            ring = p.selectedIds.includes(l.id) ? "#d88b50" : "#bfac75",
            face = kind === "wall" ? nearestWallFace(p.design, l) : null,
            facing = face ? (Math.atan2(face.ny, face.nx) * 180) / Math.PI : 0;
          return (
            <g
              key={l.id}
              data-entity={l.id}
              data-testid={`light-${kind}`}
              transform={`translate(${l.x} ${l.y}) rotate(${facing})`}
            >
              {kind === "wall" ? (
                <>
                  {/* Plate on the wall and a half-round shade facing the room. */}
                  <rect x="-.07" y="-.1" width=".03" height=".2" fill={ring} />
                  <path d="M-.04 -.1 A.1 .1 0 0 1 -.04 .1 Z" fill="#f5e6b9" stroke={ring} strokeWidth=".02" />
                </>
              ) : (
                <>
                  <circle r={kind === "ceiling" ? 0.16 : 0.11} fill="#f5e6b9" stroke={ring} strokeWidth=".02" />
                  {kind === "ceiling" ? (
                    <circle r=".08" fill="none" stroke="#bfac75" strokeWidth=".014" />
                  ) : (
                    <path d="M-.07-.07 .07 .07M-.07 .07 .07-.07" stroke="#bfac75" strokeWidth=".012" />
                  )}
                </>
              )}
            </g>
          );
        })}
        {(p.design.dimensions ?? []).map((m) => (
          <DimensionLine
            key={m.id}
            id={m.id}
            a={m.a}
            b={m.b}
            selected={p.selectedIds.includes(m.id)}
            size={textSize}
          />
        ))}
        {(p.design.sections ?? []).map((s) => (
          <SectionMarker
            key={s.id}
            id={s.id}
            a={s.a}
            b={s.b}
            label={s.name ?? "A"}
            selected={p.selectedIds.includes(s.id)}
            size={textSize}
            onView={() => p.onSectionPlaced?.(s.id)}
          />
        ))}
        {rooms.map((r) => {
          const { x, y } = polygonCentroid(r.points),
            n = seats.find((s) => s.id === r.id)?.seats ?? 0,
            half = n ? 1.45 : 1.18;
          return (
            <g
              key={r.id}
              data-entity={r.id}
              transform={`translate(${x} ${y - 1.35})`}
            >
              <rect
                x={-half}
                y="-.25"
                width={half * 2}
                height=".6"
                rx=".1"
                fill="#f4f3ea"
                fillOpacity=".9"
              />
              <text
                textAnchor="middle"
                fontSize=".20"
                fill="#505e48"
                fontWeight="500"
              >
                {r.name}
              </text>
              <text textAnchor="middle" y=".26" fontSize=".16" fill="#969985">
                {roomType(p.design.roomTypes?.[r.id])
                  ? `${roomType(p.design.roomTypes?.[r.id])!.label} · `
                  : ""}
                {r.area.toFixed(2)} m²
                {n > 0 && (
                  <tspan data-testid="room-seats" fill="#7d8f62" fontWeight="600">
                    {" · "}
                    {seatLabel(n)}
                  </tspan>
                )}
              </text>
            </g>
          );
        })}
        {/* Open wall ends: a floor only appears inside a closed loop, so show
            exactly where the loop is still broken. */}
        {openEnds.map((v) => (
          <circle
            key={`open-${v.id}`}
            data-testid="open-wall-end"
            cx={v.x}
            cy={v.y}
            r={view.w * 0.012}
            fill="#fff4e6"
            stroke="#e07a2f"
            strokeWidth={view.w * 0.0035}
            pointerEvents="none"
          >
            <title>Open wall end. Connect it to close the room.</title>
          </circle>
        ))}
        {p.tool === "dimension" && measure && distance(measure.a, measure.b) > 1e-6 && (
          <g pointerEvents="none" opacity=".7">
            <DimensionLine id="" a={measure.a} b={measure.b} selected={false} size={textSize} />
          </g>
        )}
        {p.tool === "section" && measure && distance(measure.a, measure.b) > 0.1 && (
          <g pointerEvents="none" opacity=".7">
            <SectionMarker id="" a={measure.a} b={measure.b}
              label={String.fromCharCode(65 + ((p.design.sections?.length ?? 0) % 26))}
              selected={false} size={textSize} />
          </g>
        )}
        {p.tool === "measure" && measure && distance(measure.a, measure.b) > 1e-6 && (() => {
          const { a, b } = measure,
            l = distance(a, b),
            nx = ((b.y - a.y) / l) * view.w * 0.008,
            ny = (-(b.x - a.x) / l) * view.w * 0.008;
          return (
            <g pointerEvents="none" data-testid="measure-line">
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#b5562f"
                strokeWidth={view.w * 0.0022}
              />
              {[a, b].map((q, i) => (
                <line
                  key={i}
                  x1={q.x - nx}
                  y1={q.y - ny}
                  x2={q.x + nx}
                  y2={q.y + ny}
                  stroke="#b5562f"
                  strokeWidth={view.w * 0.0022}
                />
              ))}
              <text
                data-testid="measure-label"
                x={(a.x + b.x) / 2 + nx * 1.6}
                y={(a.y + b.y) / 2 + ny * 1.6}
                textAnchor="middle"
                fontSize={textSize * 0.95}
                fontWeight="600"
                fill="#b5562f"
                paintOrder="stroke"
                stroke="#f8f8f2"
                strokeWidth={textSize * 0.25}
              >
                {l.toFixed(3)} m
              </text>
            </g>
          );
        })()}
        {p.tool === "calibrate" && (
          <g pointerEvents="none" className="calibration">
            {calLine && (
              <>
                <line
                  x1={calLine[0].x}
                  y1={calLine[0].y}
                  x2={calLine[1].x}
                  y2={calLine[1].y}
                  stroke="#2f7fa8"
                  strokeWidth={view.w * 0.0025}
                  strokeDasharray={`${view.w * 0.01} ${view.w * 0.006}`}
                />
                <text
                  x={(calLine[0].x + calLine[1].x) / 2}
                  y={(calLine[0].y + calLine[1].y) / 2 - view.w * 0.012}
                  textAnchor="middle"
                  fontSize={textSize * 0.9}
                  fill="#2f7fa8"
                  paintOrder="stroke"
                  stroke="#f8f8f2"
                  strokeWidth={textSize * 0.25}
                >
                  measures {distance(calLine[0], calLine[1]).toFixed(2)} m on
                  the image
                </text>
              </>
            )}
            {calPts.map((q, i) => (
              <circle
                key={i}
                cx={q.x}
                cy={q.y}
                r={view.w * 0.006}
                fill="#e8f4fa"
                stroke="#2f7fa8"
                strokeWidth={view.w * 0.002}
              />
            ))}
          </g>
        )}
        {cursor &&
          p.tool !== "select" &&
          p.tool !== "pan" &&
          p.tool !== "underlay" &&
          p.tool !== "calibrate" && (
          <g pointerEvents="none">
            {start && (
              <>
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={cursor.x}
                  y2={cursor.y}
                  stroke="#cf8351"
                  strokeWidth=".16"
                  opacity=".6"
                />
                <text
                  x={(start.x + cursor.x) / 2}
                  y={(start.y + cursor.y) / 2 - 0.3}
                  fontSize=".22"
                  fill="#b77142"
                >
                  {distance(start, cursor).toFixed(3)} m
                </text>
              </>
            )}
            <circle
              cx={cursor.x}
              cy={cursor.y}
              r=".1"
              fill="#fff4df"
              stroke="#ce8452"
              strokeWidth=".03"
            />
            <text
              x={cursor.x + 0.2}
              y={cursor.y - 0.2}
              fontSize=".16"
              fill="#b4784f"
            >
              {snapLabel}
            </text>
            {p.tool === "furniture" && (
              <rect
                x={
                  cursor.x -
                  ([...CATALOG, ...CUSTOM_CATALOG].find((c) => c.id === p.placeId)?.width || 1) / 2
                }
                y={
                  cursor.y -
                  ([...CATALOG, ...CUSTOM_CATALOG].find((c) => c.id === p.placeId)?.depth || 1) / 2
                }
                width={[...CATALOG, ...CUSTOM_CATALOG].find((c) => c.id === p.placeId)?.width || 1}
                height={[...CATALOG, ...CUSTOM_CATALOG].find((c) => c.id === p.placeId)?.depth || 1}
                fill="#cf9a61"
                opacity=".3"
              />
            )}
          </g>
        )}
        {!p.design.walls.length && (
          <text x="5" y="4" textAnchor="middle" fontSize=".28" fill="#919b86">
            Every great space starts with a line.
          </text>
        )}
      </svg>
      {p.tool === "calibrate" && calPts.length === 2 && (
        <form
          className="calibrate-form"
          onSubmit={(e) => {
            e.preventDefault();
            applyCalibration();
          }}
        >
          <label>
            <span className="calibrate-hint">
              Measures {distance(calPts[0], calPts[1]).toFixed(2)} m now.
              Type its real length:
            </span>
            <span>
              <input
                autoFocus
                type="number"
                min="0.01"
                step="any"
                aria-label="Real length in meters"
                value={calLength}
                placeholder="e.g. 8"
                onChange={(e) => setCalLength(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
              />
              m
            </span>
          </label>
          <button type="submit" disabled={!calLength.trim()}>
            Apply scale
          </button>
        </form>
      )}
      <div className="plan-north">
        <span>N</span>
        <svg viewBox="0 0 22 28">
          <path d="M11 2 18 25 11 20 4 25Z" fill="none" stroke="currentColor" />
          <path d="M11 2v18l7 5Z" fill="currentColor" />
        </svg>
      </div>
      <div className="plan-bottom">
        <span
          className="scale-line"
          style={{ width: (svg.current?.clientWidth || 400) / view.w }}
        >
          1 m
        </span>
        <div className="zoom-controls">
          <button title="Zoom out" onClick={() => zoom(1.2)}>
            <Minus size={14} />
          </button>
          <span>{Math.round((13 / view.w) * 100)}%</span>
          <button title="Zoom in" onClick={() => zoom(1 / 1.2)}>
            <Plus size={14} />
          </button>
          <button title="Fit plan (F)" onClick={fit}>
            <Focus size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
