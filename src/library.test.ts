import { describe, expect, it } from "vitest";
import { createExample } from "./examples";
import { exportProject } from "./model";
import {
  addProject,
  deleteProject,
  duplicateProject,
  openCurrent,
  projectKey,
  readLibrary,
  readProject,
  saveProject,
  thumbKey,
} from "./library";

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  };
};

describe("project library", () => {
  it("migrates the old single saved project into the library", () => {
    const s = memory(),
      cafe = createExample("cafe");
    s.setItem("forma-project", exportProject(cafe));
    const { id, project } = openCurrent(s, () => createExample("blank"));
    expect(project.name).toBe(cafe.name);
    expect(readLibrary(s)).toMatchObject({ current: id, entries: [{ id, name: cafe.name }] });
    expect(s.getItem("forma-project")).toBeNull();
  });

  it("starting a new project keeps the old one", () => {
    const s = memory(),
      first = openCurrent(s, () => createExample("cafe")),
      second = addProject(s, createExample("boutique"));
    const lib = readLibrary(s);
    expect(lib.current).toBe(second);
    expect(lib.entries.map((e) => e.id)).toEqual([second, first.id]);
    expect(readProject(s, first.id)!.name).toBe(createExample("cafe").name);
    // Reopening after a "reload" gives the current (newest) project.
    expect(openCurrent(s, () => createExample("blank")).id).toBe(second);
  });

  it("summarises floors, area and alternatives, newest first", () => {
    const s = memory(),
      id = addProject(s, createExample("cafe"), 1000);
    const [e] = readLibrary(s).entries;
    expect(e).toMatchObject({ id, floors: 1, area: 80, alternatives: 2, createdAt: 1000 });
    const p = readProject(s, id)!;
    p.name = "Renamed cafe";
    saveProject(s, id, p, 2000);
    expect(readLibrary(s).entries[0]).toMatchObject({ name: "Renamed cafe", createdAt: 1000, updatedAt: 2000 });
  });

  it("duplicates and deletes projects with their thumbnails", () => {
    const s = memory(),
      a = addProject(s, createExample("cafe"));
    s.setItem(thumbKey(a), "data:image/jpeg;base64,AAAA");
    const b = duplicateProject(s, a)!;
    expect(readLibrary(s).current).toBe(a); // the open project stays current
    expect(readProject(s, b)!.name).toMatch(/\(copy\)$/);
    expect(s.getItem(thumbKey(b))).toBe("data:image/jpeg;base64,AAAA");
    deleteProject(s, a);
    expect(s.getItem(projectKey(a))).toBeNull();
    expect(s.getItem(thumbKey(a))).toBeNull();
    expect(readLibrary(s)).toMatchObject({ current: b, entries: [{ id: b }] });
  });

  it("skips a corrupted stored project instead of failing", () => {
    const s = memory(),
      good = addProject(s, createExample("cafe")),
      bad = addProject(s, createExample("boutique"));
    s.setItem(projectKey(bad), "{not json");
    expect(openCurrent(s, () => createExample("blank")).id).toBe(good);
  });
});
