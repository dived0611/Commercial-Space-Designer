import {
  designQuantities,
  exportProject,
  importProject,
  levelIds,
  uid,
  type Project,
} from "./model";

/**
 * The project library: every project started on this device, kept in
 * localStorage so starting or opening another project never loses one.
 *
 *   forma-library        { current, entries[] }  (index, newest first)
 *   forma-project:<id>   the project JSON
 *   forma-thumb:<id>     a small JPEG of its 3D view (optional)
 *
 * The older single-project key `forma-project` is migrated into the
 * library the first time it is read.
 */
export type LibraryEntry = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Summary of the active alternative, for the list. */
  floors: number;
  area: number;
  alternatives: number;
};
export type Library = { current: string; entries: LibraryEntry[] };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const INDEX = "forma-library",
  LEGACY = "forma-project";
export const projectKey = (id: string) => `forma-project:${id}`;
export const thumbKey = (id: string) => `forma-thumb:${id}`;

function summary(p: Project) {
  const d = p.designs.find((d) => d.id === p.activeDesignId) ?? p.designs[0];
  return {
    name: p.name,
    floors: levelIds(d).length,
    area: Math.round(designQuantities(d).floorArea * 100) / 100,
    alternatives: p.designs.length,
  };
}

export function readLibrary(store: Store): Library {
  try {
    const raw = store.getItem(INDEX),
      v = raw ? JSON.parse(raw) : null;
    if (v && typeof v.current === "string" && Array.isArray(v.entries))
      return v as Library;
  } catch {
    /* fall through to an empty library */
  }
  return { current: "", entries: [] };
}
const writeLibrary = (store: Store, lib: Library) =>
  store.setItem(INDEX, JSON.stringify(lib));

export function readProject(store: Store, id: string): Project | null {
  try {
    const raw = store.getItem(projectKey(id));
    return raw ? importProject(raw) : null;
  } catch {
    return null; // a bad stored project never replaces a valid one
  }
}

/** Save a project's body and refresh its list entry (moved to the top). */
export function saveProject(store: Store, id: string, p: Project, now = Date.now()) {
  store.setItem(projectKey(id), exportProject(p));
  const lib = readLibrary(store),
    old = lib.entries.find((e) => e.id === id),
    entry: LibraryEntry = {
      id,
      createdAt: old?.createdAt ?? now,
      updatedAt: now,
      ...summary(p),
    };
  writeLibrary(store, {
    current: id,
    entries: [entry, ...lib.entries.filter((e) => e.id !== id)],
  });
}

/** Add a project as a new entry and make it current. */
export function addProject(store: Store, p: Project, now = Date.now()) {
  const id = uid("project");
  saveProject(store, id, p, now);
  return id;
}

export function setCurrent(store: Store, id: string) {
  const lib = readLibrary(store);
  if (lib.entries.some((e) => e.id === id)) writeLibrary(store, { ...lib, current: id });
}

export function deleteProject(store: Store, id: string) {
  const lib = readLibrary(store);
  store.removeItem(projectKey(id));
  store.removeItem(thumbKey(id));
  const entries = lib.entries.filter((e) => e.id !== id);
  writeLibrary(store, {
    current: lib.current === id ? (entries[0]?.id ?? "") : lib.current,
    entries,
  });
}

/** Copy a project (and its thumbnail) as a new entry; returns the new id. */
export function duplicateProject(store: Store, id: string, now = Date.now()) {
  const p = readProject(store, id);
  if (!p) return null;
  const lib = readLibrary(store),
    copy: Project = { ...p, name: `${p.name} (copy)` },
    newId = uid("project");
  saveProject(store, newId, copy, now);
  const thumb = store.getItem(thumbKey(id));
  if (thumb) store.setItem(thumbKey(newId), thumb);
  // Keep the open project current; the copy just joins the list.
  if (lib.current) setCurrent(store, lib.current);
  return newId;
}

/**
 * The project to open at startup: the library's current project, or the
 * legacy single project (migrated), or `fallback()` as a new entry.
 */
export function openCurrent(store: Store, fallback: () => Project): { id: string; project: Project } {
  const lib = readLibrary(store);
  for (const id of [lib.current, ...lib.entries.map((e) => e.id)]) {
    const p = id ? readProject(store, id) : null;
    if (p) {
      if (id !== lib.current) setCurrent(store, id);
      return { id, project: p };
    }
  }
  let project: Project | null = null;
  try {
    const legacy = store.getItem(LEGACY);
    if (legacy) project = importProject(legacy);
  } catch {
    project = null;
  }
  project ??= fallback();
  const id = addProject(store, project);
  store.removeItem(LEGACY);
  return { id, project };
}
