/**
 * Staircase shapes, in an item's local plan frame: x across the item, y
 * along its depth, the bottom step at the front (+y), "up" toward -y at the
 * start. One description feeds the 3D steps, the plan symbol, the opening
 * in the floor above and walking (height at a point), so every stair type
 * behaves the same everywhere.
 *
 * Heights are fractions of the item's height (0 = floor, 1 = next floor).
 */
type P = { x: number; y: number };

export type StairKind = "straight" | "l" | "u" | "spiral";
export const STAIR_KINDS: Record<string, StairKind> = {
  stair: "straight",
  stairL: "l",
  stairU: "u",
  stairSpiral: "spiral",
};
export const isStair = (catalogId: string) => catalogId in STAIR_KINDS;
export const stairKind = (catalogId: string): StairKind | undefined =>
  STAIR_KINDS[catalogId];

export const RISERS = 17;
const POLE = 0.08; // spiral centre column radius
const SPIRAL_TURN = (330 / 180) * Math.PI; // treads; the last 30° is the landing
const U_GAP = 0.1;

/** Rectangular step (straight, L, U): drawn as a solid block up to `top`. */
export type RectStep = {
  type: "rect";
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  top: number;
  /** Edge that gets a handrail. */
  rail?: "x-" | "x+" | "y-";
};
/** Spiral tread between plan angles a0 and a1 (radians, atan2(y, x)). */
export type WedgeStep = {
  type: "wedge";
  a0: number;
  a1: number;
  top: number;
  r0: number;
  r1: number;
};
export type Step = RectStep | WedgeStep;

const lFlight = (w: number, d: number) => Math.min(1.0, w * 0.45, d * 0.45);
const uFlight = (w: number) => (w - U_GAP) / 2;
const lSplit = (w: number, d: number) => {
  const fw = lFlight(w, d),
    l1 = d - fw,
    l2 = w - fw,
    n1 = Math.max(1, Math.round(((RISERS - 1) * l1) / (l1 + l2)));
  return { fw, l1, l2, n1, n2: RISERS - 1 - n1 };
};
const uSplit = (w: number, d: number) => {
  const fw = uFlight(w),
    l = d - fw,
    n1 = Math.floor((RISERS - 1) / 2);
  return { fw, l, n1, n2: RISERS - 1 - n1 };
};
const spiral = (w: number, d: number) => ({
  r: Math.min(w, d) / 2,
  start: Math.PI / 2, // bottom tread points to the front (+y)
});

export function stairSteps(kind: StairKind, w: number, d: number): Step[] {
  const steps: Step[] = [];
  if (kind === "straight") {
    const run = d / RISERS;
    for (let i = 0; i < RISERS; i++)
      steps.push({
        type: "rect",
        x0: -w / 2,
        x1: w / 2,
        y0: d / 2 - (i + 1) * run,
        y1: d / 2 - i * run,
        top: (i + 1) / RISERS,
        rail: "x+",
      });
  } else if (kind === "l") {
    const { fw, l1, l2, n1, n2 } = lSplit(w, d);
    for (let i = 0; i < n1; i++)
      steps.push({
        type: "rect",
        x0: -w / 2,
        x1: -w / 2 + fw,
        y0: d / 2 - ((i + 1) * l1) / n1,
        y1: d / 2 - (i * l1) / n1,
        top: (i + 1) / RISERS,
        rail: "x-",
      });
    steps.push({ type: "rect", x0: -w / 2, x1: -w / 2 + fw, y0: -d / 2, y1: -d / 2 + fw, top: (n1 + 1) / RISERS, rail: "y-" });
    for (let j = 0; j < n2; j++)
      steps.push({
        type: "rect",
        x0: -w / 2 + fw + (j * l2) / n2,
        x1: -w / 2 + fw + ((j + 1) * l2) / n2,
        y0: -d / 2,
        y1: -d / 2 + fw,
        top: (n1 + 2 + j) / RISERS,
        rail: "y-",
      });
  } else if (kind === "u") {
    const { fw, l, n1, n2 } = uSplit(w, d);
    for (let i = 0; i < n1; i++)
      steps.push({
        type: "rect",
        x0: -w / 2,
        x1: -w / 2 + fw,
        y0: d / 2 - ((i + 1) * l) / n1,
        y1: d / 2 - (i * l) / n1,
        top: (i + 1) / RISERS,
        rail: "x-",
      });
    steps.push({ type: "rect", x0: -w / 2, x1: w / 2, y0: -d / 2, y1: -d / 2 + fw, top: (n1 + 1) / RISERS, rail: "y-" });
    for (let j = 0; j < n2; j++)
      steps.push({
        type: "rect",
        x0: w / 2 - fw,
        x1: w / 2,
        y0: -d / 2 + fw + (j * l) / n2,
        y1: -d / 2 + fw + ((j + 1) * l) / n2,
        top: (n1 + 2 + j) / RISERS,
        rail: "x+",
      });
  } else {
    const { r, start } = spiral(w, d),
      treads = RISERS - 1,
      da = SPIRAL_TURN / treads;
    for (let i = 0; i < treads; i++)
      steps.push({ type: "wedge", a0: start - i * da, a1: start - (i + 1) * da, top: (i + 1) / RISERS, r0: POLE, r1: r });
    steps.push({ type: "wedge", a0: start - SPIRAL_TURN, a1: start - 2 * Math.PI, top: 1, r0: POLE, r1: r });
  }
  return steps;
}

