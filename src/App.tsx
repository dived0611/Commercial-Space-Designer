import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Armchair,
  Box,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Columns2,
  Copy,
  DoorOpen,
  Focus,
  Footprints,
  Grid2X2,
  Eye,
  EyeOff,
  FileText,
  Hand,
  ImagePlus,
  Layers,
  Lock,
  LockOpen,
  Move,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  MoveHorizontal,
  Scissors,
  Building2,
  Pencil,
  ChevronUp,
  Download,
  FlipHorizontal2,
  Ruler,
  Leaf,
  Lightbulb,
  Link2,
  Maximize2,
  Minimize2,
  MousePointer2,
  PencilRuler,
  Plus,
  Redo2,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Undo2,
  Upload,
  Waves,
  X,
} from "lucide-react";
import Plan, { ItemGlyph, type Tool } from "./Plan";
import Scene3D, { ENV_PRESETS, type Environment, type SceneAPI } from "./Scene3D";
import {
  CATALOG,
  CUSTOM_CATALOG,
  CUSTOM_MATERIALS,
  MATERIALS,
  type CustomCatalogItem,
  type CustomMaterial,
  loadCustomCatalog,
  loadCustomMaterials,
  saveCustomCatalog,
  saveCustomMaterials,
  isPerson,
  isUncosted,
} from "./catalog";
import { createExample, createStressDesign } from "./examples";
import { clientSheetHTML } from "./sheet";
import { exportDXF } from "./dxf";
import { designSeats, floorSeats } from "./seats";
import { alignable, alignItems, distributeItems } from "./align";
import { clock, SUN_MAX, SUN_MIN } from "./sun";
import { REACH, elevationSVG, wallElevation } from "./elevation";
import { buildSection, sectionSVG } from "./section";
import { LOW_WALL, WALL_VIEWS, WALL_VIEW_LABELS, isWallView, type WallView } from "./walls";
import {
  addProject,
  deleteProject,
  duplicateProject,
  openCurrent,
  readLibrary,
  readProject,
  saveProject,
  setCurrent,
  thumbKey,
  type LibraryEntry,
} from "./library";
import { ROOM_TYPES, roomType, type RoomType } from "./roomTypes";
import {
  DOOR_STYLES,
  GROUND,
  LIGHT_KINDS,
  WINDOW_STYLES,
  addLevel,
  repeatLevel,
  MAX_FLOORS,
  checked,
  clone,
  collisionWarnings,
  copyWalls,
  deleteEntities,
  designQuantities,
  doorStyle,
  opensByFraction,
  detectRooms,
  dimensionLabel,
  distance,
  duplicateEntities,
  exportCSV,
  exportProject,
  exportSVG,
  furnitureSize,
  historyCommit,
  historyRedo,
  historyUndo,
  importProject,
  levelElevation,
  levelIds,
  levelName,
  levelView,
  lightKind,
  nearestWallFace,
  roomFloorMaterial,
  storeyHeight,
  slideOpen,
  windowStyle,
  withLevel,
  uid,
  updateWallLength,
  validateProject,
  wallLength,
  wallPoints,
  type Design,
  type History,
  type LightKind,
  type Project,
} from "./model";
const LIGHT_LABELS: Record<LightKind, string> = {
  pendant: "Pendant",
  ceiling: "Ceiling light",
  wall: "Wall lamp",
};
import {
  createUnderlay,
  loadUnderlay,
  readUnderlayFile,
  saveUnderlay,
  type Underlay,
} from "./underlay";

const currency = (cents: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
const exactMoney = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );
function NumberField({
  label,
  value,
  onChange,
  unit = "m",
  min,
  step = 0.01,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  min?: number;
  step?: number;
}) {
  const [draft, setDraft] = useState(String(Number(value.toFixed(4))));
  useEffect(() => setDraft(String(Number(value.toFixed(4)))), [value]);
  return (
    <label className="number-field">
      <span>{label}</span>
      <div>
        <input
          type="number"
          aria-label={label}
          value={draft}
          min={min}
          step={step}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (
              draft.trim() &&
              Number.isFinite(Number(draft)) &&
              Number(draft) !== value
            )
              onChange(Number(draft));
            setDraft(String(Number(value.toFixed(4))));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        <small>{unit}</small>
      </div>
    </label>
  );
}
function Range({
  label,
  value,
  onChange,
  onPreview,
  min = 0,
  max = 3,
  step = 0.05,
  unit = "",
  format,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  onPreview?: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  format?: (v: number) => string;
}) {
  const val = useRef(value);
  return (
    <label className="range-field">
      <span>
        {label}
        <b>
          {format
            ? format(value)
            : unit === "%"
            ? Math.round(value * 100) + "%"
            : Number(value.toFixed(2)) + unit}
        </b>
      </span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          val.current = Number(e.target.value);
          (onPreview || onChange)(val.current);
        }}
        onPointerUp={() => onChange(val.current)}
        onKeyUp={() => onChange(val.current)}
      />
    </label>
  );
}
/** Quick colours for an object's main finish (paint, fabric, body). */
const OBJECT_COLOURS = [
  "#f2f2ee",
  "#d9cdb3",
  "#a7a08c",
  "#7c8466",
  "#4f6b7a",
  "#2f6f86",
  "#b3392f",
  "#d8a82e",
  "#8a5a3c",
  "#1f2120",
];
/** "5 min ago", "3 h ago", "2 days ago" for the project list. */
function ago(t: number) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

