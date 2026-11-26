import { distance, type Vec2 } from "./model";

/**
 * A reference image (scanned or photographed floor plan) drawn under the
 * editable plan so walls can be traced over it.
 *
 * The underlay is deliberately NOT part of the Design/Project document: it is
 * not exported, not costed, and not in undo history. It lives in its own
 * localStorage key so a large image never bloats autosave or history copies.
 */
export type Underlay = {
  src: string; // image data URL (downscaled on upload)
  width: number; // image pixels
  height: number; // image pixels
  x: number; // plan meters, top-left corner
  y: number; // plan meters, top-left corner
  scale: number; // meters per image pixel
  opacity: number; // 0.1 - 1
  visible: boolean;
  locked: boolean;
};

export const UNDERLAY_KEY = "forma-underlay";
export const UNDERLAY_MAX_PX = 2400;
/** Accepted extent of the scaled image along its longest side, in meters. */
export const UNDERLAY_MIN_M = 0.5;
export const UNDERLAY_MAX_M = 200;

export function createUnderlay(
  src: string,
  width: number,
  height: number,
  initialWidthM = 10,
): Underlay {
  if (!(width > 0 && height > 0)) throw new Error("The image has no size.");
  return {
    src,
    width,
    height,
    x: 0,
    y: 0,
    scale: initialWidthM / width,
    opacity: 0.5,
    visible: true,
    locked: false,
  };
}

/**
 * Rescale the underlay so the distance between plan points `a` and `b`
 * becomes `realLength` meters. Point `a` stays fixed in plan space, so the
 * image grows or shrinks around the first calibration click.
 */
export function calibrateUnderlay(
  u: Underlay,
  a: Vec2,
  b: Vec2,
  realLength: number,
): Underlay {
  const measured = distance(a, b);
  if (!(measured > 1e-6))
    throw new Error("Pick two different points to calibrate.");
  if (!(Number.isFinite(realLength) && realLength > 0))
    throw new Error("Enter a real length greater than 0 m.");
  const k = realLength / measured,
    scale = u.scale * k,
    longest = Math.max(u.width, u.height) * scale;
  if (longest < UNDERLAY_MIN_M || longest > UNDERLAY_MAX_M)
    throw new Error(
      `That scale makes the image ${longest.toFixed(1)} m across; keep it between ${UNDERLAY_MIN_M} and ${UNDERLAY_MAX_M} m.`,
    );
  return {
    ...u,
    scale,
    x: a.x - (a.x - u.x) * k,
    y: a.y - (a.y - u.y) * k,
  };
}

export function isUnderlay(v: unknown): v is Underlay {
  if (!v || typeof v !== "object") return false;
  const u = v as Record<string, unknown>;
  const finite = (k: string) =>
    typeof u[k] === "number" && Number.isFinite(u[k]);
  return (
    typeof u.src === "string" &&
    u.src.startsWith("data:image/") &&
    ["width", "height", "x", "y", "scale", "opacity"].every(finite) &&
    (u.width as number) > 0 &&
    (u.height as number) > 0 &&
    (u.scale as number) > 0 &&
    typeof u.visible === "boolean" &&
    typeof u.locked === "boolean"
  );
}

export function loadUnderlay(): Underlay | null {
  try {
    const raw = localStorage.getItem(UNDERLAY_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return isUnderlay(v) ? v : null;
  } catch {
    return null;
  }
}

/** Returns false when the browser refuses to store it (quota). */
export function saveUnderlay(u: Underlay | null): boolean {
  try {
    if (u) localStorage.setItem(UNDERLAY_KEY, JSON.stringify(u));
    else localStorage.removeItem(UNDERLAY_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Decode an image file and downscale it so it fits in local storage. */
export function readUnderlayFile(
  file: File,
): Promise<{ src: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file),
      img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const k = Math.min(
          1,
          UNDERLAY_MAX_PX / Math.max(img.naturalWidth, img.naturalHeight),
        ),
        width = Math.max(1, Math.round(img.naturalWidth * k)),
        height = Math.max(1, Math.round(img.naturalHeight * k)),
        canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Could not read the image."));
      ctx.fillStyle = "#ffffff"; // flatten transparency for JPEG
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve({ src: canvas.toDataURL("image/jpeg", 0.85), width, height });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file is not a readable image."));
    };
    img.src = url;
  });
}