/** Height fraction at a local point on the stair, or null when off it. */
export function stairHeightAt(kind: StairKind, w: number, d: number, p: P): number | null {
  const inRect = (x0: number, x1: number, y0: number, y1: number) =>
    p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  if (kind === "straight") {
    if (!inRect(-w / 2, w / 2, -d / 2, d / 2)) return null;
    return Math.min(1, Math.max(0, (d / 2 - p.y) / d));
  }
  if (kind === "l") {
    const { fw, l1, l2, n1, n2 } = lSplit(w, d);
    if (inRect(-w / 2, -w / 2 + fw, -d / 2 + fw, d / 2))
      return Math.max(0, ((d / 2 - p.y) / l1) * (n1 / RISERS));
    if (inRect(-w / 2, -w / 2 + fw, -d / 2, -d / 2 + fw)) return (n1 + 1) / RISERS;
    if (inRect(-w / 2 + fw, w / 2, -d / 2, -d / 2 + fw))
      return Math.min(1, (n1 + 1) / RISERS + ((p.x - (-w / 2 + fw)) / l2) * (n2 / RISERS));
    return null;
  }
  if (kind === "u") {
    const { fw, l, n1, n2 } = uSplit(w, d);
    if (inRect(-w / 2, -w / 2 + fw, -d / 2 + fw, d / 2))
      return Math.max(0, ((d / 2 - p.y) / l) * (n1 / RISERS));
    if (inRect(-w / 2, w / 2, -d / 2, -d / 2 + fw)) return (n1 + 1) / RISERS;
    if (inRect(w / 2 - fw, w / 2, -d / 2 + fw, d / 2))
      return Math.min(1, (n1 + 1) / RISERS + ((p.y - (-d / 2 + fw)) / l) * (n2 / RISERS));
    return null;
  }
  const { r, start } = spiral(w, d),
    radius = Math.hypot(p.x, p.y);
  if (radius < POLE || radius > r) return null;
  const turned = (((start - Math.atan2(p.y, p.x)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return turned <= SPIRAL_TURN ? (turned / SPIRAL_TURN) * ((RISERS - 1) / RISERS) : 1;
}

/** Plan outline of the stair (also the opening it needs in the floor above). */
export function stairOutline(kind: StairKind, w: number, d: number): P[] {
  if (kind === "l") {
    const fw = lFlight(w, d);
    return [
      { x: -w / 2, y: d / 2 },
      { x: -w / 2, y: -d / 2 },
      { x: w / 2, y: -d / 2 },
      { x: w / 2, y: -d / 2 + fw },
      { x: -w / 2 + fw, y: -d / 2 + fw },
      { x: -w / 2 + fw, y: d / 2 },
    ];
  }
  if (kind === "spiral") {
    const { r } = spiral(w, d);
    return Array.from({ length: 32 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
  }
  // Straight and U: the whole footprint (a U's narrow well is opened too).
  return [
    { x: -w / 2, y: -d / 2 },
    { x: w / 2, y: -d / 2 },
    { x: w / 2, y: d / 2 },
    { x: -w / 2, y: d / 2 },
  ];
}

/** Walking line from the bottom step to the top, for the plan's UP arrow. */
export function stairPath(kind: StairKind, w: number, d: number): P[] {
  if (kind === "straight") return [{ x: 0, y: d / 2 - 0.15 }, { x: 0, y: -d / 2 + 0.12 }];
  if (kind === "l") {
    const fw = lFlight(w, d);
    return [
      { x: -w / 2 + fw / 2, y: d / 2 - 0.15 },
      { x: -w / 2 + fw / 2, y: -d / 2 + fw / 2 },
      { x: w / 2 - 0.12, y: -d / 2 + fw / 2 },
    ];
  }
  if (kind === "u") {
    const fw = uFlight(w);
    return [
      { x: -w / 2 + fw / 2, y: d / 2 - 0.15 },
      { x: -w / 2 + fw / 2, y: -d / 2 + fw / 2 },
      { x: w / 2 - fw / 2, y: -d / 2 + fw / 2 },
      { x: w / 2 - fw / 2, y: d / 2 - 0.12 },
    ];
  }
  const { r, start } = spiral(w, d),
    rr = (r + POLE) / 2;
  return Array.from({ length: 25 }, (_, i) => {
    const a = start - (i / 24) * SPIRAL_TURN;
    return { x: Math.cos(a) * rr, y: Math.sin(a) * rr };
  });
}