export default function App() {
  // The project library keeps every project on this device; open its
  // current one (migrating the old single saved project if needed).
  const [boot] = useState(() =>
    openCurrent(localStorage, () => createExample("cafe")),
  );
  const [projectId, setProjectId] = useState(boot.id),
    [libraryEntries, setLibraryEntries] = useState<LibraryEntry[]>([]);
  const [history, setHistory] = useState<History>(() => ({
      past: [],
      present: boot.project,
      future: [],
    })),
    [preview, setPreview] = useState<Design | null>(null),
    [levelId, setLevelId] = useState(GROUND),
    [lightKindToPlace, setLightKindToPlace] = useState<LightKind>("pendant");
  // `base` is the whole alternative (all floors). `design` is the floor being
  // edited, as a plain single-floor Design; `fullDesign` includes a preview.
  const project = history.present,
    base = project.designs.find((d) => d.id === project.activeDesignId)!,
    activeLevel = levelIds(base).includes(levelId) ? levelId : GROUND,
    levelIndex = levelIds(base).indexOf(activeLevel);
  // Memoized: the 3D scene rebuilds whenever these object identities change.
  const floors = useMemo(() => {
    const ids = levelIds(base);
    return {
      all: ids.map((id) => ({
        design: levelView(base, id),
        elevation: levelElevation(base, id),
        name: levelName(base, id),
      })),
      view: levelView(base, activeLevel),
      elevation: levelElevation(base, activeLevel),
      below: ids.slice(0, levelIndex).map((id) => ({
        id,
        design: levelView(base, id),
        elevation: levelElevation(base, id),
      })),
      above: ids.slice(levelIndex + 1).map((id) => ({
        id,
        design: levelView(base, id),
        elevation: levelElevation(base, id),
      })),
    };
  }, [base, activeLevel, levelIndex]);
  const design = preview || floors.view,
    fullDesign = preview ? withLevel(base, activeLevel, preview) : base,
    floorBelow = floors.below.at(-1)?.design;
  const [selected, setSelected] = useState<string[]>([]),
    [tool, setTool] = useState<Tool>("select"),
    [placeId, setPlaceId] = useState("bistro"),
    [library, setLibrary] = useState<"objects" | "finishes" | "lighting">(
      "objects",
    ),
    [category, setCategory] = useState("All"),
    [search, setSearch] = useState(""),
    [view, setView] = useState<"plan" | "split" | "3d">("split"),
    [walk, setWalk] = useState<"orbit" | "walk">("orbit"),
    // Whole-building view in 3D: floors above the edited one shown too.
    [showBuilding, setShowBuilding] = useState(false),
    // How walls show in orbit; a view preference kept in this browser.
    [wallView, setWallView] = useState<WallView>(() => {
      const v = localStorage.getItem("forma-wall-view");
      return isWallView(v) ? v : "auto";
    }),
    [presentation, setPresentation] = useState(false),
    [walkGuideVisible, setWalkGuideVisible] = useState(false),
    [isFullscreen, setIsFullscreen] = useState(false),
    [environment, setEnvironment] = useState<Environment>(
      () => (localStorage.getItem("forma-environment") as Environment) ?? "day",
    ),
    [modal, setModal] = useState<
      "projects" | "compare" | "schedule" | "help" | "elevation" | "section" | null
    >(null),
    // Wall elevation: which wall, and which side it is seen from (auto = room side).
    [elevation, setElevation] = useState<{ wallId: string; side?: 1 | -1 }>({ wallId: "" }),
    [sectionId, setSectionId] = useState(""),
    [exportMenu, setExportMenu] = useState(false),
    [fitKey, setFitKey] = useState(0),
    [notice, setNotice] = useState(""),
    [hint, setHint] = useState(() => !localStorage.getItem("forma-onboarded")),
    [mobileLibrary, setMobileLibrary] = useState(false),
    [saved, setSaved] = useState(true);
  const [customCatalog, setCustomCatalog] = useState<CustomCatalogItem[]>(
    () => {
      const items = loadCustomCatalog();
      CUSTOM_CATALOG.length = 0;
      CUSTOM_CATALOG.push(...items);
      return items;
    },
  );
  const [customMaterials, setCustomMaterials] = useState<CustomMaterial[]>(
    () => {
      const items = loadCustomMaterials();
      CUSTOM_MATERIALS.length = 0;
      CUSTOM_MATERIALS.push(...items);
      return items;
    },
  );
  const [underlay, setUnderlay] = useState<Underlay | null>(loadUnderlay),
    [underlayPanel, setUnderlayPanel] = useState(false);
  useEffect(() => {
    // Debounced: dragging the image updates state every pointer move.
    const t = setTimeout(() => {
      if (!saveUnderlay(underlay))
        notify(
          "The plan image is too large to keep after reload. It stays for this session.",
        );
    }, 400);
    return () => clearTimeout(t);
  }, [underlay]);
  const [textureUpload, setTextureUpload] = useState<{
    imageDataUrl: string;
    name: string;
    price: string;
    roughness: string;
  } | null>(null);
  const [glbUpload, setGlbUpload] = useState<{
    glbDataUrl: string;
    name: string;
    category: string;
    width: string;
    depth: string;
    height: string;
    price: string;
    color: string;
  } | null>(null);
  const scene = useRef<SceneAPI | null>(null),
    importInput = useRef<HTMLInputElement>(null),
    glbInput = useRef<HTMLInputElement>(null),
    textureInput = useRef<HTMLInputElement>(null),
    underlayInput = useRef<HTMLInputElement>(null),
    stateRef = useRef({ history, design, selected, walk, activeLevel });
  stateRef.current = { history, design, selected, walk, activeLevel };
  const findItem = (id: string) =>
    CATALOG.find((c) => c.id === id) || customCatalog.find((c) => c.id === id);
  const findMaterial = (id: string) =>
    MATERIALS.find((m) => m.id === id) || customMaterials.find((m) => m.id === id);
  const q = designQuantities(fullDesign),
    warnings = collisionWarnings(design),
    conflicts = warnings.filter((w) => w.kind !== "contact"),
    rooms = detectRooms(design);
  const selectedWall = design.walls.find((w) => w.id === selected[0]),
    selectedFurniture = design.furniture.find((f) => f.id === selected[0]),
    selectedOpening = design.openings.find((o) => o.id === selected[0]),
    selectedLight = design.lights.find((l) => l.id === selected[0]),
    selectedDimension = design.dimensions?.find((m) => m.id === selected[0]),
    selectedSection = design.sections?.find((s) => s.id === selected[0]),
    selectedRoom = rooms.find((r) => r.id === selected[0]),
    selectedWalls = design.walls.filter((w) => selected.includes(w.id));
  function notify(s: string) {
    setNotice(s);
  }
  function commitProject(p: Project) {
    try {
      validateProject(p);
      setHistory((h) => historyCommit(h, p));
      setPreview(null);
    } catch (e) {
      notify((e as Error).message);
    }
  }
  function change(d: Design, commit = true) {
    try {
      checked(d);
      if (commit) {
        const p = clone(stateRef.current.history.present),
          i = p.designs.findIndex((x) => x.id === d.id);
        // Write the edited floor back into its alternative.
        p.designs[i] = withLevel(p.designs[i], stateRef.current.activeLevel, d);
        commitProject(p);
      } else setPreview(d);
    } catch (e) {
      notify((e as Error).message);
    }
  }
  function switchLevel(id: string) {
    setLevelId(id);
    setSelected([]);
    setPreview(null);
  }
  function updateBase(fn: (d: Design) => Design) {
    const p = clone(stateRef.current.history.present),
      i = p.designs.findIndex((d) => d.id === p.activeDesignId);
    try {
      p.designs[i] = fn(p.designs[i]);
      commitProject(p);
      return p.designs[i];
    } catch (e) {
      notify((e as Error).message);
      return null;
    }
  }
  function addFloor() {
    const d = updateBase((d) => addLevel(d));
    if (!d) return;
    const id = d.levels!.at(-1)!.id;
    switchLevel(id);
    setTool("wall");
    if (view === "3d") setView("split");
    notify(
      `${levelName(d, id)} added. The floor below is shown faded: drag walls over it, or copy its walls.`,
    );
  }
  /** Stack copies of the edited floor above it (a tower's typical floor). */
  function repeatFloor() {
    const name = levelName(base, activeLevel),
      room = MAX_FLOORS - levelIds(base).length;
    if (room < 1) return notify(`Limit: ${MAX_FLOORS} floors.`);
    const answer = prompt(`How many copies of ${name} should go on top of it? (1-${room})`, String(Math.min(10, room)));
    if (answer === null) return;
    const n = Math.floor(Number(answer));
    if (!(n >= 1 && n <= room)) return notify(`Enter a number from 1 to ${room}.`);
    const d = updateBase((d) => repeatLevel(d, activeLevel, n));
    if (d) notify(`${name} repeated ${n} time${n === 1 ? "" : "s"}: ${levelIds(d).length} floors. Undo removes them.`);
  }
  function removeFloor() {
    if (activeLevel === GROUND) return;
    const name = levelName(base, activeLevel),
      below = levelIds(base)[levelIndex - 1];
    if (
      (design.walls.length || design.furniture.length) &&
      !confirm(`Delete ${name} and everything on it? You can undo this.`)
    )
      return;
    if (
      updateBase((d) => {
        const levels = d.levels!.filter((l) => l.id !== activeLevel);
        if (levels.length) return { ...d, levels };
        const { levels: _gone, ...rest } = d;
        return rest;
      })
    )
      switchLevel(below);
  }
  function renameFloor(id: string) {
    const name = prompt("Floor name", levelName(base, id))?.trim();
    if (!name) return;
    updateBase((d) => ({
      ...d,
      levels: d.levels!.map((l) => (l.id === id ? { ...l, name } : l)),
    }));
  }
  function edit(fn: (d: Design) => void, commit = true) {
    const d = clone(stateRef.current.design);
    fn(d);
    change(d, commit);
  }
  function select(id: string, add = false) {
    setSelected((s) =>
      id
        ? add
          ? s.includes(id)
            ? s.filter((x) => x !== id)
            : [...s, id]
          : [id]
        : [],
    );
  }
  function undo() {
    setPreview(null);
    setHistory(historyUndo);
    setSelected([]);
  }
  function redo() {
    setPreview(null);
    setHistory(historyRedo);
    setSelected([]);
  }
  function remove() {
    const { design, selected } = stateRef.current;
    const attached = design.openings.filter((o) =>
      design.walls.some((w) => selected.includes(w.id) && w.id === o.wallId),
    );
    if (
      attached.length &&
      !window.confirm(
        `Delete ${selected.length} selected object(s) and ${attached.length} attached door/window(s)? Undo restores every relationship.`,
      )
    )
      return;
    change(deleteEntities(design, selected));
    setSelected([]);
  }
  function duplicate() {
    try {
      const { design, selected } = stateRef.current;
      const next = duplicateEntities(design, selected),
        old = new Set(
          [
            ...design.furniture,
            ...design.walls,
            ...design.lights,
            ...design.openings,
          ].map((f) => f.id),
        );
      change(next);
      setSelected(
        [
          ...next.furniture,
          ...next.walls,
          ...next.lights,
          ...next.openings.filter((o) =>
            design.walls.some((w) => w.id === o.wallId),
          ),
        ]
          .filter((f) => !old.has(f.id))
          .map((f) => f.id),
      );
    } catch (e) {
      notify((e as Error).message);
    }
  }
  function alternative() {
    if (project.designs.length >= 12) {
      notify("Maximum 12 alternatives per project.");
      return;
    }
    const p = clone(project),
      d = clone(fullDesign); // every floor, not only the one on screen
    d.id = uid("design");
    d.name = `${design.name} / ${project.designs.length + 1}`;
    p.designs.push(d);
    p.activeDesignId = d.id;
    commitProject(p);
    setSelected([]);
    notify("Independent alternative created. Your original is unchanged.");
  }
  function switchDesign(id: string) {
    setPreview(null);
    setSelected([]);
    setHistory((h) => ({
      ...h,
      present: { ...h.present, activeDesignId: id },
    }));
    setWalk("orbit");
  }
  function download(name: string, body: string, type: string) {
    const url = URL.createObjectURL(new Blob([body], { type })),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportMenu(false);
    notify(`${name} exported`);
  }
  /** Print a one-page client sheet; the print dialog offers "Save as PDF". */
  function printClientSheet() {
    setExportMenu(false);
    // Browsers that never fire "afterprint" would otherwise leave frames.
    document
      .querySelectorAll("iframe[data-testid=client-sheet]")
      .forEach((f) => f.remove());
    const html = clientSheetHTML({
        projectName: project.name,
        design: fullDesign,
        render: scene.current?.capture(),
        date: new Date().toLocaleDateString("en-GB", {
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
      }),
      frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.dataset.testid = "client-sheet";
    Object.assign(frame.style, {
      position: "fixed",
      right: "0",
      bottom: "0",
      width: "0",
      height: "0",
      border: "0",
    });
    frame.onload = () => {
      const w = frame.contentWindow!;
      w.addEventListener("afterprint", () => frame.remove());
      w.focus();
      w.print();
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
    notify('Client sheet ready. Choose "Save as PDF" in the print dialog.');
  }
  async function exportGLB() {
    setExportMenu(false);
    if (!scene.current) {
      notify("Open the 3D view to export the 3D model.");
      return;
    }
    try {
      const data = await scene.current.exportGLB(),
        url = URL.createObjectURL(new Blob([data], { type: "model/gltf-binary" })),
        a = document.createElement("a");
      a.href = url;
      a.download = `${project.name}.glb`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(`${project.name}.glb exported: every floor, ready for Blender.`);
    } catch (e) {
      notify(`3D export failed: ${(e as Error).message}`);
    }
  }
  function capture() {
    if (!scene.current) {
      notify("Open the 3D view to capture your space.");
      return;
    }
    const a = document.createElement("a");
    a.download = `${project.name}-view.png`;
    a.href = scene.current.capture();
    a.click();
    setExportMenu(false);
    notify("Current 3D scene captured as PNG.");
  }
  /** Save a small picture of the current 3D view for the project list. */
  async function saveThumb(id: string) {
    const url = scene.current?.capture();
    if (!url) return;
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement("canvas"),
        k = 320 / img.width;
      c.width = 320;
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      localStorage.setItem(thumbKey(id), c.toDataURL("image/jpeg", 0.72));
    } catch {
      /* a missing thumbnail only shows a placeholder */
    }
  }
  /** Switch the studio to another project (fresh undo history). */
  function showProject(id: string, p: Project) {
    setPreview(null);
    setSelected([]);
    setLevelId(GROUND);
    setHistory({ past: [], present: p, future: [] });
    setProjectId(id);
    setWalk("orbit");
    setFitKey((k) => k + 1);
  }
  async function openFromLibrary(id: string) {
    if (id === projectId) return setModal(null);
    await saveThumb(projectId);
    const p = readProject(localStorage, id);
    if (!p) return notify("That project could not be read.");
    setCurrent(localStorage, id);
    showProject(id, p);
    setModal(null);
    notify(`Opened ${p.name}.`);
  }
  function removeFromLibrary(id: string) {
    const entry = libraryEntries.find((e) => e.id === id);
    if (!entry || !confirm(`Delete the project "${entry.name}"? This cannot be undone.`)) return;
    deleteProject(localStorage, id);
    if (id === projectId) {
      // Open the next project, or start a fresh one when none is left.
      const next = readLibrary(localStorage).entries[0],
        p = next && readProject(localStorage, next.id);
      if (next && p) showProject(next.id, p);
      else {
        const fresh = createExample("blank");
        showProject(addProject(localStorage, fresh), fresh);
      }
    }
    setLibraryEntries(readLibrary(localStorage).entries);
  }
  function duplicateInLibrary(id: string) {
    if (duplicateProject(localStorage, id)) setLibraryEntries(readLibrary(localStorage).entries);
  }
  function deleteAlternative() {
    if (project.designs.length < 2) return;
    if (!confirm(`Delete the concept "${base.name}"? You can undo this.`)) return;
    const p = clone(project),
      i = p.designs.findIndex((d) => d.id === base.id);
    p.designs.splice(i, 1);
    p.activeDesignId = p.designs[Math.max(0, i - 1)].id;
    commitProject(p);
    setSelected([]);
    setLevelId(GROUND);
    notify("Concept deleted. Undo brings it back.");
  }
  async function newProject(kind: "cafe" | "boutique" | "exhibition" | "blank") {
    await saveThumb(projectId);
    const p = createExample(kind);
    showProject(addProject(localStorage, p), p);
    setModal(null);
    setWalk("orbit");
    setView("split");
    setTool(kind === "blank" ? "wall" : "select");
    setFitKey((k) => k + 1);
  }
  function finish(which: "floor" | "wall", id: string) {
    const m = findMaterial(id)!;
    edit((d) => {
      if (which === "floor" && selectedRoom) {
        // A selected room gets its own floor; the project default is kept.
        d.roomFloors = { ...d.roomFloors, [selectedRoom.id]: id };
      } else if (which === "floor") {
        d.floorMaterial = id;
        d.rates.floor = m.price;
      } else if (selectedWalls.length) {
        // Only the selected walls change; the default stays as it is.
        for (const w of d.walls)
          if (selected.includes(w.id)) w.material = id;
      }
    });
  }
  /** New default wall finish: walls still on the old default follow it (on
   * every floor); walls with their own finish keep it. */
  function defaultWallFinish(id: string) {
    const m = findMaterial(id)!;
    updateBase((d) => {
      const old = d.wallMaterial,
        follow = (walls: Design["walls"]) =>
          walls.map((w) => (w.material === old ? { ...w, material: id } : w));
      return {
        ...d,
        wallMaterial: id,
        rates: { ...d.rates, wall: m.price },
        walls: follow(d.walls),
        ...(d.levels
          ? { levels: d.levels.map((l) => ({ ...l, walls: follow(l.walls) })) }
          : {}),
      };
    });
  }
  useEffect(() => {
    CUSTOM_CATALOG.length = 0;
    CUSTOM_CATALOG.push(...customCatalog);
  }, [customCatalog]);
  useEffect(() => {
    CUSTOM_MATERIALS.length = 0;
    CUSTOM_MATERIALS.push(...customMaterials);
  }, [customMaterials]);
  useEffect(() => {
    setSaved(false);
    const t = setTimeout(() => {
      try {
        saveProject(localStorage, projectId, project);
        setSaved(true);
      } catch {
        notify(
          "Local storage is full. Export your project JSON to keep a copy.",
        );
      }
    }, 350);
    return () => clearTimeout(t);
  }, [project, projectId]);
  useEffect(() => {
    if (modal !== "projects") return;
    setLibraryEntries(readLibrary(localStorage).entries);
    saveThumb(projectId).then(() => setLibraryEntries(readLibrary(localStorage).entries));
  }, [modal]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      const cmd = e.ctrlKey || e.metaKey;
      if (cmd && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
        return;
      }
      if (cmd && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (cmd && e.key.toLowerCase() === "s") {
        e.preventDefault();
        const p = stateRef.current.history.present;
        download(`${p.name}.forma.json`, exportProject(p), "application/json");
        return;
      }
      if (cmd && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicate();
        return;
      }
      if (e.key === "Escape") {
        setTool("select");
        setSelected([]);
        setPresentation(false);
        setExportMenu(false);
        setModal(null);
        return;
      }
      if (stateRef.current.walk === "walk") return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove();
      }
      if (e.key.toLowerCase() === "v") setTool("select");
      if (e.key.toLowerCase() === "w") setTool("wall");
      if (e.key.toLowerCase() === "h") setTool("pan");
      if (e.key.toLowerCase() === "m" && !cmd) setTool("measure");
      if (e.key.toLowerCase() === "d" && !cmd) setTool("dimension");
      if (e.key.toLowerCase() === "x" && !cmd) setTool("section");
      if (e.key.toLowerCase() === "f") {
        setFitKey((k) => k + 1);
        scene.current?.reset();
      }
      if (e.key.toLowerCase() === "r")
        edit((d) =>
          d.furniture
            .filter((f) => stateRef.current.selected.includes(f.id))
            .forEach((f) => (f.rotation = (f.rotation + 15) % 360)),
        );
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  // Auto-dismiss the walkthrough guide banner after 3 s.
  useEffect(() => {
    if (walk !== "walk") { setWalkGuideVisible(false); return; }
    setWalkGuideVisible(true);
    const t = setTimeout(() => setWalkGuideVisible(false), 3000);
    return () => clearTimeout(t);
  }, [walk]);
  // Track fullscreen state.
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);
  // Read-only diagnostics plus fixture loading allow reproducible local browser checks.
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__forma = {
      project: () => clone(stateRef.current.history.present),
      scene: () => scene.current,
      load: (p: unknown) => commitProject(validateProject(p)),
      stress: () => {
        const d = createStressDesign();
        commitProject({
          version: 1,
          name: "Performance study",
          activeDesignId: d.id,
          designs: [d],
        });
        setView("3d");
        setTimeout(() => scene.current?.reset(), 100);
      },
    };
  }, []);
  const tools: { id: Tool; icon: ReactNode; label: string; key?: string }[] = [
    {
      id: "select",
      icon: <MousePointer2 size={18} />,
      label: "Select",
      key: "V",
    },
    {
      id: "wall",
      icon: <PencilRuler size={18} />,
      label: "Draw wall",
      key: "W",
    },
    { id: "door", icon: <DoorOpen size={18} />, label: "Door" },
    { id: "window", icon: <Columns2 size={18} />, label: "Window" },
    { id: "light", icon: <Lightbulb size={18} />, label: "Light" },
    { id: "measure", icon: <Ruler size={18} />, label: "Measure", key: "M" },
    {
      id: "dimension",
      icon: <MoveHorizontal size={18} />,
      label: "Dimension line",
      key: "D",
    },
    {
      id: "section",
      icon: <Scissors size={18} />,
      label: "Section cut",
      key: "X",
    },
    { id: "pan", icon: <Hand size={18} />, label: "Pan", key: "H" },
  ];
  const sceneSettings = (
    <>
      <div className="section-label">
        ATMOSPHERE <Sun size={14} />
      </div>
      <div className="door-styles sun-modes" role="group" aria-label="Sunlight">
        <button
          className={design.lighting.sunHour === undefined ? "active" : ""}
          onClick={() => edit((d) => delete d.lighting.sunHour)}
        >
          Studio light
        </button>
        <button
          className={design.lighting.sunHour !== undefined ? "active" : ""}
          onClick={() =>
            design.lighting.sunHour === undefined &&
            edit((d) => (d.lighting.sunHour = 10))
          }
        >
          Time of day
        </button>
      </div>
      {design.lighting.sunHour !== undefined && (
        <Range
          label="Time of day"
          min={SUN_MIN}
          max={SUN_MAX}
          step={0.25}
          value={design.lighting.sunHour}
          format={clock}
          onPreview={(v) => edit((d) => (d.lighting.sunHour = v), false)}
          onChange={(v) => edit((d) => (d.lighting.sunHour = v))}
        />
      )}
      <Range
        label="Daylight"
        value={design.lighting.daylight}
        unit="%"
        onPreview={(v) => edit((d) => (d.lighting.daylight = v), false)}
        onChange={(v) => edit((d) => (d.lighting.daylight = v))}
      />
      <Range
        label="Interior lights"
        value={design.lighting.interior}
        unit="%"
        onPreview={(v) => edit((d) => (d.lighting.interior = v), false)}
        onChange={(v) => edit((d) => (d.lighting.interior = v))}
      />
      <Range
        label="Exposure"
        min={0.1}
        value={design.lighting.exposure}
        onPreview={(v) => edit((d) => (d.lighting.exposure = v), false)}
        onChange={(v) => edit((d) => (d.lighting.exposure = v))}
      />
      <p className="microcopy">
        Warm, physically based materials. ACES tone mapping and real-time
        shadows.
      </p>
    </>
  );
  const finishPicker = (which: "floor" | "wall", compact = false) => {
    const roomFloor = which === "floor" && selectedRoom,
      ownFloor = roomFloor && design.roomFloors?.[selectedRoom.id],
      wallPick = which === "wall" && selectedWalls.length > 0,
      ownWall =
        wallPick && selectedWalls.some((w) => w.material !== design.wallMaterial),
      activeMat =
        which === "wall"
          ? wallPick
            ? selectedWalls[0].material
            : design.wallMaterial
          : roomFloor
            ? roomFloorMaterial(design, selectedRoom.id)
            : design.floorMaterial;
    const allMats = [...MATERIALS, ...customMaterials];
    return (
      <div className={`finish-picker ${compact ? "compact" : ""}`}>
        <div className="field-heading">
          <span>
            {roomFloor
              ? `Floor of ${selectedRoom.name}`
              : wallPick
                ? selectedWalls.length === 1
                  ? "Finish of this wall"
                  : `Finish of ${selectedWalls.length} walls`
                : which === "floor"
                  ? "Floor finish"
                  : "Wall finish"}
          </span>
          <small>
            {wallPick &&
            new Set(selectedWalls.map((w) => w.material)).size > 1
              ? "Mixed"
              : findMaterial(activeMat)?.name}
            {((roomFloor && !ownFloor) || (wallPick && !ownWall)) &&
              " (default)"}
          </small>
        </div>
        {wallPick && ownWall && (
          <button
            className="text-link room-floor-reset"
            onClick={() =>
              edit((d) => {
                for (const w of d.walls)
                  if (selected.includes(w.id)) w.material = d.wallMaterial;
              })
            }
          >
            Use the default wall finish
          </button>
        )}
        {roomFloor && ownFloor && (
          <button
            className="text-link room-floor-reset"
            onClick={() =>
              edit((d) => {
                const rest = { ...d.roomFloors };
                delete rest[selectedRoom.id];
                d.roomFloors = rest;
              })
            }
          >
            Use the default floor
          </button>
        )}
        <div className="swatches">
          {allMats.slice(0, compact ? 8 : allMats.length).map((m) => {
            const isCustom = "imageDataUrl" in m;
            return (
              <button
                key={m.id}
                aria-label={`${which}: ${m.name}`}
                title={`${m.name} / ${exactMoney(m.price)} per m²`}
                className={`swatch ${isCustom ? "custom-texture" : m.pattern} ${activeMat === m.id ? "chosen" : ""}`}
                style={
                  isCustom
                    ? {
                        backgroundImage: `url(${(m as CustomMaterial).imageDataUrl})`,
                        backgroundSize: "cover",
                      }
                    : { backgroundColor: m.color }
                }
                onClick={() =>
                  which === "wall" && !wallPick
                    ? defaultWallFinish(m.id)
                    : finish(which, m.id)
                }
              >
                {activeMat === m.id && <Check size={13} />}
              </button>
            );
          })}
        </div>
      </div>
    );
  };
  return (
    <div
      className={`app ${presentation ? "is-presenting" : ""} ${mobileLibrary ? "library-open" : ""} ${selected.length ? "has-selection" : ""}`}
    >
      <input
        ref={textureInput}
        type="file"
        accept=".png,.jpg,.jpeg,.webp"
        hidden
        aria-label="Upload texture image"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () =>
            setTextureUpload({
              imageDataUrl: reader.result as string,
              name: f.name.replace(/\.(png|jpg|jpeg|webp)$/i, ""),
              price: "65",
              roughness: "0.85",
            });
          reader.readAsDataURL(f);
          e.target.value = "";
        }}
      />
      <input
        ref={underlayInput}
        type="file"
        accept=".png,.jpg,.jpeg,.webp"
        hidden
        aria-label="Upload plan image"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const img = await readUnderlayFile(f);
            setUnderlay(createUnderlay(img.src, img.width, img.height));
            setUnderlayPanel(true);
            setTool("calibrate");
            notify(
              "Plan image added. Click two points of a known length to set its scale.",
            );
          } catch (err) {
            notify((err as Error).message);
          }
        }}
      />
      <input
        ref={glbInput}
        type="file"
        accept=".glb"
        hidden
        aria-label="Upload GLB object"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const buffer = await f.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          let binary = "";
          for (let i = 0; i < bytes.length; i += 8192)
            binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
          const dataUrl = `data:model/gltf-binary;base64,${btoa(binary)}`;
          setGlbUpload({
            glbDataUrl: dataUrl,
            name: f.name.replace(/\.glb$/i, ""),
            category: "Custom",
            width: "1",
            depth: "1",
            height: "1",
            price: "0",
            color: "#b89c75",
          });
          e.target.value = "";
        }}
      />
      <input
        ref={importInput}
        type="file"
        accept=".json"
        hidden
        aria-label="Import project JSON"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            try {
              const p = importProject(await f.text());
              await saveThumb(projectId);
              showProject(addProject(localStorage, p), p);
              setModal(null);
              notify("Project validated and added to Your projects.");
            } catch (err) {
              notify(`Import rejected: ${(err as Error).message}`);
            }
            e.target.value = "";
          }
        }}
      />
      <header className="topbar">
        <a
          className="brand"
          href="#"
          onClick={(e) => e.preventDefault()}
          aria-label="Forma home"
        >
          <span className="brand-symbol">
            <i />
            <i />
            <i />
          </span>
          forma<span className="brand-dot">.</span>
        </a>
        <div className="project-breadcrumb">
          <button onClick={() => setModal("projects")}>Workspace</button>
          <ChevronRight size={13} />
          <button className="project-name" onClick={() => setModal("projects")}>
            {project.name}
            <ChevronDown size={13} />
          </button>
          <span className="saved-state">
            <span />
            {saved ? "Saved locally" : "Saving"}
          </span>
        </div>
        <div className="top-actions">
          <button
            className="icon-button help-top"
            title="Guide & shortcuts"
            onClick={() => setModal("help")}
          >
            <CircleHelp size={18} />
          </button>
          <button
            className="export-button"
            onClick={() => setExportMenu(!exportMenu)}
          >
            <ArrowDownToLine size={15} />
            <span>Export</span>
            <ChevronDown size={13} />
          </button>
          <button
            className="primary present-button"
            onClick={() => {
              setPresentation(true);
              setView("3d");
              setWalk("orbit");
            }}
          >
            <Maximize2 size={15} />
            <span>Present</span>
          </button>
          <div className="avatar">JD</div>
        </div>
        {exportMenu && (
          <div className="export-menu">
            <span className="section-label">TAKE YOUR DESIGN WITH YOU</span>
            <button onClick={exportGLB}>
              <Box size={16} />
              <span>
                3D model
                <small>GLB / every floor, for Blender and 3D viewers</small>
              </span>
            </button>
            <button onClick={printClientSheet}>
              <FileText size={16} />
              <span>
                Client sheet
                <small>PDF / plans, 3D view, rooms and budget on one page</small>
              </span>
            </button>
            <button
              onClick={() =>
                download(
                  `${project.name}.svg`,
                  exportSVG(design),
                  "image/svg+xml",
                )
              }
            >
              <PencilRuler size={16} />
              <span>
                Measured floor plan
                <small>SVG / full-precision dimensions</small>
              </span>
            </button>
            <button
              onClick={() =>
                download(
                  `${project.name}.dxf`,
                  exportDXF(fullDesign),
                  "application/dxf",
                )
              }
            >
              <Ruler size={16} />
              <span>
                AutoCAD drawing
                <small>DXF / walls, openings, furniture, rooms, dimensions</small>
              </span>
            </button>
            <button
              onClick={() =>
                download(
                  `${project.name}-schedule.csv`,
                  exportCSV(fullDesign),
                  "text/csv",
                )
              }
            >
              <Grid2X2 size={16} />
              <span>
                Schedule & budget<small>CSV / quantities and USD costs</small>
              </span>
            </button>
            <button onClick={capture}>
              <Camera size={16} />
              <span>
                Current-scene image<small>PNG / actual 3D viewport</small>
              </span>
            </button>
            <button
              onClick={() =>
                download(
                  `${project.name}.forma.json`,
                  exportProject(project),
                  "application/json",
                )
              }
            >
              <Layers size={16} />
              <span>
                Editable project<small>JSON / all alternatives and views</small>
              </span>
            </button>
            <button
              onClick={() => {
                importInput.current?.click();
                setExportMenu(false);
              }}
            >
              <Upload size={16} />
              <span>Import project</span>
            </button>
          </div>
        )}
      </header>
      <div className="projectbar">
        <div className="project-context">
          <span className="project-type">
            <Leaf size={14} /> COMMERCIAL SPACES
          </span>
          <button
            title="Open examples or create blank project"
            onClick={() => setModal("projects")}
          >
            <Plus size={15} />
          </button>
        </div>
        <div className="alternatives">
          <Layers size={15} />
          {project.designs.map((d, i) => (
            <button
              key={d.id}
              className={d.id === design.id ? "active" : ""}
              onClick={() => switchDesign(d.id)}
            >
              <span className="alt-number">
                {String(i + 1).padStart(2, "0")}
              </span>
              {d.name}
            </button>
          ))}
          <button
            className="add-alt"
            title="Duplicate into independent alternative"
            onClick={alternative}
          >
            <Plus size={15} />
          </button>
          {project.designs.length > 1 && (
            <button
              className="add-alt"
              title={`Delete concept "${base.name}"`}
              aria-label="Delete concept"
              onClick={deleteAlternative}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
        <button className="compare-button" onClick={() => setModal("compare")}>
          <Columns2 size={15} /> Compare
        </button>
      </div>
      <main className="studio">
        <aside className="library">
          <div className="library-tabs">
            <button
              className={library === "objects" ? "active" : ""}
              onClick={() => setLibrary("objects")}
              title="Furniture catalog"
            >
              <Armchair size={19} />
              <span>Objects</span>
            </button>
            <button
              className={library === "finishes" ? "active" : ""}
              onClick={() => setLibrary("finishes")}
            >
              <Layers size={18} />
              <span>Finishes</span>
            </button>
            <button
              className={library === "lighting" ? "active" : ""}
              onClick={() => setLibrary("lighting")}
            >
              <Sun size={18} />
              <span>Lighting</span>
            </button>
          </div>
          <div className="library-content">
            {library === "objects" ? (
              <>
                <div className="library-title">
                  <div>
                    <span className="eyebrow">THE CONSIDERED COLLECTION</span>
                    <h2>Make it your space.</h2>
                  </div>
                  <span className="count-badge">
                    {CATALOG.length + customCatalog.length}
                  </span>
                </div>
                <label className="search">
                  <Search size={15} />
                  <input
                    aria-label="Search furniture"
                    placeholder="Find something beautiful..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <span>/</span>
                </label>
                <div className="categories">
                  {[
                    "All",
                    "Seating",
                    "Tables",
                    "Counters",
                    "Displays",
                    "Partitions",
                    "Decor",
                    "Wall decor",
                    "Living",
                    "Dining",
                    "Kitchen",
                    "Office",
                    "Garden",
                    "Bedroom",
                    "Bathroom",
                    "Stairs",
                    "Garage",
                    "Laundry",
                    "Balcony",
                    "People",
                    ...(customCatalog.some((c) => c.category === "Custom")
                      ? ["Custom"]
                      : []),
                  ].map((c) => (
                    <button
                      className={category === c ? "active" : ""}
                      key={c}
                      onClick={() => setCategory(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <div className="catalog-grid">
                  {[...CATALOG, ...customCatalog]
                    .filter(
                      (c) =>
                        (category === "All" || category === c.category) &&
                        c.name.toLowerCase().includes(search.toLowerCase()),
                    )
                    .map((c) => {
                      const isCustom = "glbDataUrl" in c;
                      return (
                        <button
                          className={`catalog-card ${tool === "furniture" && placeId === c.id ? "placing" : ""}`}
                          key={c.id}
                          title={`${c.description ?? "Custom object"}. ${c.width} × ${c.depth} × ${c.height} m. Click then place in plan.`}
                          onClick={() => {
                            setPlaceId(c.id);
                            setTool("furniture");
                            if (view === "3d") setView("split");
                            setMobileLibrary(false);
                          }}
                        >
                          <div className="catalog-image">
                            <ItemGlyph id={c.id} color={c.color} />
                            <span className="add-object">
                              <Plus size={13} />
                            </span>
                            {isCustom && (
                              <button
                                className="catalog-delete-btn"
                                title="Remove custom object"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const next = customCatalog.filter(
                                    (x) => x.id !== c.id,
                                  );
                                  setCustomCatalog(next);
                                  try {
                                    saveCustomCatalog(next);
                                  } catch { /* ignore */ }
                                  if (placeId === c.id) setPlaceId("bistro");
                                }}
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                          <span className="catalog-name">{c.name}</span>
                          <span className="catalog-meta">
                            {c.category}
                            <b>{c.category === "People" ? "Scale figure" : c.uncosted ? "Not costed" : currency(c.price)}</b>
                          </span>
                        </button>
                      );
                    })}
                  <button
                    className="catalog-card catalog-upload-card"
                    title="Upload a GLB object from Blender"
                    onClick={() => glbInput.current?.click()}
                  >
                    <div className="catalog-image catalog-upload-image">
                      <Upload size={22} />
                      <span>Upload .glb</span>
                    </div>
                    <span className="catalog-name">Add custom object</span>
                    <span className="catalog-meta">Your Blender model</span>
                  </button>
                </div>
                <p className="catalog-note">
                  <MousePointer2 size={12} /> Pick an object, then click in your
                  plan.
                </p>
              </>
            ) : library === "finishes" ? (
              <>
                <span className="eyebrow">A MATERIAL POINT OF VIEW</span>
                <h2>Set the feeling.</h2>
                <p className="muted">
                  Thoughtful surfaces, from the ground up.
                </p>
                {finishPicker("floor")}
                {finishPicker("wall")}
                <div className="material-tiles">
                  {[...MATERIALS, ...customMaterials].map((m) => {
                    const isCustom = "imageDataUrl" in m;
                    return (
                      <button key={m.id} onClick={() => finish("floor", m.id)}>
                        <span
                          className={`material-preview ${isCustom ? "" : (m as (typeof MATERIALS)[0]).pattern}`}
                          style={
                            isCustom
                              ? {
                                  backgroundImage: `url(${(m as CustomMaterial).imageDataUrl})`,
                                  backgroundSize: "cover",
                                }
                              : { backgroundColor: m.color }
                          }
                        />
                        <b>{m.name}</b>
                        <small>{currency(m.price)} / m²</small>
                      </button>
                    );
                  })}
                  <button
                    className="material-upload-tile"
                    onClick={() => textureInput.current?.click()}
                  >
                    <span className="material-preview material-upload-preview">
                      <Upload size={15} />
                    </span>
                    <b>Upload texture</b>
                    <small>PNG · JPG · WEBP</small>
                  </button>
                </div>
                <p className="microcopy">
                  Choosing a finish also applies its sample unit rate. Customize
                  rates in the budget.
                </p>
              </>
            ) : (
              <>
                <span className="eyebrow">LIGHT SHAPES EVERYTHING</span>
                <h2>Find your atmosphere.</h2>
                {sceneSettings}
                <div className="door-styles light-kinds" role="group" aria-label="Lamp type">
                  {LIGHT_KINDS.map((k) => (
                    <button
                      key={k}
                      data-testid={`place-${k}`}
                      className={tool === "light" && lightKindToPlace === k ? "active" : ""}
                      onClick={() => {
                        setLightKindToPlace(k);
                        setTool("light");
                        if (view === "3d") setView("split");
                      }}
                    >
                      <Plus size={12} /> {LIGHT_LABELS[k]}
                    </button>
                  ))}
                </div>
                <div className="lighting-note">
                  <Sun size={38} strokeWidth={1} />
                  <h3>Good light. Great spaces.</h3>
                  <p>
                    Balance natural daylight with a warm interior glow. Select a
                    pendant to set its height, color, and output.
                  </p>
                </div>
              </>
            )}
          </div>
          <div className="library-footer">
            <span className="local-dot" />
            <span>Curated essentials. Endless possibilities.</span>
            <ArrowUpRight size={13} />
          </div>
        </aside>
        <section className="workarea">
          <div className="workspace-toolbar">
            <div className="tools">
              <button
                className="mobile-library-button"
                onClick={() => setMobileLibrary(!mobileLibrary)}
                title="Object library"
              >
                <Armchair size={18} />
              </button>
              {tools.map((t) => (
                <button
                  key={t.id}
                  title={`${t.label}${t.key ? ` (${t.key})` : ""}`}
                  aria-label={t.label}
                  className={tool === t.id ? "active" : ""}
                  onClick={() => {
                    setTool(t.id);
                    if (view === "3d" && t.id !== "select") setView("split");
                  }}
                >
                  {t.icon}
                  {t.id === "wall" && <span>Draw wall</span>}
                </button>
              ))}
              <button
                title="Plan image underlay (trace a scanned plan)"
                aria-label="Plan image underlay"
                className={underlayPanel ? "active" : ""}
                onClick={() => {
                  if (!underlay) underlayInput.current?.click();
                  else setUnderlayPanel(!underlayPanel);
                  if (view === "3d") setView("split");
                }}
              >
                <ImagePlus size={18} />
              </button>
              <span className="toolbar-divider" />
              <div className="level-bar" role="group" aria-label="Floors">
                {levelIds(base).length > 6 ? (
                  // Towers: one compact picker instead of a button per floor.
                  <>
                    <button
                      title="Floor below"
                      aria-label="Floor below"
                      disabled={levelIndex === 0}
                      onClick={() => switchLevel(levelIds(base)[levelIndex - 1])}
                    >
                      <ChevronDown size={13} />
                    </button>
                    <select
                      className="level-select"
                      aria-label="Floor"
                      data-testid="level-select"
                      value={activeLevel}
                      onChange={(e) => switchLevel(e.target.value)}
                    >
                      {[...levelIds(base)].reverse().map((id) => (
                        <option key={id} value={id}>
                          {id === GROUND ? "Ground" : levelName(base, id)}
                        </option>
                      ))}
                    </select>
                    <button
                      title="Floor above"
                      aria-label="Floor above"
                      disabled={levelIndex === levelIds(base).length - 1}
                      onClick={() => switchLevel(levelIds(base)[levelIndex + 1])}
                    >
                      <ChevronUp size={13} />
                    </button>
                    {activeLevel !== GROUND && (
                      <button title={`Rename ${levelName(base, activeLevel)}`} aria-label="Rename floor" onClick={() => renameFloor(activeLevel)}>
                        <Pencil size={12} />
                      </button>
                    )}
                  </>
                ) : levelIds(base).map((id) => (
                  <button
                    key={id}
                    data-testid={`level-${id}`}
                    className={id === activeLevel ? "active" : ""}
                    title={
                      id === GROUND
                        ? "Ground floor"
                        : `${levelName(base, id)} (double-click to rename)`
                    }
                    onClick={() => switchLevel(id)}
                    onDoubleClick={() => id !== GROUND && renameFloor(id)}
                  >
                    {id === GROUND ? "Ground" : levelName(base, id)}
                  </button>
                ))}
                <button
                  title={`Repeat ${levelName(base, activeLevel)} on top of itself (tower floors)`}
                  aria-label="Repeat floor"
                  data-testid="repeat-floor"
                  onClick={repeatFloor}
                >
                  <Layers size={13} />
                </button>
                <button
                  title="Add a floor on top"
                  aria-label="Add floor"
                  onClick={addFloor}
                >
                  <Plus size={13} />
                </button>
                {activeLevel !== GROUND && (
                  <button
                    title={`Delete ${levelName(base, activeLevel)}`}
                    aria-label="Delete floor"
                    onClick={removeFloor}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
              <span className="toolbar-divider" />
              <button
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                disabled={!history.past.length}
                onClick={undo}
              >
                <Undo2 size={17} />
              </button>
              <button
                title="Redo (Ctrl+Shift+Z)"
                aria-label="Redo"
                disabled={!history.future.length}
                onClick={redo}
              >
                <Redo2 size={17} />
              </button>
            </div>
            <div className="view-toggle">
              {[
                { id: "plan", icon: <Square size={14} />, label: "2D" },
                { id: "split", icon: <Columns2 size={14} />, label: "Split" },
                { id: "3d", icon: <Box size={14} />, label: "3D" },
              ].map((v) => (
                <button
                  key={v.id}
                  className={view === v.id ? "active" : ""}
                  onClick={() => setView(v.id as typeof view)}
                >
                  {v.icon}
                  <span>{v.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className={`viewports view-${view}`}>
            {view !== "3d" && (
              <div className="plan-panel">
                <div className="viewport-label">
                  <span>
                    <i>01</i> Floor plan
                  </span>
                  <span className="viewport-detail">
                    METERS <ChevronDown size={10} />
                  </span>
                </div>
                {floorBelow &&
                  floorBelow.walls.length > 0 &&
                  design.walls.length === 0 && (
                    <button
                      className="copy-walls"
                      data-testid="copy-walls"
                      onClick={() => {
                        try {
                          change(copyWalls(floorBelow, design));
                          setTool("select");
                        } catch (e) {
                          notify((e as Error).message);
                        }
                      }}
                    >
                      <Copy size={13} /> Copy walls from{" "}
                      {levelName(base, levelIds(base)[levelIndex - 1])}
                    </button>
                  )}
                <Plan
                  lightKind={lightKindToPlace}
                  ghost={floorBelow}
                  underlay={underlay}
                  onUnderlayChange={setUnderlay}
                  design={design}
                  selectedIds={selected}
                  onSelect={select}
                  onChange={change}
                  onError={notify}
                  tool={tool}
                  setTool={setTool}
                  placeId={placeId}
                  warnings={warnings}
                  fitKey={fitKey}
                  onSectionPlaced={(id) => { setSectionId(id); setModal("section"); }}
                />
                {tool !== "select" && tool !== "pan" && (
                  <div className="tool-instruction">
                    {tool === "wall"
                      ? "Press, drag, and release to draw a wall. Hold Ctrl (or Shift) to keep it straight: horizontal or vertical. Start the next one on an end to connect. Escape to finish."
                      : tool === "furniture"
                        ? `Click to place ${CATALOG.find((c) => c.id === placeId)?.name}`
                        : tool === "light"
                          ? lightKindToPlace === "wall"
                            ? "Click near a wall to hang a wall lamp."
                            : `Click to place a ${LIGHT_LABELS[lightKindToPlace].toLowerCase()}.`
                          : tool === "measure"
                            ? "Press and drag to measure. Snaps to corners, the 100 mm grid and 45° angles."
                          : tool === "dimension"
                            ? "Press and drag to add a dimension line. It stays on the plan, prints and exports. Draw several; Escape to finish."
                          : tool === "section"
                            ? "Press and drag to draw a section-cut line. Click it to open the section view. Draw several; Escape to finish."
                          : tool === "calibrate"
                            ? "Click both ends of a dimension you know on the image, then enter its real length."
                            : tool === "underlay"
                              ? "Drag to line the plan image up with your walls."
                              : `Click a wall to add a ${tool}.`}
                    <button onClick={() => setTool("select")}>
                      <X size={12} />
                    </button>
                  </div>
                )}
                {underlayPanel && underlay && (
                  <div className="underlay-panel" aria-label="Plan image">
                    <div className="underlay-panel-head">
                      <span>Plan image</span>
                      <button
                        title="Close"
                        aria-label="Close plan image panel"
                        onClick={() => setUnderlayPanel(false)}
                      >
                        <X size={12} />
                      </button>
                    </div>
                    <Range
                      label="Opacity"
                      value={underlay.opacity}
                      min={0.1}
                      max={1}
                      step={0.05}
                      unit="%"
                      onChange={(v) => setUnderlay({ ...underlay, opacity: v })}
                    />
                    <small className="underlay-scale">
                      {(underlay.width * underlay.scale).toFixed(2)} ×{" "}
                      {(underlay.height * underlay.scale).toFixed(2)} m
                    </small>
                    <div className="underlay-actions">
                      <button
                        className={tool === "calibrate" ? "active" : ""}
                        onClick={() =>
                          setTool(tool === "calibrate" ? "select" : "calibrate")
                        }
                      >
                        <Ruler size={13} /> Set scale
                      </button>
                      <button
                        className={tool === "underlay" ? "active" : ""}
                        disabled={underlay.locked}
                        onClick={() =>
                          setTool(tool === "underlay" ? "select" : "underlay")
                        }
                      >
                        <Move size={13} /> Move
                      </button>
                      <button
                        title={underlay.visible ? "Hide image" : "Show image"}
                        aria-label={
                          underlay.visible ? "Hide plan image" : "Show plan image"
                        }
                        onClick={() =>
                          setUnderlay({ ...underlay, visible: !underlay.visible })
                        }
                      >
                        {underlay.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                      </button>
                      <button
                        title={underlay.locked ? "Unlock image" : "Lock image"}
                        aria-label={
                          underlay.locked ? "Unlock plan image" : "Lock plan image"
                        }
                        onClick={() => {
                          setUnderlay({ ...underlay, locked: !underlay.locked });
                          if (tool === "underlay") setTool("select");
                        }}
                      >
                        {underlay.locked ? <Lock size={13} /> : <LockOpen size={13} />}
                      </button>
                    </div>
                    <div className="underlay-actions">
                      <button onClick={() => underlayInput.current?.click()}>
                        <Upload size={13} /> Replace
                      </button>
                      <button
                        onClick={() => {
                          if (!confirm("Remove the plan image?")) return;
                          setUnderlay(null);
                          setUnderlayPanel(false);
                          if (tool === "calibrate" || tool === "underlay")
                            setTool("select");
                        }}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {view === "split" && (
              <div
                className="link-indicator"
                title="One document. Both views update together."
              >
                <Link2 size={13} />
              </div>
            )}
            {view !== "plan" && (
              <div className="scene-panel">
                <div className="viewport-label">
                  <span>
                    <i>02</i>{" "}
                    {walk === "walk" ? "Human perspective" : "Spatial view"}
                  </span>
                  <span className="live-tag">
                    <span /> LIVE
                  </span>
                </div>
                <Scene3D
                  wallView={wallView}
                  design={design}
                  elevation={floors.elevation}
                  below={floors.below}
                  above={showBuilding ? floors.above : walk === "walk" ? floors.above.slice(0, 1) : undefined}
                  onPickLevel={
                    showBuilding
                      ? (id) => {
                          switchLevel(id);
                          notify(`Editing ${levelName(base, id)}.`);
                        }
                      : undefined
                  }
                  floors={floors.all}
                  onLevelChange={(dir) => {
                    const ids = levelIds(base),
                      next = ids[ids.indexOf(activeLevel) + dir];
                    if (!next) return false;
                    switchLevel(next);
                    return true;
                  }}
                  selectedIds={selected}
                  onSelect={select}
                  mode={walk}
                  onModeChange={setWalk}
                  apiRef={scene}
                  presentation={presentation}
                  customItems={customCatalog}
                  customMaterials={customMaterials}
                  environment={environment}
                />
                <div className="scene-top-actions">
                  <button
                    title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                    onClick={() =>
                      isFullscreen
                        ? document.exitFullscreen()
                        : document.documentElement.requestFullscreen()
                    }
                  >
                    {isFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                  </button>
                  <button
                    title="Reset camera (F)"
                    onClick={() => scene.current?.reset()}
                  >
                    <Focus size={17} />
                  </button>
                  <button
                    title="Save current camera view"
                    onClick={() => {
                      const v = scene.current?.getView();
                      if (v)
                        edit((d) =>
                          d.savedViews.push({
                            ...v,
                            id: uid("view"),
                            name: `View ${d.savedViews.length + 1}`,
                          }),
                        );
                      notify("Camera view saved to this alternative.");
                    }}
                  >
                    <Camera size={17} />
                  </button>
                </div>
                <div className="scene-bottom">
                  <div className="scene-mode">
                    <button
                      className={walk === "orbit" ? "active" : ""}
                      onClick={() => setWalk("orbit")}
                    >
                      <Box size={14} /> Orbit
                    </button>
                    <button
                      className={walk === "walk" ? "active" : ""}
                      onClick={() => {
                        setWalk("walk");
                        setHint(false);
                      }}
                    >
                      <Footprints size={14} /> Walkthrough
                    </button>
                  </div>
                  {walk === "orbit" && levelIds(base).length > 1 && (
                    <div className="scene-mode" role="group" aria-label="Building">
                      <button
                        data-testid="show-building"
                        className={showBuilding ? "active" : ""}
                        title="Show every floor (click a floor in 3D to edit it)"
                        onClick={() => setShowBuilding((v) => !v)}
                      >
                        <Building2 size={14} /> Building
                      </button>
                    </div>
                  )}
                  {walk === "orbit" && (
                    <div className="scene-mode wall-views" role="group" aria-label="Walls">
                      <span className="wall-views-label">Walls</span>
                      {WALL_VIEWS.map((v) => (
                        <button
                          key={v}
                          data-testid={`wall-view-${v}`}
                          className={wallView === v ? "active" : ""}
                          title={
                            {
                              auto: "Walls between you and the room turn see-through as you orbit",
                              inner: "Inside walls see-through, outside walls solid",
                              ghost: "Every wall see-through",
                              low: `Every wall cut to ${LOW_WALL} m`,
                              full: "Every wall solid",
                            }[v]
                          }
                          onClick={() => {
                            setWallView(v);
                            localStorage.setItem("forma-wall-view", v);
                          }}
                        >
                          {WALL_VIEW_LABELS[v]}
                        </button>
                      ))}
                    </div>
                  )}
                  {walk === "orbit" && (
                    <div className="scene-mode env-presets" role="group" aria-label="Environment">
                      {(["day", "coastal", "urban"] as Environment[]).map((e) => (
                        <button
                          key={e}
                          className={environment === e ? "active" : ""}
                          title={ENV_PRESETS[e].label}
                          onClick={() => {
                            setEnvironment(e);
                            localStorage.setItem("forma-environment", e);
                          }}
                        >
                          {e === "day" ? <Sun size={12} /> : e === "coastal" ? <Waves size={12} /> : <Building2 size={12} />}
                          {ENV_PRESETS[e].label}
                        </button>
                      ))}
                    </div>
                  )}
                  <span className="scene-caption">
                    {walk === "orbit"
                      ? "Drag to orbit · Scroll to explore"
                      : "1.65 m eye height"}
                  </span>
                </div>
                {walkGuideVisible && (
                  <div className="walk-guide">
                    <Footprints size={16} />
                    <span>
                      <b>Step inside.</b> Click view for mouse look. WASD to
                      move. Esc releases mouse.
                    </span>
                    <button
                      onClick={() => scene.current?.recover()}
                      title="Recover to safe position"
                    >
                      <Focus size={15} />
                    </button>
                    <button
                      onClick={() => setWalk("orbit")}
                      title="Leave walkthrough"
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}
                {presentation && (
                  <div className="presentation-title">
                    <span>FORMA / SPACES WITH INTENTION</span>
                    <h1>{project.name}</h1>
                    <p>
                      {design.name} · {q.floorArea.toFixed(2)} m²
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
          {hint && tool === "select" && !presentation && (
            <div className="onboarding">
              <div className="onboard-icon">
                <Sparkles size={21} />
              </div>
              <div>
                <b>A little imagination. A space of your own.</b>
                <p>
                  Start with this café, or bring a new idea to life. Every view
                  stays in sync.
                </p>
              </div>
              <button className="onboard-link" onClick={() => setModal("help")}>
                Take a look <ArrowRight size={14} />
              </button>
              <button
                className="dismiss"
                title="Dismiss welcome"
                onClick={() => {
                  setHint(false);
                  localStorage.setItem("forma-onboarded", "1");
                }}
              >
                <X size={14} />
              </button>
            </div>
          )}
          <div className="budget-bar">
            <button
              className="budget-summary"
              onClick={() => setModal("schedule")}
            >
              <span className="budget-icon">
                <Grid2X2 size={18} />
              </span>
              <span>
                <small>ESTIMATED PROJECT BUDGET</small>
                <b data-testid="budget-total">
                  {exactMoney(q.total)}
                  <em>USD</em>
                </b>
              </span>
            </button>
            <div className="budget-category">
              <span>Furniture</span>
              <b>{currency(q.furniture)}</b>
              <i style={{ background: "#7c8b6b" }} />
            </div>
            <div className="budget-category">
              <span>Finishes</span>
              <b>{currency(q.floor + q.wall)}</b>
              <i style={{ background: "#bea98b" }} />
            </div>
            <div className="budget-category">
              <span>Openings</span>
              <b>{currency(q.openings)}</b>
              <i style={{ background: "#c9cdc0" }} />
            </div>
            <button
              className="schedule-link"
              onClick={() => setModal("schedule")}
            >
              View schedule <ArrowUpRight size={15} />
            </button>
          </div>
        </section>
        <aside className="inspector">
          <div className="inspector-header">
            <span>{selected.length ? "Selection" : "Space settings"}</span>
            <button
              title="Close inspector selection"
              onClick={() => setSelected([])}
            >
              {selected.length ? (
                <X size={16} />
              ) : (
                <SlidersHorizontal size={16} />
              )}
            </button>
          </div>
          <div className="inspector-content">
            {selected.length > 1 ? (
              <>
                <span className="eyebrow">LINKED SELECTION</span>
                <h2>{selected.length} objects selected</h2>
                <p className="muted">
                  Drag in the plan to move together. Shift-click to add or
                  remove an object.
                </p>
                {alignable(design, selected) >= 2 && (
                  <>
                    <div className="section-label">ALIGN</div>
                    <div className="align-tools" role="group" aria-label="Align">
                      {(
                        [
                          ["left", "Align left edges", <AlignStartVertical size={15} />],
                          ["centerX", "Align centres (vertical line)", <AlignCenterVertical size={15} />],
                          ["right", "Align right edges", <AlignEndVertical size={15} />],
                          ["top", "Align top edges", <AlignStartHorizontal size={15} />],
                          ["centerY", "Align centres (horizontal line)", <AlignCenterHorizontal size={15} />],
                          ["bottom", "Align bottom edges", <AlignEndHorizontal size={15} />],
                        ] as const
                      ).map(([mode, label, icon]) => (
                        <button
                          key={mode}
                          title={label}
                          aria-label={label}
                          onClick={() => change(alignItems(design, selected, mode))}
                        >
                          {icon}
                        </button>
                      ))}
                    </div>
                    <div className="section-label">SPACE EVENLY</div>
                    <div className="align-tools wide" role="group" aria-label="Space evenly">
                      <button
                        disabled={alignable(design, selected) < 3}
                        title="Equal gaps left to right (3 or more objects)"
                        onClick={() => change(distributeItems(design, selected, "x"))}
                      >
                        <AlignHorizontalDistributeCenter size={15} /> Across
                      </button>
                      <button
                        disabled={alignable(design, selected) < 3}
                        title="Equal gaps top to bottom (3 or more objects)"
                        onClick={() => change(distributeItems(design, selected, "y"))}
                      >
                        <AlignVerticalDistributeCenter size={15} /> Down
                      </button>
                    </div>
                    <p className="microcopy">
                      Furniture and lamps only. Edges use each object's turned
                      footprint; the outermost objects stay where they are.
                    </p>
                  </>
                )}
              </>
            ) : selectedWall ? (
              <>
                <span className="eyebrow">STRUCTURE / WALL</span>
                <h2>Shape the space.</h2>
                <p className="object-id">{selectedWall.id}</p>
                <button
                  className="outline-button elevation-button"
                  data-testid="open-elevation"
                  onClick={() => {
                    setElevation({ wallId: selectedWall.id });
                    setModal("elevation");
                  }}
                >
                  <Eye size={15} /> Elevation (view the wall face on)
                </button>
                <NumberField
                  label="Wall length"
                  value={wallLength(design, selectedWall)}
                  onChange={(v) => {
                    try {
                      change(updateWallLength(design, selectedWall.id, v));
                    } catch (e) {
                      notify((e as Error).message);
                    }
                  }}
                />
                <NumberField
                  label="Curve (0 = straight)"
                  value={selectedWall.bulge ?? 0}
                  step={0.05}
                  onChange={(v) =>
                    edit((d) => {
                      const w = d.walls.find((w) => w.id === selectedWall.id)!;
                      if (Math.abs(v) < 0.005) delete w.bulge;
                      else w.bulge = v;
                    })
                  }
                />
                <p className="microcopy">
                  Or drag the diamond handle in the plan. Positive and negative
                  values bend to opposite sides; the most is half the straight
                  length (a half circle).
                </p>
                <div className="field-pair">
                  <NumberField
                    label="Thickness"
                    value={selectedWall.thickness}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.walls.find(
                            (w) => w.id === selectedWall.id,
                          )!.thickness = v),
                      )
                    }
                  />
                  <NumberField
                    label="Wall height"
                    value={selectedWall.height}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.walls.find(
                            (w) => w.id === selectedWall.id,
                          )!.height = v),
                      )
                    }
                  />
                </div>
                {wallPoints(design, selectedWall).map((v, i) => (
                  <div className="field-pair" key={v.id}>
                    <NumberField
                      label={`${i ? "End" : "Start"} X`}
                      value={v.x}
                      onChange={(n) =>
                        edit(
                          (d) => (d.vertices.find((p) => p.id === v.id)!.x = n),
                        )
                      }
                    />
                    <NumberField
                      label={`${i ? "End" : "Start"} Y`}
                      value={v.y}
                      onChange={(n) =>
                        edit(
                          (d) => (d.vertices.find((p) => p.id === v.id)!.y = n),
                        )
                      }
                    />
                  </div>
                ))}
                {finishPicker("wall")}
                <p className="microcopy">
                  Only the selected wall changes. Shift-click more walls to
                  colour them together.
                </p>
                <div className="info-box">
                  <Link2 size={15} />
                  <span>
                    Shared endpoints move connected walls. Hosted openings keep
                    their offset. Invalid edits are rejected.
                  </span>
                </div>
                <div className="opening-buttons">
                  <button onClick={() => setTool("door")}>
                    <DoorOpen size={15} /> Add door
                  </button>
                  <button onClick={() => setTool("window")}>
                    <Columns2 size={15} /> Add window
                  </button>
                </div>
              </>
            ) : selectedFurniture ? (
              <>
                <span className="eyebrow">
                  {(findItem(selectedFurniture.catalogId)?.category ?? "Custom").toUpperCase()}{" "}
                  / OBJECT
                </span>
                <div className="inspector-object-preview">
                  <ItemGlyph
                    id={selectedFurniture.catalogId}
                    color={findItem(selectedFurniture.catalogId)?.color ?? "#b89c75"}
                  />
                </div>
                <h2>
                  {findItem(selectedFurniture.catalogId)?.name ?? selectedFurniture.catalogId}
                </h2>
                <p className="muted">
                  {findItem(selectedFurniture.catalogId)?.description ?? "Custom Blender object"}
                </p>
                <div className="section-label">POSITION & DIMENSIONS</div>
                <div className="field-pair">
                  <NumberField
                    label="Position X"
                    value={selectedFurniture.x}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.furniture.find(
                            (f) => f.id === selectedFurniture.id,
                          )!.x = v),
                      )
                    }
                  />
                  <NumberField
                    label="Position Y"
                    value={selectedFurniture.y}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.furniture.find(
                            (f) => f.id === selectedFurniture.id,
                          )!.y = v),
                      )
                    }
                  />
                </div>
                <NumberField
                  label="Rotation"
                  unit="°"
                  value={selectedFurniture.rotation}
                  step={15}
                  onChange={(v) =>
                    edit(
                      (d) =>
                        (d.furniture.find(
                          (f) => f.id === selectedFurniture.id,
                        )!.rotation = v),
                    )
                  }
                />
                <div className="field-pair">
                  <NumberField
                    label="Width"
                    value={furnitureSize(selectedFurniture).width}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.furniture.find(
                            (f) => f.id === selectedFurniture.id,
                          )!.width = v),
                      )
                    }
                  />
                  <NumberField
                    label="Depth"
                    value={furnitureSize(selectedFurniture).depth}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.furniture.find(
                            (f) => f.id === selectedFurniture.id,
                          )!.depth = v),
                      )
                    }
                  />
                </div>
                <NumberField
                  label="Object height"
                  value={furnitureSize(selectedFurniture).height}
                  onChange={(v) =>
                    edit(
                      (d) =>
                        (d.furniture.find(
                          (f) => f.id === selectedFurniture.id,
                        )!.height = v),
                    )
                  }
                />
                {CATALOG.some((c) => c.id === selectedFurniture.catalogId) && (
                  <div className="colour-field">
                    <span>Colour</span>
                    <div className="colour-swatches" role="group" aria-label="Colour">
                      {OBJECT_COLOURS.map((hex) => (
                        <button
                          key={hex}
                          title={hex}
                          aria-label={`Colour ${hex}`}
                          className={selectedFurniture.color?.toLowerCase() === hex ? "active" : ""}
                          style={{ background: hex }}
                          onClick={() =>
                            edit((d) => (d.furniture.find((f) => f.id === selectedFurniture.id)!.color = hex))
                          }
                        />
                      ))}
                      <label className="colour-custom" title="Any colour">
                        <input
                          type="color"
                          aria-label="Custom colour"
                          value={selectedFurniture.color ?? findItem(selectedFurniture.catalogId)?.color ?? "#a7a08c"}
                          onChange={(e) => {
                            const v = e.target.value;
                            edit((d) => (d.furniture.find((f) => f.id === selectedFurniture.id)!.color = v), false);
                          }}
                          // The native "change" fires once when the picker closes: commit then.
                          ref={(el) => {
                            if (el)
                              el.onchange = () =>
                                edit((d) => (d.furniture.find((f) => f.id === selectedFurniture.id)!.color = el.value));
                          }}
                        />
                      </label>
                      {selectedFurniture.color && (
                        <button
                          className="colour-reset"
                          title="Back to the catalog colour"
                          onClick={() => edit((d) => delete d.furniture.find((f) => f.id === selectedFurniture.id)!.color)}
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {isPerson(selectedFurniture.catalogId) ? (
                  <p className="microcopy">
                    Scale figure: never priced, counted or checked for clashes.
                  </p>
                ) : isUncosted(selectedFurniture.catalogId) ? (
                  <p className="microcopy">
                    Shown for scale and checked for clashes, but never priced
                    or listed in the schedule.
                  </p>
                ) : (
                <NumberField
                  label="Unit price"
                  unit="USD"
                  value={
                    (selectedFurniture.unitPrice ??
                      findItem(selectedFurniture.catalogId)?.price ?? 0) / 100
                  }
                  onChange={(v) =>
                    edit(
                      (d) =>
                        (d.furniture.find(
                          (f) => f.id === selectedFurniture.id,
                        )!.unitPrice = Math.round(v * 100)),
                    )
                  }
                />
                )}
              </>
            ) : selectedOpening ? (
              <>
                <span className="eyebrow">
                  HOSTED / {selectedOpening.type.toUpperCase()}
                </span>
                <h2>
                  {selectedOpening.type === "door"
                    ? "An open invitation."
                    : "Let the outside in."}
                </h2>
                <p className="object-id">Host: {selectedOpening.wallId}</p>
                <NumberField
                  label="Offset from wall start"
                  value={selectedOpening.offset}
                  onChange={(v) =>
                    edit(
                      (d) =>
                        (d.openings.find(
                          (o) => o.id === selectedOpening.id,
                        )!.offset = v),
                    )
                  }
                />
                <div className="field-pair">
                  <NumberField
                    label="Opening width"
                    value={selectedOpening.width}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.openings.find(
                            (o) => o.id === selectedOpening.id,
                          )!.width = v),
                      )
                    }
                  />
                  <NumberField
                    label="Opening height"
                    value={selectedOpening.height}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.openings.find(
                            (o) => o.id === selectedOpening.id,
                          )!.height = v),
                      )
                    }
                  />
                </div>
                {selectedOpening.type === "window" ? (
                  <>
                  <div className="door-styles five" role="group" aria-label="Window style">
                    {WINDOW_STYLES.map((s) => (
                      <button
                        key={s}
                        data-testid={`window-style-${s}`}
                        className={windowStyle(selectedOpening) === s ? "active" : ""}
                        onClick={() =>
                          edit((d) => {
                            const o = d.openings.find((o) => o.id === selectedOpening.id)!;
                            if (s === "standard") delete o.style;
                            else o.style = s;
                            if (s === "curtain") {
                              // A glass facade: floor to ceiling, and the whole
                              // wall when nothing else is on it.
                              const host = d.walls.find((w) => w.id === o.wallId)!;
                              o.sill = 0;
                              o.height = Math.max(0.3, Math.round((host.height - 0.2) * 100) / 100);
                              if (!d.openings.some((x) => x.wallId === o.wallId && x.id !== o.id)) {
                                o.offset = 0.05;
                                o.width = Math.floor((wallLength(d, host) - 0.1) * 100) / 100;
                              }
                            }
                          })
                        }
                      >
                        {{ standard: "Standard", picture: "Picture", grid: "Grid", round: "Round", curtain: "Curtain" }[s]}
                      </button>
                    ))}
                  </div>
                  <button
                    className="outline-button full"
                    data-testid="floor-to-ceiling"
                    onClick={() =>
                      edit((d) => {
                        const o = d.openings.find((o) => o.id === selectedOpening.id)!,
                          host = d.walls.find((w) => w.id === o.wallId)!;
                        o.sill = 0;
                        o.height = Math.max(0.3, Math.round((host.height - 0.2) * 100) / 100);
                      })
                    }
                  >
                    Floor-to-ceiling
                  </button>
                  <NumberField
                    label="Sill elevation"
                    value={selectedOpening.sill}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.openings.find(
                            (o) => o.id === selectedOpening.id,
                          )!.sill = v),
                      )
                    }
                  />
                  </>
                ) : (
                  <>
                    <div className="door-styles five" role="group" aria-label="Door style">
                      {DOOR_STYLES.map((s) => (
                        <button
                          key={s}
                          data-testid={`door-style-${s}`}
                          className={doorStyle(selectedOpening) === s ? "active" : ""}
                          onClick={() =>
                            edit((d) => {
                              const o = d.openings.find((o) => o.id === selectedOpening.id)!;
                              if (s === "single") delete o.style;
                              else o.style = s;
                              if (s === "garage") {
                                // Wide, and shut to start with (angle = open fraction).
                                const host = d.walls.find((w) => w.id === o.wallId)!,
                                  room = wallLength(d, host) - 0.05 - o.offset;
                                o.width = Math.max(o.width, Math.min(2.5, Math.floor(room * 100) / 100));
                                o.height = Math.min(Math.max(o.height, 2.1), host.height);
                                o.angle = 0;
                              }
                            })
                          }
                        >
                          {{ single: "Single", double: "Double", glass: "Glass", sliding: "Sliding", garage: "Garage" }[s]}
                        </button>
                      ))}
                    </div>
                    {opensByFraction(selectedOpening) ? (
                      <Range
                        label="Open"
                        value={slideOpen(selectedOpening)}
                        min={0}
                        max={1}
                        step={0.05}
                        unit="%"
                        onPreview={(v) =>
                          edit(
                            (d) =>
                              (d.openings.find((o) => o.id === selectedOpening.id)!.angle =
                                Math.round(v * 90)),
                            false,
                          )
                        }
                        onChange={(v) =>
                          edit(
                            (d) =>
                              (d.openings.find((o) => o.id === selectedOpening.id)!.angle =
                                Math.round(v * 90)),
                          )
                        }
                      />
                    ) : (
                    <>
                    <NumberField
                      label="Door angle"
                      unit="°"
                      step={5}
                      value={selectedOpening.angle}
                      onChange={(v) =>
                        edit(
                          (d) =>
                            (d.openings.find(
                              (o) => o.id === selectedOpening.id,
                            )!.angle = v),
                        )
                      }
                    />
                    <Range
                      label="Open door"
                      value={selectedOpening.angle}
                      min={0}
                      max={110}
                      step={1}
                      unit="°"
                      onPreview={(v) =>
                        edit(
                          (d) =>
                            (d.openings.find(
                              (o) => o.id === selectedOpening.id,
                            )!.angle = v),
                          false,
                        )
                      }
                      onChange={(v) =>
                        edit(
                          (d) =>
                            (d.openings.find(
                              (o) => o.id === selectedOpening.id,
                            )!.angle = v),
                        )
                      }
                    />
                    </>
                    )}
                    <button
                      className="outline-button full"
                      onClick={() =>
                        edit(
                          (d) =>
                            (d.openings.find(
                              (o) => o.id === selectedOpening.id,
                            )!.angle = selectedOpening.angle ? 0 : 90),
                        )
                      }
                    >
                      <DoorOpen size={15} />
                      {selectedOpening.angle ? "Close door" : "Open door"}
                    </button>
                  </>
                )}
                <div className="info-box">
                  <Link2 size={15} />
                  <span>
                    Actual opening through the wall, with full reveals.{" "}
                    {selectedOpening.type === "window"
                      ? "Windows never become walkable portals."
                      : "Walkthrough respects the leaf position and your 0.36 m body width."}
                  </span>
                </div>
              </>
            ) : selectedDimension ? (
              <>
                <span className="eyebrow">ANNOTATION / DIMENSION</span>
                <h2>{dimensionLabel(distance(selectedDimension.a, selectedDimension.b))}</h2>
                <NumberField
                  label="Length"
                  value={distance(selectedDimension.a, selectedDimension.b)}
                  min={0.05}
                  onChange={(v) =>
                    edit((d) => {
                      // Keep the start point; move the end along the line.
                      const m = d.dimensions!.find((m) => m.id === selectedDimension.id)!,
                        l = distance(m.a, m.b);
                      m.b = {
                        x: m.a.x + ((m.b.x - m.a.x) / l) * v,
                        y: m.a.y + ((m.b.y - m.a.y) / l) * v,
                      };
                    })
                  }
                />
                <p className="microcopy">
                  Drag the line in the plan to move it. Dimension lines are notes:
                  they do not follow walls you move later.
                </p>
              </>
            ) : selectedSection ? (
              <>
                <span className="eyebrow">SECTION CUT</span>
                <h2>Section {selectedSection.name ?? selectedSection.id}</h2>
                <p className="microcopy">
                  {distance(selectedSection.a, selectedSection.b).toFixed(2)} m cut line.
                  Open the section view to see the vertical slice through the building.
                </p>
                <button
                  className="outline-button"
                  onClick={() => { setSectionId(selectedSection.id); setModal("section"); }}
                >
                  <Scissors size={15} /> View section
                </button>
              </>
            ) : selectedLight ? (
              <>
                <span className="eyebrow">LIGHT / {LIGHT_LABELS[lightKind(selectedLight)].toUpperCase()}</span>
                <h2>A warmer welcome.</h2>
                <div className="door-styles light-kinds" role="group" aria-label="Lamp type">
                  {LIGHT_KINDS.map((k) => (
                    <button
                      key={k}
                      className={lightKind(selectedLight) === k ? "active" : ""}
                      onClick={() => {
                        const face = k === "wall" ? nearestWallFace(design, selectedLight, 1.5) : null;
                        if (k === "wall" && !face) {
                          notify("Move the lamp near a wall to make it a wall lamp.");
                          return;
                        }
                        edit((d) => {
                          const l = d.lights.find((l) => l.id === selectedLight.id)!;
                          if (k === "pendant") delete l.kind;
                          else l.kind = k;
                          if (face) {
                            l.x = face.x + face.nx * 0.07;
                            l.y = face.y + face.ny * 0.07;
                            l.height = 1.8;
                          } else if (k === "ceiling")
                            l.height = Math.round((storeyHeight(d) - 0.05) * 100) / 100;
                          else if (k === "pendant") l.height = 2.6;
                        });
                      }}
                    >
                      {LIGHT_LABELS[k]}
                    </button>
                  ))}
                </div>
                <div className="field-pair">
                  <NumberField
                    label="Light X"
                    value={selectedLight.x}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.lights.find((l) => l.id === selectedLight.id)!.x =
                            v),
                      )
                    }
                  />
                  <NumberField
                    label="Light Y"
                    value={selectedLight.y}
                    onChange={(v) =>
                      edit(
                        (d) =>
                          (d.lights.find((l) => l.id === selectedLight.id)!.y =
                            v),
                      )
                    }
                  />
                </div>
                <NumberField
                  label="Pendant height"
                  value={selectedLight.height}
                  onChange={(v) =>
                    edit(
                      (d) =>
                        (d.lights.find(
                          (l) => l.id === selectedLight.id,
                        )!.height = v),
                    )
                  }
                />
                <NumberField
                  label="Intensity"
                  unit="cd"
                  value={selectedLight.intensity}
                  onChange={(v) =>
                    edit(
                      (d) =>
                        (d.lights.find(
                          (l) => l.id === selectedLight.id,
                        )!.intensity = v),
                    )
                  }
                />
                <label className="color-field">
                  Light color
                  <input
                    type="color"
                    value={selectedLight.color}
                    onChange={(e) =>
                      edit(
                        (d) =>
                          (d.lights.find(
                            (l) => l.id === selectedLight.id,
                          )!.color = e.target.value),
                      )
                    }
                  />
                </label>
              </>
            ) : (
              <>
                <div className="space-heading">
                  <span className="eyebrow">A SPACE WITH INTENTION</span>
                  <h2>{selectedRoom?.name || project.name}</h2>
                  <p>
                    {levelIds(base).length > 1
                      ? `${levelName(base, activeLevel)} of ${levelIds(base).length} floors`
                      : "Single level"}{" "}
                    <span>·</span> Commercial interior
                  </p>
                </div>
                <div className="space-stats">
                  <div>
                    <b data-testid="floor-area">
                      {(selectedRoom?.area ?? q.floorArea).toFixed(2)}
                      <small>m²</small>
                    </b>
                    <span>Floor area</span>
                  </div>
                  <div>
                    <b data-testid="seat-count">
                      {selectedRoom
                        ? (floorSeats(design).rooms.find((r) => r.id === selectedRoom.id)?.seats ?? 0)
                        : designSeats(fullDesign)}
                    </b>
                    <span>
                      {(() => {
                        const r = selectedRoom && floorSeats(design).rooms.find((r) => r.id === selectedRoom.id);
                        return r?.perSeat
                          ? `Seats · ${r.perSeat.toFixed(1)} m²/seat`
                          : "Seats";
                      })()}
                    </span>
                  </div>
                  <div>
                    <b>{design.furniture.length}</b>
                    <span>Objects</span>
                  </div>
                </div>
                {selectedRoom && (
                  <label className="select-field">
                    Room type
                    <select
                      aria-label="Room type"
                      value={design.roomTypes?.[selectedRoom.id] ?? ""}
                      onChange={(e) =>
                        edit((d) => {
                          const t = e.target.value as RoomType | "",
                            id = selectedRoom.id;
                          const rest = { ...d.roomTypes };
                          if (t) rest[id] = t;
                          else delete rest[id];
                          d.roomTypes = rest;
                          // An unnamed room takes its type's name ("Bedroom 2").
                          if (t && !d.roomNames[id]) {
                            const label = roomType(t)!.label,
                              taken = new Set(Object.values(d.roomNames));
                            let name: string = label;
                            for (let n = 2; taken.has(name); n++) name = `${label} ${n}`;
                            d.roomNames[id] = name;
                          }
                        })
                      }
                    >
                      <option value="">Not set</option>
                      {ROOM_TYPES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {selectedRoom && (
                  <label className="text-field">
                    Room name
                    <input
                      aria-label="Room name"
                      value={selectedRoom.name}
                      onChange={(e) =>
                        edit(
                          (d) =>
                            (d.roomNames[selectedRoom.id] = e.target.value),
                        )
                      }
                    />
                  </label>
                )}
                <div className="section-label">
                  THE MATERIAL PALETTE <Layers size={14} />
                </div>
                {finishPicker("floor", true)}
                {finishPicker("wall", true)}
                <button
                  className="text-link"
                  onClick={() => setLibrary("finishes")}
                >
                  Explore all finishes <ArrowRight size={13} />
                </button>
                <div className="section-divider" />
                {sceneSettings}
              </>
            )}
            {selected.length > 0 && !selectedRoom && (
              <div className="selection-actions">
                <button
                  onClick={duplicate}
                  title="Duplicate selection (Ctrl+D)"
                >
                  <Copy size={15} /> Duplicate
                </button>
                <button onClick={remove} title="Delete selection">
                  <Trash2 size={15} />
                </button>
                <button title="Clear selection" onClick={() => setSelected([])}>
                  <X size={15} />
                </button>
              </div>
            )}
            <div className="section-divider" />
            <div className="section-label">
              DESIGN CHECK{" "}
              <span
                className={conflicts.length ? "warning-count" : "check-count"}
              >
                {conflicts.length || <Check size={11} />}
              </span>
            </div>
            {conflicts.length ? (
              <div className="warning-list">
                {conflicts.slice(0, 8).map((w, i) => (
                  <button key={i} onClick={() => setSelected(w.ids)}>
                    <span className="warning-dot" />
                    <span>
                      {w.message}
                      <small>
                        {w.kind === "clearance"
                          ? "Door clearance"
                          : "Footprint overlap"}{" "}
                        · Click to inspect
                      </small>
                    </span>
                    <ChevronRight size={12} />
                  </button>
                ))}
              </div>
            ) : (
              <p className="check-good">
                <Check size={14} /> A little room to breathe.
                <small>No footprint overlaps or blocked door swings.</small>
              </p>
            )}
            <p className="microcopy">
              Footprint + height checks, not building-code analysis.
            </p>
            {design.savedViews.length > 0 && (
              <>
                <div className="section-divider" />
                <div className="section-label">
                  SAVED VIEWS <Camera size={14} />
                </div>
                {design.savedViews.map((v) => (
                  <div className="saved-view" key={v.id}>
                    <button
                      onClick={() => {
                        setView("3d");
                        setWalk("orbit");
                        setTimeout(() => scene.current?.setView(v), 50);
                      }}
                    >
                      <Camera size={14} />
                      {v.name}
                    </button>
                    <button
                      aria-label={`Delete ${v.name}`}
                      onClick={() =>
                        edit(
                          (d) =>
                            (d.savedViews = d.savedViews.filter(
                              (x) => x.id !== v.id,
                            )),
                        )
                      }
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
          <button className="inspector-footer" onClick={() => setModal("help")}>
            <CircleHelp size={15} />
            <span>A few helpful things</span>
            <ArrowUpRight size={14} />
          </button>
        </aside>
      </main>
      <footer className="statusbar">
        <span>
          <span className="local-dot" /> All yours. Stored on this device.
        </span>
        <span className="status-center">
          {tool === "select"
            ? "Click to select · Shift for multiple · Drag to move"
            : `${tool.toUpperCase()} TOOL · 100 mm grid / endpoint / 45° snapping`}
          <span className="status-separator" /> Centerline dimensions
        </span>
        <button onClick={() => setModal("help")}>
          Keyboard shortcuts <span>?</span>
        </button>
      </footer>
      {presentation && (
        <div className="presentation-controls">
          <button
            onClick={() => {
              setPresentation(false);
              setView("split");
            }}
          >
            <ArrowLeft size={15} /> Back to studio
          </button>
          <select
            aria-label="Presentation saved view"
            onChange={(e) => {
              const v = design.savedViews.find((v) => v.id === e.target.value);
              if (v) scene.current?.setView(v);
            }}
          >
            <option value="">Choose saved view</option>
            {design.savedViews.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <button onClick={capture}>
            <Camera size={16} /> Capture image
          </button>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <span>{notice}</span>
          <button onClick={() => setNotice("")}>
            <X size={15} />
          </button>
        </div>
      )}
      {textureUpload && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setTextureUpload(null);
          }}
        >
          <section
            className="modal modal-upload"
            role="dialog"
            aria-modal="true"
            aria-label="Upload texture"
          >
            <button
              className="modal-close"
              onClick={() => setTextureUpload(null)}
              aria-label="Close"
            >
              <X size={20} />
            </button>
            <span className="eyebrow">CUSTOM FINISH / TEXTURE</span>
            <h1>Your surface, your style.</h1>
            <div className="texture-preview-row">
              <img
                src={textureUpload.imageDataUrl}
                className="texture-preview-img"
                alt="Texture preview"
              />
              <div className="upload-form">
                <label className="text-field">
                  Name
                  <input
                    value={textureUpload.name}
                    onChange={(e) =>
                      setTextureUpload({ ...textureUpload, name: e.target.value })
                    }
                  />
                </label>
                <label className="number-field">
                  <span>Price</span>
                  <div>
                    <input
                      type="number"
                      value={textureUpload.price}
                      min="0"
                      step="1"
                      onChange={(e) =>
                        setTextureUpload({ ...textureUpload, price: e.target.value })
                      }
                    />
                    <small>$/m²</small>
                  </div>
                </label>
                <Range
                  label="Roughness"
                  value={Number(textureUpload.roughness)}
                  min={0}
                  max={1}
                  step={0.01}
                  onChange={(v) =>
                    setTextureUpload({
                      ...textureUpload,
                      roughness: String(v),
                    })
                  }
                />
              </div>
            </div>
            <button
              className="primary"
              onClick={() => {
                const item: CustomMaterial = {
                  id: uid("mat"),
                  name: textureUpload.name.trim() || "Custom texture",
                  color: "#cccccc",
                  roughness: Number(textureUpload.roughness) || 0.85,
                  metalness: 0,
                  pattern: "plain",
                  price: Math.round(Math.max(0, Number(textureUpload.price) || 0) * 100),
                  imageDataUrl: textureUpload.imageDataUrl,
                };
                const next = [...customMaterials, item];
                setCustomMaterials(next);
                try {
                  saveCustomMaterials(next);
                } catch {
                  notify("Storage full. Texture added for this session only.");
                }
                setTextureUpload(null);
                notify(`"${item.name}" added to your finishes.`);
              }}
            >
              <Check size={16} /> Add to finishes
            </button>
          </section>
        </div>
      )}
      {glbUpload && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setGlbUpload(null);
          }}
        >
          <section
            className="modal modal-upload"
            role="dialog"
            aria-modal="true"
            aria-label="Add custom object"
          >
            <button
              className="modal-close"
              onClick={() => setGlbUpload(null)}
              aria-label="Close"
            >
              <X size={20} />
            </button>
            <span className="eyebrow">CUSTOM OBJECT / GLB</span>
            <h1>Add to your collection.</h1>
            <p className="modal-intro">
              Set the dimensions to match your Blender export. Width × Depth ×
              Height in meters.
            </p>
            <div className="upload-form">
              <label className="text-field">
                Name
                <input
                  value={glbUpload.name}
                  onChange={(e) =>
                    setGlbUpload({ ...glbUpload, name: e.target.value })
                  }
                />
              </label>
              <label className="select-field">
                Category
                <select
                  value={glbUpload.category}
                  onChange={(e) =>
                    setGlbUpload({ ...glbUpload, category: e.target.value })
                  }
                >
                  {[
                    "Seating",
                    "Tables",
                    "Counters",
                    "Displays",
                    "Partitions",
                    "Decor",
                    "Custom",
                  ].map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
              <div className="field-pair">
                <label className="number-field">
                  <span>Width</span>
                  <div>
                    <input
                      type="number"
                      value={glbUpload.width}
                      min="0.1"
                      step="0.01"
                      onChange={(e) =>
                        setGlbUpload({ ...glbUpload, width: e.target.value })
                      }
                    />
                    <small>m</small>
                  </div>
                </label>
                <label className="number-field">
                  <span>Depth</span>
                  <div>
                    <input
                      type="number"
                      value={glbUpload.depth}
                      min="0.1"
                      step="0.01"
                      onChange={(e) =>
                        setGlbUpload({ ...glbUpload, depth: e.target.value })
                      }
                    />
                    <small>m</small>
                  </div>
                </label>
              </div>
              <label className="number-field">
                <span>Height</span>
                <div>
                  <input
                    type="number"
                    value={glbUpload.height}
                    min="0.01"
                    step="0.01"
                    onChange={(e) =>
                      setGlbUpload({ ...glbUpload, height: e.target.value })
                    }
                  />
                  <small>m</small>
                </div>
              </label>
              <label className="number-field">
                <span>Price</span>
                <div>
                  <input
                    type="number"
                    value={glbUpload.price}
                    min="0"
                    step="1"
                    onChange={(e) =>
                      setGlbUpload({ ...glbUpload, price: e.target.value })
                    }
                  />
                  <small>USD</small>
                </div>
              </label>
              <label className="color-field">
                Accent color
                <input
                  type="color"
                  value={glbUpload.color}
                  onChange={(e) =>
                    setGlbUpload({ ...glbUpload, color: e.target.value })
                  }
                />
              </label>
            </div>
            <button
              className="primary"
              onClick={() => {
                const item: CustomCatalogItem = {
                  id: uid("custom"),
                  name: glbUpload.name.trim() || "Custom object",
                  category: glbUpload.category,
                  width: Math.max(0.1, Number(glbUpload.width) || 1),
                  depth: Math.max(0.1, Number(glbUpload.depth) || 1),
                  height: Math.max(0.01, Number(glbUpload.height) || 1),
                  price: Math.round(
                    Math.max(0, Number(glbUpload.price) || 0) * 100,
                  ),
                  color: glbUpload.color || "#b89c75",
                  description: "Custom Blender object",
                  glbDataUrl: glbUpload.glbDataUrl,
                };
                const next = [...customCatalog, item];
                setCustomCatalog(next);
                try {
                  saveCustomCatalog(next);
                } catch {
                  notify(
                    "Storage full. Object added for this session but may not persist.",
                  );
                }
                setGlbUpload(null);
                notify(`"${item.name}" added to your collection.`);
              }}
            >
              <Plus size={16} /> Add to collection
            </button>
          </section>
        </div>
      )}
      {modal && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <section
            className={`modal modal-${modal}`}
            role="dialog"
            aria-modal="true"
            aria-label={modal}
          >
            <button
              className="modal-close"
              onClick={() => setModal(null)}
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
            {modal === "projects" ? (
              <>
                <span className="eyebrow">FORMA / YOUR WORKSPACE</span>
                <h1>Great spaces start here.</h1>
                {libraryEntries.length > 0 && (
                  <>
                    <div className="section-label library-label">YOUR PROJECTS</div>
                    <div className="project-list" data-testid="project-list">
                      {libraryEntries.map((e) => {
                        const thumb = localStorage.getItem(thumbKey(e.id));
                        return (
                          <div
                            key={e.id}
                            className={`project-card ${e.id === projectId ? "current" : ""}`}
                            data-testid="project-card"
                          >
                            <button className="project-open" onClick={() => openFromLibrary(e.id)}>
                              {thumb ? (
                                <img src={thumb} alt="" />
                              ) : (
                                <span className="project-thumb-empty">
                                  <Box size={22} />
                                </span>
                              )}
                              <strong>{e.name}</strong>
                              <small>
                                {ago(e.updatedAt)} · {e.floors} {e.floors === 1 ? "floor" : "floors"} ·{" "}
                                {e.area.toFixed(0)} m²
                              </small>
                              {e.id === projectId && <em>Open now</em>}
                            </button>
                            <div className="project-actions">
                              <button title="Duplicate project" aria-label={`Duplicate ${e.name}`} onClick={() => duplicateInLibrary(e.id)}>
                                <Copy size={13} />
                              </button>
                              <button title="Delete project" aria-label={`Delete ${e.name}`} onClick={() => removeFromLibrary(e.id)}>
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="section-label">START SOMETHING NEW</div>
                  </>
                )}
                <p className="modal-intro">
                  A place to gather, discover, or make an impression. Choose a
                  starting point and make it yours.
                </p>
                <div className="example-grid">
                  {[
                    {
                      id: "cafe",
                      name: "The Sunday Cafe",
                      tag: "HOSPITALITY",
                      area: "80 m²",
                      items: ["bistro", "chair", "plant"],
                    },
                    {
                      id: "boutique",
                      name: "Atelier No. 04",
                      tag: "RETAIL",
                      area: "69 m²",
                      items: ["rack", "island", "lamp"],
                    },
                    {
                      id: "exhibition",
                      name: "Common Ground",
                      tag: "EXHIBITION",
                      area: "48 m²",
                      items: ["pedestal", "partition", "lounge"],
                    },
                  ].map((e, i) => (
                    <button
                      className={`example-card example-${e.id}`}
                      key={e.id}
                      onClick={() => newProject(e.id as "cafe")}
                    >
                      <div className="example-art">
                        <div className="mini-wall" />
                        {e.items.map((id, j) => (
                          <div className={`example-item item-${j}`} key={id}>
                            <ItemGlyph
                              id={id}
                              color={
                                i === 1
                                  ? "#bbb49e"
                                  : i === 2
                                    ? "#a9b190"
                                    : "#b89973"
                              }
                            />
                          </div>
                        ))}
                        <span>{e.area}</span>
                      </div>
                      <small>{e.tag}</small>
                      <h3>
                        {e.name}
                        <ArrowUpRight size={18} />
                      </h3>
                      <p>
                        {i === 0
                          ? "Slow mornings. Considered details."
                          : i === 1
                            ? "A thoughtful home for a collection."
                            : "A small footprint. A lasting impression."}
                      </p>
                    </button>
                  ))}
                </div>
                <div className="blank-project">
                  <div>
                    <h3>Something entirely your own?</h3>
                    <p>Begin with a blank plan. All the same possibilities.</p>
                  </div>
                  <button
                    className="primary"
                    onClick={() => newProject("blank")}
                  >
                    <Plus size={16} /> Create a blank space
                  </button>
                  <button
                    className="outline-button"
                    onClick={() => importInput.current?.click()}
                  >
                    <Upload size={16} /> Import project
                  </button>
                </div>
                <p className="microcopy">
                  Every project you start is kept in Your projects on this
                  device. Export JSON for a portable backup.
                </p>
              </>
            ) : modal === "compare" ? (
              <>
                <span className="eyebrow">EXPLORE THE POSSIBILITIES</span>
                <h1>One space. Different stories.</h1>
                <p className="modal-intro">
                  Independent designs, measured by the same rules. Sample prices
                  in USD.
                </p>
                <div className="comparison-grid">
                  {project.designs.map((d, i) => {
                    const n = designQuantities(d),
                      base = designQuantities(project.designs[0]),
                      delta = n.total - base.total;
                    return (
                      <article
                        key={d.id}
                        className={d.id === design.id ? "current" : ""}
                      >
                        <span className="eyebrow">
                          ALTERNATIVE {String(i + 1).padStart(2, "0")}
                        </span>
                        <input
                          aria-label={`Alternative ${i + 1} name`}
                          value={d.name}
                          onChange={(e) => {
                            const p = clone(project);
                            p.designs[i].name = e.target.value;
                            commitProject(p);
                          }}
                        />
                        <div
                          className="compare-plan"
                          dangerouslySetInnerHTML={{ __html: exportSVG(d) }}
                        />
                        <div className="compare-total">
                          {exactMoney(n.total)}
                          <span className={delta < 0 ? "saving" : ""}>
                            {i === 0
                              ? "Baseline"
                              : `${delta >= 0 ? "+" : ""}${exactMoney(delta)} vs baseline`}
                          </span>
                        </div>
                        <dl>
                          <div>
                            <dt>Floor area</dt>
                            <dd>{n.floorArea.toFixed(3)} m²</dd>
                          </div>
                          <div>
                            <dt>Furniture / {n.furnitureCount} pieces</dt>
                            <dd>{currency(n.furniture)}</dd>
                          </div>
                          <div>
                            <dt>Floor + wall finishes</dt>
                            <dd>{currency(n.floor + n.wall)}</dd>
                          </div>
                          <div>
                            <dt>Doors + windows</dt>
                            <dd>{currency(n.openings)}</dd>
                          </div>
                        </dl>
                        <button
                          className={
                            d.id === design.id
                              ? "primary full"
                              : "outline-button full"
                          }
                          onClick={() => {
                            switchDesign(d.id);
                            setModal(null);
                          }}
                        >
                          {d.id === design.id
                            ? "Continue designing"
                            : "Explore this alternative"}
                          <ArrowRight size={15} />
                        </button>
                      </article>
                    );
                  })}
                </div>
                <button className="outline-button" onClick={alternative}>
                  <Copy size={16} /> Duplicate current design
                </button>
              </>
            ) : modal === "section" ? (
              (() => {
                const sec = design.sections?.find((s) => s.id === sectionId);
                if (!sec) return <p className="modal-intro">Section line not found.</p>;
                const cut = buildSection(fullDesign, sec),
                  title = `${project.name} · Section ${sec.name ?? sec.id}`,
                  svg = sectionSVG(cut, title);
                return (
                  <>
                    <span className="eyebrow">SECTION CUT</span>
                    <h1>
                      Section {sec.name ?? sec.id} · {cut.length.toFixed(2)} m
                    </h1>
                    <p className="modal-intro">
                      A vertical slice through the building along the drawn cut line,
                      showing walls, openings, floor slabs and room names.
                    </p>
                    <div className="elevation-actions">
                      <button
                        className="outline-button"
                        onClick={() => download(`section-${sec.name ?? sec.id}.svg`, svg, "image/svg+xml")}
                      >
                        <Download size={15} /> Download SVG
                      </button>
                    </div>
                    <div
                      className="elevation-view"
                      data-testid="section-view"
                      dangerouslySetInnerHTML={{ __html: svg }}
                    />
                  </>
                );
              })()
            ) : modal === "elevation" ? (
              (() => {
                const wall = design.walls.find((w) => w.id === elevation.wallId);
                if (!wall)
                  return <p className="modal-intro">This wall no longer exists.</p>;
                const e = wallElevation(design, wall.id, elevation.side),
                  title = `${project.name} · ${levelName(base, activeLevel)} · ${wall.id}`,
                  svg = elevationSVG(e, title);
                return (
                  <>
                    <span className="eyebrow">WALL ELEVATION</span>
                    <h1>
                      {e.length.toFixed(2)} m × {e.height.toFixed(2)} m
                    </h1>
                    <p className="modal-intro">
                      The wall seen straight on, with its doors and windows and
                      everything within {REACH.toFixed(1)} m of it at its real
                      height. {e.items.length} object{e.items.length === 1 ? "" : "s"} shown.
                    </p>
                    <div className="elevation-actions">
                      <button
                        className="outline-button"
                        onClick={() => setElevation({ wallId: wall.id, side: e.side === 1 ? -1 : 1 })}
                      >
                        <FlipHorizontal2 size={15} /> Other side
                      </button>
                      <button
                        className="outline-button"
                        onClick={() => download(`elevation-${wall.id}.svg`, svg, "image/svg+xml")}
                      >
                        <Download size={15} /> Download SVG
                      </button>
                    </div>
                    <div
                      className="elevation-view"
                      data-testid="elevation-view"
                      dangerouslySetInnerHTML={{ __html: svg }}
                    />
                  </>
                );
              })()
            ) : modal === "schedule" ? (
              <>
                <span className="eyebrow">THE DETAILS ADD UP</span>
                <h1>A considered investment.</h1>
                <div className="schedule-heading">
                  <p>{design.name} · Sample prices · USD</p>
                  <button
                    className="outline-button"
                    onClick={() =>
                      download(
                        `${project.name}-schedule.csv`,
                        exportCSV(fullDesign),
                        "text/csv",
                      )
                    }
                  >
                    <ArrowDownToLine size={15} /> Export CSV
                  </button>
                </div>
                <div className="schedule-table">
                  <table>
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Qty</th>
                        <th>W × D × H / meters</th>
                        <th>Unit price</th>
                        <th>Extended</th>
                      </tr>
                    </thead>
                    <tbody>
                      {q.schedule.map((r) => (
                        <tr key={r.key}>
                          <td>{r.name}</td>
                          <td>{r.quantity}</td>
                          <td>
                            {r.width} × {r.depth} × {r.height}
                          </td>
                          <td>{exactMoney(r.unitPrice)}</td>
                          <td>{exactMoney(r.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="rates-grid">
                  <NumberField
                    label={
                      q.roomFloors.length
                        ? `Default floor / ${q.defaultFloorArea.toFixed(3)} m²`
                        : `Floor / ${q.floorArea.toFixed(3)} m²`
                    }
                    value={design.rates.floor / 100}
                    unit="$/m²"
                    onChange={(v) =>
                      edit((d) => (d.rates.floor = Math.round(v * 100)))
                    }
                  />
                  <NumberField
                    label={`Walls / ${q.wallArea.toFixed(3)} m²`}
                    value={design.rates.wall / 100}
                    unit="$/m²"
                    onChange={(v) =>
                      edit((d) => (d.rates.wall = Math.round(v * 100)))
                    }
                  />
                  <NumberField
                    label={`Doors / ${q.doors}`}
                    value={design.rates.door / 100}
                    unit="$/ea"
                    onChange={(v) =>
                      edit((d) => (d.rates.door = Math.round(v * 100)))
                    }
                  />
                  <NumberField
                    label={`Windows / ${q.windows}`}
                    value={design.rates.window / 100}
                    unit="$/ea"
                    onChange={(v) =>
                      edit((d) => (d.rates.window = Math.round(v * 100)))
                    }
                  />
                </div>
                {q.roomFloors.length > 0 && (
                  <div className="room-floor-costs" data-testid="room-floor-costs">
                    <div className="field-heading">
                      <span>Rooms with their own floor</span>
                      <small>priced at each finish's rate</small>
                    </div>
                    {q.roomFloors.map((r) => (
                      <div key={r.roomId} className="room-floor-cost">
                        <span>
                          {r.room} <small>{r.material}</small>
                        </span>
                        <span>
                          {r.area.toFixed(2)} m² × {exactMoney(r.rate)}
                        </span>
                        <b>{exactMoney(Math.round(r.area * r.rate))}</b>
                      </div>
                    ))}
                  </div>
                )}
                <div className="schedule-total">
                  <span>
                    Total estimated budget
                    <small>
                      Furniture {exactMoney(q.furniture)} + floor{" "}
                      {exactMoney(q.floor)} + walls {exactMoney(q.wall)} +
                      openings {exactMoney(q.openings)}
                    </small>
                  </span>
                  <strong>
                    {exactMoney(q.total)} <small>USD</small>
                  </strong>
                </div>
                <div className="cost-conventions">
                  <b>A clear basis for comparison.</b>
                  <p>
                    Floor area uses room boundary centerlines. Both longitudinal
                    wall faces are costed once per wall; door and window areas
                    are deducted from both faces. No end caps or junction
                    correction. Prices are integer cents; each finish category
                    rounds once to the nearest cent, half-up. No labor,
                    electrical, light fixtures, tax, or construction estimates
                    are included.
                  </p>
                </div>
              </>
            ) : (
              <>
                <span className="eyebrow">
                  A LITTLE GUIDANCE, A LOT OF POSSIBILITY
                </span>
                <h1>Make room for your ideas.</h1>
                <div className="guide-grid">
                  <article>
                    <span>01</span>
                    <PencilRuler size={27} />
                    <h3>Shape your space</h3>
                    <p>
                      Use Draw wall and drag each wall from end to end. Close a loop
                      to create a floor automatically. Select a wall for exact
                      dimensions, or drag an endpoint. Green room surfaces
                      always follow the shared geometry.
                    </p>
                  </article>
                  <article>
                    <span>02</span>
                    <Armchair size={27} />
                    <h3>Make it feel right</h3>
                    <p>
                      Pick a furnishing and click in the plan. Drag to move, R
                      to rotate. Add hosted doors and windows on a wall. Amber
                      warnings explain overlaps and blocked door swings.
                    </p>
                  </article>
                  <article>
                    <span>03</span>
                    <Footprints size={27} />
                    <h3>See yourself here</h3>
                    <p>
                      Enter Walkthrough, click the scene, then use WASD and
                      mouse look. Esc releases the mouse; the X or Orbit button
                      exits. The target icon recovers to a safe position after
                      edits.
                    </p>
                  </article>
                </div>
                <div className="shortcut-grid">
                  {[
                    ["V", "Select"],
                    ["W", "Draw wall"],
                    ["H / Alt-drag", "Pan plan"],
                    ["F", "Fit / reset camera"],
                    ["R", "Rotate 15°"],
                    ["Shift-click", "Multiselect"],
                    ["Ctrl D", "Duplicate"],
                    ["Delete", "Delete selection"],
                    ["Ctrl Z / Shift Z", "Undo / redo"],
                    ["Ctrl S", "Export project"],
                    ["Scroll", "Cursor-centered zoom"],
                    ["Esc", "Cancel / release mouse"],
                  ].map(([key, label]) => (
                    <div key={key}>
                      <kbd>{key}</kbd>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
                <div className="info-box">
                  <Leaf size={18} />
                  <span>
                    Everything runs locally. Your project autosaves on this
                    device. Export a versioned JSON for a portable, editable
                    backup, or compare independent alternatives before
                    committing to a direction.
                  </span>
                </div>
                <p className="microcopy">
                  Dimensions and floor areas use wall centerlines, not finished
                  faces. Straight, single-level walls only. Footprint warnings
                  are design guidance, not physical simulation or code
                  certification. Cutaway removes front/right wall height in
                  orbit; walkthrough always uses full geometry.
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    setModal(null);
                    setHint(false);
                    localStorage.setItem("forma-onboarded", "1");
                  }}
                >
                  Let's make a space <ArrowRight size={16} />
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
