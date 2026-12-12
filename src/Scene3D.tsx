import { useEffect, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import polygonClipping from "polygon-clipping";
import { sunAt } from "./sun";
import { LOW_WALL, ghostWalls, wallFacings, type WallFacing, type WallView } from "./walls";
import { BED_BATH_IDS, CATALOG, GARDEN_IDS, KITCHEN_IDS, LIVING_IDS, MATERIALS, OFFICE_IDS, PEOPLE_IDS, WALL_DECOR_IDS, GARAGE_IDS, LAUNDRY_IDS, BALCONY_IDS } from "./catalog";
import { isStair, stairKind, stairSteps } from "./stairs";
import {
  canOccupy,
  canWalk,
  detectRooms,
  roomFloorMaterial,
  FLOOR_SLAB,
  doorStyle,
  garageSide,
  lightKind,
  nearestWallFace,
  slideOpen,
  windowStyle,
  curtainPosts,
  stairAt,
  floorOpenings,
  furnitureSize,
  openingPose,
  pointInside,
  wallLayers,
  wallPoints,
  wallProject,
  type Design,
  type SavedView,
  type Vec2,
} from "./model";

export interface SceneAPI {
  reset: () => void;
  capture: () => string;
  getView: () => Pick<SavedView, "position" | "target">;
  setView: (v: Pick<SavedView, "position" | "target">) => void;
  recover: () => void;
  /** Every floor as one binary glTF (.glb): full walls, no lamps. */
  exportGLB: () => Promise<ArrayBuffer>;
  stats: () => Record<string, unknown>;
  probe: (
    from: [number, number, number],
    to: [number, number, number],
  ) => { wall: boolean; entityId: string | null; distance: number }[];
}
export type Environment = "day" | "coastal" | "urban";
export const ENV_PRESETS: Record<Environment, { label: string; skyTop: string; skyHorizon: string; ground: string; hemiSky: string; hemiGround: string; flatSky?: boolean }> = {
  day:     { label: "Clear day", skyTop: "#6bbde8", skyHorizon: "#d4eaf5", ground: "#9aaa7a",  hemiSky: "#c8e8ff", hemiGround: "#7a9460" },
  coastal: { label: "Coastal",   skyTop: "#3fa0e0", skyHorizon: "#b8e4f7", ground: "#c8b888",  hemiSky: "#a0d8f8", hemiGround: "#c0a870" },
  urban:   { label: "Urban",     skyTop: "#f0f0ee", skyHorizon: "#f0f0ee", ground: "#c0c4c0",  hemiSky: "#e8e8e4", hemiGround: "#b0b4b0", flatSky: true },
};

type Props = {
  /** The floor being edited (a single-floor view). */
  design: Design;
  /** Height of that floor above ground, in meters. */
  elevation?: number;
  /** Floors below it, drawn for context (click one to switch to it). */
  below?: { design: Design; elevation: number; id?: string }[];
  /** Whole-building view: the floors above, drawn as shells. */
  above?: { design: Design; elevation: number; id: string }[];
  /** A floor drawn for context was clicked. */
  onPickLevel?: (id: string) => void;
  /** Every floor, bottom to top, for exporting the whole building. */
  floors?: { design: Design; elevation: number; name: string }[];
  /** Walkthrough reached the top/bottom of a stair: move one floor up (1) or
   * down (-1). Returns false when there is no such floor. */
  onLevelChange?: (dir: 1 | -1) => boolean;
  selectedIds: string[];
  onSelect: (id: string, additive?: boolean) => void;
  /** How walls show in orbit (walkthrough always shows them in full). */
  wallView?: WallView;
  mode: "orbit" | "walk";
  onModeChange: (m: "orbit" | "walk") => void;
  apiRef: MutableRefObject<SceneAPI | null>;
  presentation?: boolean;
  customItems?: Array<{
    id: string;
    width: number;
    depth: number;
    height: number;
    color: string;
    glbDataUrl: string;
  }>;
  customMaterials?: Array<{
    id: string;
    color: string;
    roughness: number;
    metalness: number;
    price: number;
    imageDataUrl: string;
  }>;
  environment?: Environment;
};

export default function Scene3D(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    current = useRef(props);
  current.current = props;
  const engine = useRef<{
    rebuild: () => void;
    select: () => void;
    mode: () => void;
  } | null>(null);
  useEffect(() => {
    const el = host.current!;
    const scene = new THREE.Scene();
    scene.background = null;
    scene.fog = new THREE.Fog("#d4eaf5", 45, 100);
    // Sky gradient sphere — always surrounds the camera.
    const skyUniforms = {
      uTop:     { value: new THREE.Color("#6bbde8") },
      uHorizon: { value: new THREE.Color("#d4eaf5") },
    };
    const skySphere = new THREE.Mesh(
      new THREE.SphereGeometry(100, 24, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: skyUniforms,
        vertexShader: `
          varying vec3 vDir;
          void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vDir;
          void main() { float t = smoothstep(-0.08, 0.35, vDir.y); gl_FragColor = vec4(mix(uHorizon, uTop, t), 1.0); }
        `,
      }),
    );
    skySphere.renderOrder = -1;
    scene.add(skySphere);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-label", "Interactive 3D space");
    renderer.domElement.dataset.testid = "scene-canvas";
    const camera = new THREE.PerspectiveCamera(37, 1, 0.05, 200);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 2;
    controls.maxDistance = 70;
    controls.enablePan = true;
    const hemi = new THREE.HemisphereLight("#fff6e4", "#9a9b87", 2.1);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight("#fff0d5", 3.5);
    sun.position.set(-3, 13, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -22,
      right: 22,
      top: 22,
      bottom: -22,
      near: 0.5,
      far: 60,
    });
    sun.shadow.normalBias = 0.025;
    sun.shadow.bias = -0.0001;
    sun.shadow.radius = 4;
    scene.add(sun);
    scene.add(sun.target);
    const materials = new Map<string, THREE.MeshStandardMaterial>(),
      geometries = new Map<string, THREE.BufferGeometry>(),
      templates = new Map<string, THREE.Group>(),
      textures: THREE.Texture[] = [];
    const mat = (color: string, roughness = 0.75, metalness = 0) => {
      const key = [color, roughness, metalness].join();
      if (!materials.has(key))
        materials.set(
          key,
          new THREE.MeshStandardMaterial({ color, roughness, metalness }),
        );
      return materials.get(key)!;
    };
    /** See-through twin of a wall finish, for ghost walls. */
    const ghostOf = (m: THREE.Material) => {
      const key = `ghost-${m.uuid}`;
      if (!materials.has(key)) {
        const g = (m as THREE.MeshStandardMaterial).clone();
        g.transparent = true;
        g.opacity = 0.13;
        g.depthWrite = false;
        materials.set(key, g);
      }
      return materials.get(key)!;
    };
    /** Wall meshes of the current build, with which wall owns each triangle. */
    let wallMeshes: {
      mesh: THREE.Mesh;
      d: Design;
      facings: WallFacing[];
      owners: number[];
      bases: number[];
      view: WallView;
      key: string;
    }[] = [];
    /** Re-tag wall triangles solid or ghost for the camera (only on change). */
    function updateGhosts() {
      const eye = { x: camera.position.x, y: camera.position.z },
        target = { x: controls.target.x, y: controls.target.z };
      for (const w of wallMeshes) {
        const ghosts = ghostWalls(w.view, w.d, w.facings, eye, target),
          key = [...ghosts].sort().join();
        if (key === w.key) continue;
        w.key = key;
        const geo = w.mesh.geometry,
          solid = w.mesh.userData.solidCount as number;
        geo.clearGroups();
        w.owners.forEach((owner, t) => {
          const index = w.bases[t] + (ghosts.has(w.d.walls[owner].id) ? solid : 0),
            last = geo.groups.at(-1);
          if (last && last.materialIndex === index) last.count += 3;
          else geo.addGroup(t * 3, 3, index);
        });
      }
    }
    /** The same finish in another colour (cached). */
    const repaint = (m: THREE.MeshStandardMaterial, color: string) => {
      const key = `repaint-${m.uuid}-${color}`;
      if (!materials.has(key)) {
        const copy = m.clone();
        copy.color.set(color);
        materials.set(key, copy);
      }
      return materials.get(key)!;
    };
    const geom = (key: string, create: () => THREE.BufferGeometry) => {
      if (!geometries.has(key)) geometries.set(key, create());
      return geometries.get(key)!;
    };
    const box = (
      g: THREE.Object3D,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      m: THREE.Material,
      round = 0,
    ) => {
      const geo = round
        ? geom(
            `round-${w}-${h}-${d}-${round}`,
            () => new RoundedBoxGeometry(w, h, d, 2, round),
          )
        : geom("box", () => new THREE.BoxGeometry(1, 1, 1));
      const mesh = new THREE.Mesh(geo, m);
      if (!round) mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    const cyl = (
      g: THREE.Object3D,
      r1: number,
      r2: number,
      h: number,
      x: number,
      y: number,
      z: number,
      m: THREE.Material,
    ) => {
      const mesh = new THREE.Mesh(
        geom(
          `cyl-${r1}-${r2}-${h}`,
          () => new THREE.CylinderGeometry(r1, r2, h, 24),
        ),
        m,
      );
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    const ball = (
      g: THREE.Object3D,
      r: number,
      x: number,
      y: number,
      z: number,
      m: THREE.Material,
    ) => {
      const mesh = new THREE.Mesh(
        geom("sphere", () => new THREE.SphereGeometry(1, 12, 8)),
        m,
      );
      mesh.scale.setScalar(r);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      g.add(mesh);
      return mesh;
    };
    function surface(id: string) {
      const key = `finish-${id}`;
      if (materials.has(key)) return materials.get(key)!;
      const custom = current.current.customMaterials?.find((m) => m.id === id);
      if (custom) {
        const m = new THREE.MeshStandardMaterial({
          color: custom.color,
          roughness: custom.roughness,
          metalness: custom.metalness,
        });
        if (custom.imageDataUrl) {
          const img = new Image();
          img.src = custom.imageDataUrl;
          const tex = new THREE.Texture(img);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(0.5, 0.5);
          tex.anisotropy = 4;
          img.onload = () => {
            tex.needsUpdate = true;
          };
          textures.push(tex);
          m.map = tex;
        }
        materials.set(key, m);
        return m;
      }
      const spec = MATERIALS.find((m) => m.id === id) || MATERIALS[3];
      const m = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: spec.roughness,
        metalness: spec.metalness,
      });
      if (spec.pattern !== "plain") {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = spec.color;
        ctx.fillRect(0, 0, 256, 256);
        let seed = 72;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        if (spec.pattern === "terrazzo") {
          for (let i = 0; i < 1200; i++) {
            ctx.fillStyle = ["#bab09b", "#eee9dc", "#c4baa6", "#9e9d86"][i % 4];
            const x = rand() * 256,
              y = rand() * 256,
              s = rand() * 2.4 + 0.3;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + s, y + 0.2);
            ctx.lineTo(x + s * 0.7, y + s);
            ctx.lineTo(x - 0.4, y + s * 0.6);
            ctx.fill();
          }
        }
        if (spec.pattern === "wood") {
          for (let i = 0; i < 8; i++) {
            ctx.fillStyle = `rgba(${i % 2 ? 60 : 255},${i % 2 ? 40 : 240},${i % 2 ? 20 : 210},.07)`;
            ctx.fillRect(i * 32, 0, 31, 256);
            ctx.fillStyle = "#9e7c58";
            ctx.fillRect(i * 32, 0, 1, 256);
            ctx.fillRect(i * 32, i % 2 ? 120 : 0, 32, 1);
          }
          for (let i = 0; i < 700; i++) {
            ctx.strokeStyle = `rgba(90,60,30,${rand() * 0.09})`;
            ctx.beginPath();
            const x = rand() * 256,
              y = rand() * 256;
            ctx.moveTo(x, y);
            ctx.lineTo(x + 0.3, y + rand() * 70);
            ctx.stroke();
          }
        }
        if (spec.pattern === "tile") {
          ctx.strokeStyle = "#b8b09e";
          ctx.lineWidth = 1.4;
          ctx.strokeRect(0, 0, 256, 256);
          for (let i = 0; i < 5000; i++) {
            ctx.fillStyle = `rgba(80,70,50,${rand() * 0.04})`;
            ctx.fillRect(rand() * 256, rand() * 256, 1, 1);
          }
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(
          spec.pattern === "wood" ? 0.5 : 1,
          spec.pattern === "wood" ? 0.5 : 1,
        );
        tex.anisotropy = 4;
        textures.push(tex);
        m.map = tex;
      }
      materials.set(key, m);
      return m;
    }
    const oak = mat("#b9956b"),
      dark = mat("#3e4239", 0.45, 0.45),
      fabric = mat("#9a9e7e", 0.97),
      stone = mat("#e2dcca"),
      brass = mat("#b39a62", 0.33, 0.65);
    function pot(
      g: THREE.Object3D,
      x: number,
      y: number,
      z: number,
      scale = 1,
    ) {
      const sub = new THREE.Group();
      sub.position.set(x, y, z);
      sub.scale.setScalar(scale);
      cyl(sub, 0.17, 0.125, 0.3, 0, 0.15, 0, mat("#b77f60"));
      cyl(sub, 0.15, 0.15, 0.018, 0, 0.305, 0, mat("#4a4737"));
      cyl(sub, 0.018, 0.025, 0.85, 0, 0.7, 0, mat("#777250"));
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4,
          r = 0.16 + (i % 3) * 0.04,
          h = 0.5 + i * 0.045;
        const leaf = ball(
          sub,
          0.15,
          Math.cos(a) * r,
          h,
          Math.sin(a) * r,
          mat(i % 2 ? "#6e8058" : "#4f684c"),
        );
        leaf.scale.set(0.13, 0.045, 0.25);
        leaf.rotation.set(0.3, a, Math.sin(i) * 0.6);
      }
      g.add(sub);
    }
    /** The part an item's colour applies to: the one in the catalog
     * colour (upholstery, paint, body), else the largest part. */
    const mains = new Map<string, THREE.Object3D>();
    function mainPart(id: string) {
      if (mains.has(id)) return mains.get(id)!;
      const c = CATALOG.find((c) => c.id === id)!,
        parts = template(id).children as THREE.Mesh[],
        hex = c.color.slice(1).toLowerCase(),
        size = (p: THREE.Mesh) => {
          p.geometry.computeBoundingBox();
          const s = p.geometry.boundingBox!.getSize(new THREE.Vector3());
          return s.x * s.y + s.y * s.z + s.x * s.z;
        },
        byColour = parts.filter((p) => (p.material as THREE.MeshStandardMaterial).color.getHexString() === hex),
        pick = (byColour.length ? byColour : parts).reduce((a, b) => (size(b) > size(a) ? b : a));
      mains.set(id, pick);
      return pick;
    }
    function template(id: string) {
      if (templates.has(id)) return templates.get(id)!;
      const g = new THREE.Group(),
        c = CATALOG.find((c) => c.id === id)!,
        m = mat(c.color),
        { width: w, depth: d, height: h } = c;
      if (id === "bistro") {
        cyl(g, w / 2, w / 2, 0.055, 0, h - 0.027, 0, oak);
        cyl(g, 0.038, 0.048, h - 0.08, 0, (h - 0.08) / 2, 0, dark);
        cyl(g, 0.26, 0.28, 0.035, 0, 0.02, 0, dark);
        cyl(g, 0.08, 0.07, 0.1, 0.13, h + 0.05, 0.05, mat("#eae2cc"));
        cyl(g, 0.068, 0.068, 0.003, 0.13, h + 0.102, 0.05, mat("#4f3828"));
        cyl(g, 0.035, 0.045, 0.1, -0.13, h + 0.05, -0.06, stone);
        const stem = box(g, 0.006, 0.14, 0.006, -0.13, h + 0.17, -0.06, fabric);
        stem.rotation.z = 0.2;
        ball(g, 0.045, -0.11, h + 0.22, -0.06, fabric);
      } else if (["chair", "lounge"].includes(id)) {
        const lounge = id === "lounge",
          seatH = lounge ? 0.38 : 0.44;
        box(g, w * 0.9, 0.1, d * 0.83, 0, seatH, 0, m, 0.055);
        box(
          g,
          w * 0.9,
          h - seatH - 0.1,
          0.08,
          0,
          (h + seatH + 0.1) / 2,
          -d * 0.4,
          m,
          0.035,
        );
        for (const x of [-1, 1])
          for (const z of [-1, 1]) {
            const leg = box(
              g,
              0.035,
              seatH,
              0.035,
              x * w * 0.34,
              seatH / 2,
              z * d * 0.31,
              oak,
            );
            leg.rotation.z = -x * 0.055;
          }
        if (lounge)
          for (const x of [-1, 1])
            box(
              g,
              0.07,
              0.08,
              d * 0.88,
              x * w * 0.45,
              seatH + 0.16,
              0,
              oak,
              0.025,
            );
      } else if (id === "banquette") {
        box(g, w, 0.17, d, 0, 0.15, 0, dark);
        box(g, w, 0.19, d * 0.9, 0, 0.44, 0.02, m, 0.035);
        box(g, w, 0.58, 0.17, 0, 0.74, -d * 0.39, m, 0.04);
        for (let x = -w / 2 + 0.15; x < w / 2; x += 0.18)
          box(
            g,
            0.016,
            0.52,
            0.016,
            x,
            0.74,
            -d * 0.285,
            mat("#666f53"),
            0.007,
          );
        for (const x of [-1, 1])
          box(g, 0.12, 0.4, d, x * (w / 2 - 0.06), 0.5, 0, m, 0.03);
      } else if (id === "stool") {
        cyl(g, 0.21, 0.21, 0.075, 0, h - 0.04, 0, oak);
        for (const x of [-1, 1])
          for (const z of [-1, 1])
            box(
              g,
              0.024,
              h - 0.07,
              0.024,
              x * 0.13,
              (h - 0.07) / 2,
              z * 0.13,
              dark,
            );
        box(g, 0.29, 0.02, 0.02, 0, 0.25, 0.14, dark);
      } else if (id === "counter") {
        box(g, w - 0.1, h - 0.08, d - 0.08, 0, (h - 0.08) / 2, 0, m);
        box(g, w + 0.03, 0.075, d + 0.04, 0, h - 0.035, 0, stone, 0.018);
        box(g, w - 0.12, 0.1, d - 0.06, 0, 0.05, 0, dark);
        for (let x = -w / 2 + 0.06; x < w / 2; x += 0.085)
          box(g, 0.04, h - 0.19, 0.025, x, h / 2, d / 2 - 0.026, oak, 0.008);
        box(g, 0.56, 0.36, 0.34, -0.7, h + 0.18, -0.05, dark, 0.025);
        box(g, 0.5, 0.05, 0.43, -0.7, h + 0.04, 0.01, brass);
        for (const x of [-0.8, -0.6])
          cyl(g, 0.05, 0.035, 0.08, x, h + 0.1, 0.18, stone);
        box(g, 0.26, 0.022, 0.22, 0.75, h + 0.02, 0, mat("#626953"));
        pot(g, 1.2, h, 0, 0.3);
      } else if (id === "communal" || id === "bench") {
        box(g, w, 0.07, d, 0, h - 0.035, 0, oak, 0.025);
        for (const x of [-1, 1])
          box(g, 0.1, h - 0.07, d * 0.7, x * w * 0.34, (h - 0.07) / 2, 0, oak);
        if (id === "communal") pot(g, 0, h, 0, 0.35);
      } else if (id === "shelf") {
        for (const x of [-1, 1])
          box(g, 0.05, h, d, x * (w / 2 - 0.025), h / 2, 0, dark);
        for (let i = 0; i < 5; i++) {
          const y = 0.12 + i * 0.46;
          box(g, w, 0.045, d, 0, y, 0, oak);
          for (let j = 0; j < 4; j++) {
            const x = -w * 0.35 + j * w * 0.23;
            if ((i + j) % 3 === 0) {
              for (let k = 0; k < 3; k++)
                box(
                  g,
                  0.045,
                  0.23 + k * 0.015,
                  0.18,
                  x + k * 0.05,
                  y + 0.14,
                  0,
                  mat(["#898a71", "#c0ad91", "#e3d7bc"][k]),
                );
            } else if ((i + j) % 3 === 1)
              cyl(g, 0.08, 0.065, 0.16, x, y + 0.1, 0, stone);
            else if (i > 1) pot(g, x, y + 0.025, 0, 0.2);
          }
        }
      } else if (id === "rack") {
        box(g, w, 0.06, d, 0, 0.035, 0, oak, 0.025);
        for (const x of [-1, 1])
          box(g, 0.028, h, 0.028, x * w * 0.46, h / 2, 0, dark);
        box(g, w, 0.028, 0.028, 0, h - 0.03, 0, dark);
        for (let i = 0; i < 6; i++) {
          const x = -0.4 + i * 0.16;
          box(
            g,
            0.12,
            0.6,
            0.25,
            x,
            h - 0.42,
            0,
            mat(["#ded6c6", "#989d87", "#bd947a"][i % 3]),
            0.018,
          );
        }
      } else if (id === "partition") {
        for (let x = -w / 2; x <= w / 2; x += 0.115)
          box(g, 0.045, h, 0.09, x, h / 2, 0, oak);
        box(g, w + 0.1, 0.06, 0.36, 0, 0.03, 0, dark);
      } else if (OFFICE_IDS.has(id)) {
        const white = mat("#ecebe6", 0.55),
          steel = mat("#cfd2cc", 0.35, 0.5),
          screenMat = mat("#15181a", 0.2, 0.3);
        /** Desk top at 0.74 with a monitor facing the user at +z side. */
        const workplace = (zSign: 1 | -1, cx = 0, dw = w, dd = d) => {
          box(g, dw, 0.03, dd, cx, 0.725, 0, white, 0.005);
          for (const x of [-1, 1]) box(g, 0.04, 0.71, dd - 0.1, cx + x * (dw / 2 - 0.05), 0.355, 0, dark);
          // Drawer pedestal on the right of the user.
          box(g, 0.4, 0.6, 0.5, cx + zSign * (dw / 2 - 0.3), 0.32, zSign * (dd / 2 - 0.3), steel, 0.01);
          box(g, 0.24, 0.015, 0.2, cx, 0.75, -zSign * (dd / 2 - 0.22), dark); // monitor foot
          box(g, 0.04, 0.3, 0.04, cx, 0.9, -zSign * (dd / 2 - 0.24), dark);
          const scr = box(g, 0.62, 0.37, 0.03, cx, 1.1, -zSign * (dd / 2 - 0.25), dark);
          scr.rotation.y = zSign > 0 ? 0 : Math.PI;
          box(g, 0.6, 0.35, 0.004, cx, 1.1, -zSign * (dd / 2 - 0.25) + zSign * 0.017, screenMat);
          box(g, 0.44, 0.015, 0.15, cx, 0.75, zSign * 0.05, mat("#d7dad6", 0.4)); // keyboard
        };
        if (id === "officeDesk") workplace(1);
        else if (id === "benchDesk") {
          // Two workplaces back to back with a divider down the middle.
          for (const z of [1, -1] as const) {
            const sub = new THREE.Group();
            sub.position.z = (z * d) / 4;
            box(sub, w, 0.03, d / 2, 0, 0.725, 0, white, 0.005);
            box(sub, 0.4, 0.6, 0.45, w / 2 - 0.3, 0.32, z * (d / 4 - 0.25), steel, 0.01);
            box(sub, 0.04, 0.3, 0.04, 0, 0.9, -z * (d / 4 - 0.2), dark);
            box(sub, 0.62, 0.37, 0.03, 0, 1.1, -z * (d / 4 - 0.2), dark);
            box(sub, 0.6, 0.35, 0.004, 0, 1.1, -z * (d / 4 - 0.2) + z * 0.017, screenMat);
            box(sub, 0.44, 0.015, 0.15, 0, 0.75, z * 0.05, mat("#d7dad6", 0.4));
            g.add(sub);
          }
          for (const x of [-1, 1]) box(g, 0.05, 0.71, d - 0.1, x * (w / 2 - 0.05), 0.355, 0, dark);
          box(g, w, 0.45, 0.03, 0, 0.965, 0, mat("#8e9c78", 0.95)); // fabric divider
        } else if (id === "meetingTable") {
          box(g, w, 0.04, d, 0, h - 0.02, 0, oak, 0.2);
          for (const x of [-1, 1]) {
            box(g, 0.08, h - 0.04, d * 0.5, x * (w / 2 - 0.45), (h - 0.04) / 2, 0, dark);
            box(g, 0.6, 0.04, d * 0.6, x * (w / 2 - 0.45), 0.02, 0, dark);
          }
          box(g, 0.3, 0.01, 0.12, 0, h + 0.005, 0, dark); // cable box
        } else if (id === "officeChair") {
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            box(g, 0.03, 0.03, w / 2 - 0.02, Math.sin(a) * (w / 4), 0.06, Math.cos(a) * (w / 4), dark).rotation.y = a;
            ball(g, 0.025, Math.sin(a) * (w / 2 - 0.04), 0.025, Math.cos(a) * (w / 2 - 0.04), dark);
          }
          cyl(g, 0.025, 0.025, 0.36, 0, 0.25, 0, steel);
          box(g, w - 0.14, 0.08, d - 0.14, 0, 0.48, 0.02, m, 0.035);
          box(g, w - 0.16, h - 0.62, 0.04, 0, (h + 0.62) / 2, -d / 2 + 0.1, mat("#2c2f2b", 0.9), 0.02); // mesh back
          for (const x of [-1, 1]) {
            box(g, 0.03, 0.2, 0.03, x * (w / 2 - 0.08), 0.6, 0, dark);
            box(g, 0.06, 0.025, 0.24, x * (w / 2 - 0.08), 0.71, 0.02, dark, 0.01);
          }
        } else if (id === "fileCabinet") {
          box(g, w, h, d, 0, h / 2, 0, steel, 0.01);
          for (let i = 0; i < 4; i++) {
            const y = 0.04 + (h - 0.08) * ((i + 0.5) / 4);
            box(g, w - 0.03, (h - 0.08) / 4 - 0.02, 0.01, 0, y, d / 2 + 0.002, mat("#d9dcd6", 0.35, 0.5));
            box(g, 0.12, 0.02, 0.02, 0, y + 0.08, d / 2 + 0.015, dark);
          }
        } else if (id === "storageCabinet") {
          box(g, w, h, d, 0, h / 2, 0, white, 0.01);
          box(g, 0.004, h - 0.04, 0.01, 0, h / 2, d / 2 + 0.002, dark);
          for (const x of [-1, 1]) box(g, 0.02, 0.25, 0.025, x * 0.05, h / 2, d / 2 + 0.014, dark);
        } else if (id === "whiteboard") {
          const bottom = c.mount!,
            bh = h - bottom;
          box(g, w, bh, d, 0, bottom + bh / 2, 0, mat("#cfd2cc", 0.35, 0.5));
          box(g, w - 0.04, bh - 0.04, 0.006, 0, bottom + bh / 2, d / 2, mat("#fbfbf8", 0.25));
          box(g, w * 0.4, 0.025, 0.06, 0, bottom + 0.02, d / 2 + 0.03, mat("#cfd2cc", 0.35, 0.5)); // pen tray
          for (const [x, y, col] of [[-0.5, 0.6, "#2f7fa8"], [-0.2, 0.45, "#b5562f"], [0.3, 0.7, "#3e4239"]] as const)
            box(g, 0.32, 0.012, 0.002, x, bottom + y, d / 2 + 0.004, mat(col, 0.6));
        }
      } else if (BALCONY_IDS.has(id)) {
        const steel = mat("#9aa09a", 0.35, 0.55);
        if (id === "balconySlab") {
          // The top is the floor level; the slab hangs below it, with a
          // drip edge and a slightly darker underside.
          const t = 0.18;
          box(g, w, t, d, 0, h - t / 2, 0, mat(c.color, 0.85), 0.01);
          box(g, w - 0.02, 0.01, d - 0.02, 0, h + 0.002, 0, mat("#cfc9bb", 0.7)); // tiles
          box(g, w + 0.03, 0.03, 0.03, 0, h - t + 0.01, d / 2, mat("#c2bdb0", 0.9));
        } else if (id === "glassRailing") {
          const glass = mat(c.color, 0.06, 0.1);
          glass.transparent = true;
          glass.opacity = 0.32;
          glass.depthWrite = false;
          const n = Math.max(1, Math.round(w / 1.0));
          for (let i = 0; i < n; i++) {
            const pw = w / n;
            box(g, pw - 0.02, h - 0.12, 0.012, -w / 2 + pw * (i + 0.5), (h - 0.12) / 2 + 0.06, 0, glass);
            for (const s2 of [-1, 1]) box(g, 0.05, 0.04, 0.03, -w / 2 + pw * (i + 0.5) + s2 * (pw / 2 - 0.12), 0.1, 0, steel); // clamps
          }
          box(g, w, 0.04, 0.05, 0, 0.03, 0, steel); // base channel
          cyl(g, 0.022, 0.022, w, 0, h - 0.02, 0, steel).rotation.z = Math.PI / 2; // handrail
        } else if (id === "steelRailing") {
          const bar = mat(c.color, 0.45, 0.4),
            n = Math.max(2, Math.round(w / 0.11));
          box(g, w, 0.04, d, 0, h - 0.02, 0, bar);
          box(g, w, 0.03, d * 0.7, 0, 0.08, 0, bar);
          for (let i = 0; i <= n; i++) box(g, 0.016, h - 0.1, 0.016, -w / 2 + (w * i) / n, (h - 0.1) / 2 + 0.06, 0, bar);
          for (const x of [-1, 1]) box(g, 0.05, h, 0.05, x * (w / 2 - 0.025), h / 2, 0, bar);
        }
      } else if (GARAGE_IDS.has(id) || LAUNDRY_IDS.has(id)) {
        const steel = mat("#9aa09a", 0.4, 0.5),
          white = mat("#f2f2ee", 0.35),
          glass = mat("#1d2730", 0.08, 0.2),
          chrome = mat("#d7dad6", 0.2, 0.7),
          black = mat("#1f2120", 0.8);
        /** A round rod from p to q (frames, legs, handles). */
        const rod = (p: [number, number, number], q: [number, number, number], r: number, mm: THREE.Material) => {
          const a = new THREE.Vector3(...p),
            b = new THREE.Vector3(...q),
            mesh = new THREE.Mesh(geom(`rod-${r}-${a.distanceTo(b).toFixed(3)}`, () => new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10)), mm);
          mesh.position.copy(a).add(b).multiplyScalar(0.5);
          mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
          mesh.castShadow = true;
          g.add(mesh);
          return mesh;
        };
        /** A side profile (z along the length, y up) extruded across x. */
        const profile = (key: string, pts: [number, number][], width: number, mm: THREE.Material, bevel = 0, curve: [number, number][] = []) => {
          const geo = geom(key, () => {
            const shape = new THREE.Shape();
            pts.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
            // A smooth outline (roof, bonnet) through the given points.
            if (curve.length) shape.splineThru(curve.map(([z, y]) => new THREE.Vector2(z, y)));
            let e: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, {
              depth: width - bevel * 2,
              bevelEnabled: bevel > 0,
              bevelSize: bevel,
              bevelThickness: bevel,
              bevelSegments: 4,
              curveSegments: 18,
            });
            e.translate(0, 0, -(width - bevel * 2) / 2);
            e.rotateY(-Math.PI / 2); // shape x -> world z, extrusion -> world x
            // Smooth shading over gentle curves, crisp edges at sharp ones.
            if (curve.length) e = toCreasedNormals(e, 0.5);
            return e;
          });
          const mesh = new THREE.Mesh(geo, mm);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          g.add(mesh);
          return mesh;
        };
        if (id === "car") {
          // Body: one silhouette with arches over the wheels.
          const paint = mat(c.color, 0.3, 0.35),
            L = d / 2,
            rearW = -L * 0.63,
            frontW = L * 0.62,
            arch = (cz: number): [number, number][] =>
              Array.from({ length: 13 }, (_, i) => {
                const a = Math.PI - (i / 12) * Math.PI;
                return [cz + Math.cos(a) * 0.42, 0.34 + Math.sin(a) * 0.42];
              });
          const bevel = 0.06,
            start: [number, number] = [L - 0.08, 0.3],
            roof: [number, number][] = [
              [L + 0.0, 0.42],
              [L + 0.01, 0.64],
              [L - 0.12, 0.79],
              [L * 0.62, 0.89],
              [L * 0.36, 0.96], // 5: windscreen base
              [L * 0.17, 1.2],
              [0.0, 1.36], // 7: windscreen top
              [-L * 0.2, 1.4],
              [-L * 0.44, 1.37], // 9: rear window top
              [-L * 0.62, 1.18],
              [-L * 0.77, 1.0], // 11: rear window base
              [-L + 0.14, 0.95],
              [-L - 0.01, 0.8],
              [-L, 0.5],
              [-L + 0.06, 0.3],
            ];
          profile("car-body", [[-L + 0.06, 0.3], ...arch(rearW), ...arch(frontW), start], w - 0.04, paint, bevel, roof);
          // Windscreen and rear window: thin shells that follow the roof
          // curve just outside the body's skin (the bevel pushes it out).
          const line = new THREE.SplineCurve([start, ...roof].map(([z, y]) => new THREE.Vector2(z, y))),
            shell = (key: string, from: number, to: number) => {
              const at = (t: number, off: number): [number, number] => {
                  const p = line.getPoint(t / 15),
                    tan = line.getTangent(t / 15);
                  return [p.x + tan.y * off, p.y - tan.x * off];
                },
                ts = Array.from({ length: 13 }, (_, i) => from + ((to - from) * i) / 12);
              profile(key, [...ts.map((t) => at(t, bevel + 0.008)), ...[...ts].reverse().map((t) => at(t, bevel - 0.03))], w * 0.8, glass);
            };
          shell("car-windscreen", 5.15, 6.85);
          shell("car-rear-window", 9.2, 10.8);
          // Side windows: glass slightly proud of both body sides.
          profile("car-glass", [[L * 0.33, 1.02], [L * 0.15, 1.24], [0.0, 1.37], [-L * 0.2, 1.41], [-L * 0.43, 1.38], [-L * 0.6, 1.2], [-L * 0.73, 1.04]], w - 0.02, glass);
          box(g, 0.012, 0.36, 0.09, w / 2 - 0.005, 1.19, -0.42, paint); // B-pillars
          box(g, 0.012, 0.36, 0.09, -w / 2 + 0.005, 1.19, -0.42, paint);
          // Wheels: tyre, alloy rim, hub.
          for (const z of [rearW, frontW])
            for (const sx of [-1, 1]) {
              const x = sx * (w / 2 - 0.14);
              cyl(g, 0.34, 0.34, 0.22, x, 0.34, z, black).rotation.z = Math.PI / 2;
              cyl(g, 0.21, 0.21, 0.226, x, 0.34, z, chrome).rotation.z = Math.PI / 2;
              cyl(g, 0.06, 0.06, 0.232, x, 0.34, z, steel).rotation.z = Math.PI / 2;
            }
          // Lights, grille, plates, mirrors, handles.
          for (const sx of [-1, 1]) {
            box(g, 0.36, 0.08, 0.05, sx * (w / 2 - 0.3), 0.7, L + bevel - 0.01, mat("#f6f3e8", 0.15), 0.02);
            box(g, 0.34, 0.08, 0.05, sx * (w / 2 - 0.28), 0.84, -L - bevel + 0.01, mat("#b3262a", 0.3), 0.02);
            box(g, 0.08, 0.07, 0.16, sx * (w / 2 + 0.05), 1.05, L * 0.3, paint, 0.02);
            for (const z of [0.2, -0.75]) box(g, 0.02, 0.025, 0.14, sx * (w / 2 + 0.002), 0.95, z, chrome);
          }
          box(g, w * 0.46, 0.12, 0.04, 0, 0.55, L + bevel, black, 0.02);
          box(g, 0.5, 0.11, 0.02, 0, 0.4, L + bevel + 0.01, mat("#f4f4f0", 0.5));
          box(g, 0.5, 0.11, 0.02, 0, 0.62, -L - bevel - 0.01, mat("#f4f4f0", 0.5));
        } else if (id === "bicycle") {
          const frame = mat(c.color, 0.35, 0.4),
            r = 0.34,
            zb = -d / 2 + r + 0.03,
            zf = d / 2 - r - 0.03;
          for (const z of [zb, zf]) {
            const tyre = new THREE.Mesh(geom("bike-tyre", () => new THREE.TorusGeometry(r, 0.022, 8, 32)), black);
            tyre.position.set(0, r + 0.02, z);
            tyre.rotation.y = Math.PI / 2;
            tyre.castShadow = true;
            g.add(tyre);
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * Math.PI;
              rod([0, r + 0.02 + Math.sin(a) * r, z + Math.cos(a) * r], [0, r + 0.02 - Math.sin(a) * r, z - Math.cos(a) * r], 0.004, chrome);
            }
          }
          const hub = (z: number): [number, number, number] => [0, r + 0.02, z],
            crank: [number, number, number] = [0, r, -0.05],
            seat: [number, number, number] = [0, 0.86, zb + 0.22],
            head: [number, number, number] = [0, 0.84, zf - 0.2];
          rod(hub(zb), crank, 0.016, frame);
          rod(hub(zb), seat, 0.016, frame);
          rod(crank, seat, 0.02, frame);
          rod(crank, head, 0.022, frame);
          rod(seat, head, 0.02, frame);
          rod(head, hub(zf), 0.018, frame);
          rod(head, [0, 1.0, zf - 0.24], 0.016, frame);
          rod([-0.26, 1.0, zf - 0.26], [0.26, 1.0, zf - 0.26], 0.014, chrome);
          rod(seat, [0, 0.95, zb + 0.18], 0.012, chrome);
          box(g, 0.14, 0.05, 0.26, 0, 0.98, zb + 0.17, black, 0.02);
          cyl(g, 0.09, 0.09, 0.02, 0.03, r, -0.05, chrome).rotation.z = Math.PI / 2;
        } else if (id === "workbench") {
          box(g, w, 0.05, d, 0, h - 0.025, 0, oak, 0.01);
          for (const x of [-1, 1])
            for (const z of [-1, 1]) box(g, 0.05, h - 0.05, 0.05, x * (w / 2 - 0.06), (h - 0.05) / 2, z * (d / 2 - 0.06), steel);
          box(g, w - 0.1, 0.025, d - 0.1, 0, 0.18, 0, oak);
          box(g, 0.5, 0.18, 0.4, -w / 2 + 0.45, 0.28, 0, mat("#b3392f", 0.45, 0.3), 0.01); // toolbox below
          // Vice on the front corner, and a few tools on top.
          box(g, 0.16, 0.12, 0.2, w / 2 - 0.2, h + 0.06, d / 2 - 0.08, mat("#3e5a6e", 0.4, 0.5), 0.01);
          rod([w / 2 - 0.2, h + 0.06, d / 2 + 0.02], [w / 2 - 0.2, h + 0.06, d / 2 + 0.14], 0.01, chrome);
          box(g, 0.3, 0.03, 0.05, -0.1, h + 0.015, 0.05, mat("#c9a14a", 0.5)).rotation.y = 0.4; // hammer
          box(g, 0.22, 0.04, 0.12, 0.3, h + 0.02, -0.1, mat("#d8a82e", 0.45)); // drill case
        } else if (id === "toolWall") {
          const bottom = c.mount!,
            bh = h - bottom;
          box(g, w, bh, d * 0.5, 0, bottom + bh / 2, -d / 4, mat(c.color, 0.85));
          for (let i = 0; i < 12; i++)
            for (let j = 0; j < 8; j++)
              cyl(g, 0.006, 0.006, 0.004, -w / 2 + (i + 0.5) * (w / 12), bottom + (j + 0.5) * (bh / 8), 0.002, mat("#8f8672")).rotation.x = Math.PI / 2;
          const toolCols = ["#b3392f", "#3e5a6e", "#d8a82e", "#3e4239"];
          for (let i = 0; i < 7; i++) {
            const x = -w / 2 + 0.18 + i * ((w - 0.36) / 6),
              len = 0.18 + (i % 3) * 0.08;
            box(g, 0.03, len, 0.02, x, bottom + bh * 0.62, 0.02, steel);
            box(g, 0.045, 0.1, 0.03, x, bottom + bh * 0.62 + len / 2 + 0.04, 0.02, mat(toolCols[i % 4], 0.5));
          }
          box(g, w * 0.8, 0.02, 0.12, 0, bottom + bh * 0.25, 0.06, steel); // small shelf
          for (let i = 0; i < 4; i++) cyl(g, 0.04, 0.04, 0.09, -w * 0.3 + i * w * 0.2, bottom + bh * 0.25 + 0.055, 0.06, mat(toolCols[i], 0.6));
        } else if (id === "garageShelf") {
          for (const x of [-1, 1])
            for (const z of [-1, 1]) box(g, 0.035, h, 0.035, x * (w / 2 - 0.02), h / 2, z * (d / 2 - 0.02), steel);
          const boxCols = ["#d9cdb3", "#7f8fa0", "#d9cdb3", "#b3392f", "#e9e6dc"];
          for (let k = 0; k < 4; k++) {
            const y = 0.12 + k * ((h - 0.14) / 3);
            box(g, w, 0.02, d, 0, y, 0, steel);
            if (k < 3)
              for (let i = 0; i < 3; i++)
                box(g, w / 3 - 0.06, 0.28, d - 0.1, -w / 3 + i * (w / 3), y + 0.15, 0, mat(boxCols[(k + i) % 5], 0.7), 0.02);
          }
        } else if (id === "toolChest") {
          const red = mat(c.color, 0.4, 0.3);
          box(g, w, h - 0.1, d, 0, 0.1 + (h - 0.1) / 2, 0, red, 0.012);
          for (let i = 0; i < 7; i++) {
            const y = 0.14 + i * ((h - 0.2) / 7);
            box(g, w - 0.06, (h - 0.2) / 7 - 0.02, 0.01, 0, y + (h - 0.2) / 14, d / 2 + 0.003, red);
            box(g, w * 0.6, 0.015, 0.02, 0, y + (h - 0.2) / 7 - 0.03, d / 2 + 0.015, chrome);
          }
          for (const x of [-1, 1])
            for (const z of [-1, 1]) cyl(g, 0.045, 0.045, 0.04, x * (w / 2 - 0.08), 0.05, z * (d / 2 - 0.08), black).rotation.z = Math.PI / 2;
          box(g, w + 0.02, 0.02, d + 0.02, 0, h, 0, black);
        } else if (id === "washer" || id === "dryer" || id === "washerDryer") {
          /** One front-loading appliance with its base at y. */
          const unit = (y: number, uh: number, isDryer: boolean) => {
            box(g, w, uh - 0.005, d, 0, y + uh / 2, 0, white, 0.015);
            box(g, w - 0.02, 0.09, 0.01, 0, y + uh - 0.07, d / 2 + 0.002, mat("#e3e4df", 0.3)); // control strip
            cyl(g, 0.03, 0.03, 0.03, w / 2 - 0.1, y + uh - 0.07, d / 2 + 0.015, chrome).rotation.x = Math.PI / 2;
            box(g, 0.12, 0.035, 0.005, -w / 2 + 0.15, y + uh - 0.07, d / 2 + 0.008, glass); // display
            const cy = y + uh * 0.44,
              ring = new THREE.Mesh(geom("door-ring", () => new THREE.TorusGeometry(0.19, 0.03, 10, 32)), chrome);
            ring.position.set(0, cy, d / 2 + 0.02);
            ring.castShadow = true;
            g.add(ring);
            cyl(g, 0.17, 0.17, 0.02, 0, cy, d / 2 + 0.012, isDryer ? mat("#3a4048", 0.15, 0.2) : glass).rotation.x = Math.PI / 2;
            if (!isDryer) cyl(g, 0.12, 0.12, 0.01, 0, cy - 0.02, d / 2 - 0.0, mat("#c8ced3", 0.6)).rotation.x = Math.PI / 2; // drum
          };
          if (id === "washerDryer") {
            unit(0, h / 2, false);
            unit(h / 2, h / 2, true);
            box(g, w + 0.004, 0.02, d + 0.004, 0, h / 2, 0, mat("#d9dbd6", 0.4));
          } else unit(0, h, id === "dryer");
        } else if (id === "utilitySink") {
          box(g, w, h - 0.24, d, 0, (h - 0.24) / 2, 0, mat(c.color, 0.5), 0.01);
          box(g, 0.004, h - 0.32, 0.01, 0, (h - 0.24) / 2, d / 2 + 0.002, mat("#c9c4b6"));
          // Deep basin: an open box with 4 cm walls on the cabinet.
          const ceramic = mat("#f4f4f0", 0.25),
            bh = 0.24;
          box(g, w, 0.02, d, 0, h - bh + 0.01, 0, mat("#cfd3d1", 0.3, 0.2));
          for (const x of [-1, 1]) box(g, 0.04, bh, d, x * (w / 2 - 0.02), h - bh / 2, 0, ceramic, 0.01);
          for (const z of [-1, 1]) box(g, w, bh, 0.04, 0, h - bh / 2, z * (d / 2 - 0.02), ceramic, 0.01);
          cyl(g, 0.025, 0.025, 0.004, 0, h - bh + 0.022, 0, chrome); // drain
          rod([0, h, -d / 2 + 0.05], [0, h + 0.3, -d / 2 + 0.05], 0.015, chrome);
          rod([0, h + 0.3, -d / 2 + 0.05], [0, h + 0.3, -d / 2 + 0.2], 0.013, chrome);
          box(g, 0.08, 0.02, 0.02, 0, h + 0.06, -d / 2 + 0.05, chrome);
        } else if (id === "ironingBoard") {
          // Flat board: square end at -x, rounded nose at +x, seen from above.
          const top = h - 0.02,
            half = (x: number) =>
              x <= -w * 0.1 ? d / 2 : (d / 2) * Math.sqrt(Math.max(0, 1 - ((x + w * 0.1) / (w * 0.6)) ** 2)),
            xs = Array.from({ length: 25 }, (_, i) => -w / 2 + (i / 24) * w),
            board = new THREE.Mesh(
              geom("ironing-board", () => {
                const shape = new THREE.Shape();
                xs.forEach((x, i) => (i ? shape.lineTo(x, half(x)) : shape.moveTo(x, half(x))));
                [...xs].reverse().forEach((x) => shape.lineTo(x, -half(x)));
                return new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false }).rotateX(-Math.PI / 2);
              }),
              mat(c.color, 0.95),
            );
          board.position.y = top - 0.03;
          board.castShadow = true;
          g.add(board);
          for (const s2 of [-1, 1]) rod([-w * 0.3, 0, s2 * (d / 2 - 0.05)], [w * 0.2, top - 0.02, 0], 0.012, steel);
          for (const s2 of [-1, 1]) rod([w * 0.2, 0, s2 * (d / 2 - 0.05)], [-w * 0.3, top - 0.02, 0], 0.012, steel);
          box(g, 0.24, 0.1, 0.12, w * 0.15, top + 0.07, 0, mat("#3e5a6e", 0.4, 0.2), 0.03); // iron
          rod([w * 0.1, top + 0.13, 0], [w * 0.2, top + 0.13, 0], 0.014, black);
        } else if (id === "laundryBasket") {
          const weave = mat(c.color, 0.95);
          box(g, w, h * 0.85, d, 0, (h * 0.85) / 2, 0, weave, 0.04);
          for (let i = 1; i < 5; i++) box(g, w + 0.006, 0.012, d + 0.006, 0, (i * h * 0.85) / 5, 0, mat("#a98457", 0.95));
          const towels = ["#e9e6dc", "#8fa8b6", "#e3c9b8"];
          for (let i = 0; i < 3; i++)
            box(g, w * 0.8, 0.06, d * 0.75, (i - 1) * 0.02, h * 0.85 + 0.03 + i * 0.055, 0, mat(towels[i], 0.98), 0.025);
        }
      } else if (PEOPLE_IDS.has(id)) {
        // Scale figure facing +z, modelled at adult size and scaled to fit
        // the item's height (a child gets a relatively bigger head).
        const fig = new THREE.Group(),
          skin = mat("#d8c2a8", 0.8),
          cloth = mat(c.color, 0.92),
          legs = mat("#4c5149", 0.9),
          hair = mat("#4a3b2e", 0.9),
          V = THREE.Vector3;
        /** A rounded limb from p to q. */
        const limb = (p: [number, number, number], q: [number, number, number], r: number, m: THREE.Material) => {
          const a = new V(...p),
            b = new V(...q),
            len = a.distanceTo(b),
            mesh = new THREE.Mesh(
              geom(`capsule-${r}-${len.toFixed(3)}`, () => new THREE.CapsuleGeometry(r, len, 4, 10)),
              m,
            );
          mesh.position.copy(a).add(b).multiplyScalar(0.5);
          mesh.quaternion.setFromUnitVectors(new V(0, 1, 0), b.sub(a).normalize());
          fig.add(mesh);
        };
        const seated = id === "personSeated",
          walking = id === "personWalking",
          child = id === "personChild",
          hip = seated ? 0.5 : 0.93,
          sz = seated ? -0.14 : 0; // seated torso sits back on the chair
        // Legs: hip -> knee -> ankle, one per side, plus shoes.
        for (const sx of [-1, 1]) {
          const fwd = walking ? sx : 0,
            knee: [number, number, number] = seated
              ? [sx * 0.1, 0.52, 0.3]
              : [sx * 0.1, 0.5, walking ? fwd * 0.11 + 0.03 : 0.01],
            ankle: [number, number, number] = seated
              ? [sx * 0.1, 0.1, 0.34]
              : [sx * 0.1, 0.1, walking ? fwd * 0.2 : 0];
          limb([sx * 0.09, hip, sz], knee, 0.066, legs);
          limb(knee, ankle, 0.052, legs);
          box(fig, 0.1, 0.07, 0.25, ankle[0], 0.035, ankle[2] + 0.05, hair, 0.03);
        }
        const chest = hip + 0.27;
        box(fig, 0.33, 0.2, 0.21, 0, hip + 0.04, sz, legs, 0.08); // pelvis
        box(fig, 0.38, 0.46, 0.22, 0, chest + 0.06, sz, cloth, 0.09); // torso
        cyl(fig, 0.05, 0.055, 0.1, 0, chest + 0.33, sz, skin);
        const headY = chest + 0.47,
          head = ball(fig, child ? 0.13 : 0.11, 0, headY, sz, skin);
        head.scale.y *= 1.12;
        const cap = ball(fig, child ? 0.135 : 0.115, 0, headY + 0.03, sz - 0.015, hair);
        cap.scale.y *= 0.9;
        // Arms: shoulder -> elbow -> wrist, swinging opposite the legs.
        for (const sx of [-1, 1]) {
          const sh: [number, number, number] = [sx * 0.22, chest + 0.24, sz],
            swing = walking ? -sx * 0.16 : 0,
            elbow: [number, number, number] = seated
              ? [sx * 0.24, chest - 0.02, sz + 0.1]
              : [sx * 0.25, chest - 0.03, swing * 0.5],
            wrist: [number, number, number] = seated
              ? [sx * 0.17, hip + 0.1, 0.2]
              : [sx * 0.26, chest - 0.3, swing + 0.03];
          limb(sh, elbow, 0.046, cloth);
          limb(elbow, wrist, 0.04, skin);
          ball(fig, 0.045, wrist[0], wrist[1] - 0.03, wrist[2], skin);
        }
        const natural = headY + (child ? 0.15 : 0.13);
        fig.scale.set(w / (child ? 0.42 : 0.5), h / natural, d / (seated ? 0.6 : walking ? 0.6 : 0.3));
        if (!walking && !seated) fig.scale.z = Math.min(fig.scale.z, fig.scale.x);
        g.add(fig);
      } else if (GARDEN_IDS.has(id)) {
        const leaf = (shade: string) => mat(shade, 0.9),
          teak = mat("#a98457", 0.8),
          water = mat("#5fa8c6", 0.08, 0.1);
        if (id === "tree") {
          cyl(g, 0.11, 0.16, 2.2, 0, 1.1, 0, mat("#6b5440", 0.9));
          for (const [x, y, z, r, c2] of [[0, 3.2, 0, 1.05, "#6f8a52"], [0.55, 2.9, 0.3, 0.75, "#7f9a5e"], [-0.5, 3.0, -0.25, 0.8, "#5f7a46"], [0.1, 3.85, -0.2, 0.7, "#7f9a5e"], [-0.3, 2.7, 0.5, 0.6, "#6f8a52"]] as const)
            ball(g, r, x, y, z, leaf(c2));
        } else if (id === "olive") {
          cyl(g, 0.3, 0.24, 0.45, 0, 0.225, 0, mat("#bc8668", 0.85));
          cyl(g, 0.045, 0.06, 1.2, 0, 1.0, 0, mat("#7a6a55", 0.9));
          for (const [x, y, z, r] of [[0, 1.85, 0, 0.42], [0.28, 1.7, 0.1, 0.3], [-0.25, 1.75, -0.1, 0.32], [0.05, 2.1, 0.05, 0.28]] as const)
            ball(g, r, x, y, z, leaf("#9aa886"));
        } else if (id === "hedge") {
          box(g, w, h * 0.85, d, 0, (h * 0.85) / 2, 0, leaf("#5f7a46"), 0.12);
          for (let x = -w / 2 + 0.25; x < w / 2; x += 0.4) ball(g, 0.28, x, h * 0.8, 0, leaf("#6b8650"));
        } else if (id === "lawn") {
          box(g, w, h, d, 0, h / 2, 0, leaf("#8fb27a"));
        } else if (id === "deck") {
          const boards = Math.round(w / 0.145);
          for (let i = 0; i < boards; i++)
            box(g, w / boards - 0.008, h, d, -w / 2 + (w / boards) * (i + 0.5), h / 2, 0, i % 3 ? teak : mat("#b08c5f", 0.8));
        } else if (id === "pool") {
          const rim = 0.3;
          // Hollow basin (walls + floor) so the water inside shows.
          const basin = mat("#e9e6dc", 0.8),
            wallH = h - 0.06;
          box(g, w, wallH, rim, 0, wallH / 2, -d / 2 + rim / 2, basin);
          box(g, w, wallH, rim, 0, wallH / 2, d / 2 - rim / 2, basin);
          box(g, rim, wallH, d - 2 * rim, -w / 2 + rim / 2, wallH / 2, 0, basin);
          box(g, rim, wallH, d - 2 * rim, w / 2 - rim / 2, wallH / 2, 0, basin);
          box(g, w - 2 * rim, 0.04, d - 2 * rim, 0, 0.02, 0, mat("#bfe0ea", 0.6));
          box(g, w - 2 * rim, 0.02, d - 2 * rim, 0, h - 0.12, 0, water);
          box(g, w, 0.06, rim, 0, h - 0.03, -d / 2 + rim / 2, stone);
          box(g, w, 0.06, rim, 0, h - 0.03, d / 2 - rim / 2, stone);
          box(g, rim, 0.06, d - 2 * rim, -w / 2 + rim / 2, h - 0.03, 0, stone);
          box(g, rim, 0.06, d - 2 * rim, w / 2 - rim / 2, h - 0.03, 0, stone);
          // Steel ladder on the near end.
          for (const x of [-0.18, 0.18]) box(g, 0.025, 0.5, 0.025, w / 2 - 0.6 + x, h + 0.15, d / 2 - rim - 0.02, mat("#d7dad6", 0.2, 0.8));
        } else if (id === "lounger") {
          for (const x of [-1, 1]) box(g, 0.04, 0.3, d, x * (w / 2 - 0.03), 0.15, 0, teak);
          box(g, w, 0.07, d * 0.62, 0, 0.33, d * 0.19, m, 0.03);
          const back = box(g, w, 0.07, d * 0.38, 0, 0.5, -d * 0.26, m, 0.03);
          back.rotation.x = -0.6;
        } else if (id === "gardenBench") {
          for (let i = 0; i < 4; i++) box(g, w, 0.03, 0.1, 0, 0.45, -d / 2 + 0.1 + i * 0.12, teak);
          for (let i = 0; i < 3; i++) box(g, w, 0.08, 0.025, 0, 0.6 + i * 0.1, -d / 2 + 0.04, teak);
          for (const x of [-1, 1]) {
            box(g, 0.05, 0.45, d - 0.1, x * (w / 2 - 0.1), 0.225, 0, dark);
            box(g, 0.05, 0.85, 0.05, x * (w / 2 - 0.1), 0.425, -d / 2 + 0.04, dark);
          }
        } else if (id === "umbrellaTable") {
          cyl(g, 0.5, 0.5, 0.04, 0, 0.74, 0, teak);
          for (const a of [0, Math.PI / 2])
            box(g, 0.8, 0.04, 0.05, 0, 0.36, 0, teak).rotation.y = a;
          for (const [x, z] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]] as const)
            box(g, 0.04, 0.72, 0.04, x, 0.36, z, teak);
          cyl(g, 0.02, 0.02, h, 0, h / 2, 0, mat("#d7dad6", 0.3, 0.6));
          cyl(g, 0.03, 1.3, 0.45, 0, h - 0.2, 0, mat(c.color, 0.95)); // canopy
        }
      } else if (WALL_DECOR_IDS.has(id)) {
        // Thin wall pieces: the back (-z) sits on the wall face.
        const bottom = c.mount ?? 0,
          ch = h - bottom,
          cy = bottom + ch / 2,
          fabric = mat(c.color, 0.97);
        if (id === "curtains") {
          box(g, w + 0.2, 0.03, 0.03, 0, h - 0.06, 0, brass); // rod
          for (const x of [-1, 1]) cyl(g, 0.025, 0.025, 0.05, x * (w / 2 + 0.1), h - 0.06, 0, brass);
          // Two pleated panels drawn back to the sides.
          const folds = 7,
            pw = w * 0.32;
          for (const side of [-1, 1])
            for (let i = 0; i < folds; i++) {
              const x = side * (w / 2 - pw / 2) + ((i - (folds - 1) / 2) * pw) / folds,
                z = i % 2 ? 0.025 : -0.015;
              box(g, pw / folds + 0.012, h - 0.12, 0.03, x, (h - 0.12) / 2 + 0.02, z, fabric);
            }
        } else if (id === "blind") {
          box(g, w + 0.04, 0.08, d, 0, h - 0.04, 0, mat("#f1efe8", 0.5)); // cassette
          box(g, w, ch - 0.1, 0.008, 0, bottom + (ch - 0.1) / 2, d / 2 - 0.02, fabric);
          box(g, w, 0.025, 0.025, 0, bottom, d / 2 - 0.02, mat("#d7dad6", 0.3, 0.6));
        } else if (id === "mirrorWall" || id === "artwork") {
          box(g, w, ch, d, 0, cy, 0, m);
          if (id === "mirrorWall") box(g, w - 0.08, ch - 0.08, 0.006, 0, cy, d / 2, mat("#cfdcde", 0.12, 0.15));
          else {
            box(g, w - 0.1, ch - 0.1, 0.006, 0, cy, d / 2, mat("#f1ede2", 0.9));
            for (const [x, y, sw, sh, col] of [[-0.18, 0.12, 0.34, 0.3, "#c47a52"], [0.14, -0.05, 0.3, 0.42, "#7c8466"], [-0.05, -0.2, 0.5, 0.12, "#d9b77a"]] as const)
              box(g, sw * (w - 0.1), sh * (ch - 0.1), 0.004, x * w, cy + y * ch, d / 2 + 0.004, mat(col, 0.9));
          }
        } else if (id === "mirrorRound") {
          const r = Math.min(w, ch) / 2,
            frame = cyl(g, r, r, d, 0, cy, 0, m);
          frame.rotation.x = Math.PI / 2;
          const glassDisc = cyl(g, r - 0.035, r - 0.035, 0.006, 0, cy, d / 2, mat("#cfdcde", 0.12, 0.15));
          glassDisc.rotation.x = Math.PI / 2;
        }
      } else if (LIVING_IDS.has(id)) {
        // Living room and dining. Seats and screens face +z, backs at -z.
        const cushion = mat(c.color, 0.95),
          cushionLight = mat("#bdb6a2", 0.95),
          screen = mat("#15181a", 0.2, 0.3);
        /** Sofa block along x from x0 to x1 with its back toward -z at bz. */
        const seatRun = (x0: number, x1: number, z0: number, z1: number) => {
          box(g, x1 - x0, 0.22, z1 - z0, (x0 + x1) / 2, 0.2, (z0 + z1) / 2, cushion, 0.04);
          const n = Math.max(1, Math.round((x1 - x0) / 0.75));
          for (let i = 0; i < n; i++) {
            const cw = (x1 - x0) / n;
            box(g, cw - 0.02, 0.13, z1 - z0 - 0.12, x0 + cw * (i + 0.5), 0.375, (z0 + z1) / 2 + 0.05, cushionLight, 0.05);
          }
        };
        const legs = (x: number, z: number) => box(g, 0.04, 0.09, 0.04, x, 0.045, z, dark);
        if (id === "sofa3") {
          seatRun(-w / 2 + 0.16, w / 2 - 0.16, -d / 2 + 0.2, d / 2);
          box(g, w, h - 0.09, 0.2, 0, 0.09 + (h - 0.09) / 2, -d / 2 + 0.1, cushion, 0.05);
          for (const x of [-1, 1]) box(g, 0.16, 0.6, d, x * (w / 2 - 0.08), 0.39, 0, cushion, 0.05);
          for (let i = 0; i < 3; i++)
            box(g, (w - 0.36) / 3 - 0.04, 0.38, 0.14, -w / 2 + 0.18 + ((w - 0.36) / 3) * (i + 0.5), 0.62, -d / 2 + 0.27, cushionLight, 0.06);
          for (const x of [-1, 1]) for (const z of [-1, 1]) legs(x * (w / 2 - 0.08), z * (d / 2 - 0.08));
        } else if (id === "sofaL") {
          const sd = 0.95;
          // Back run along -z, chaise along +x toward the front.
          seatRun(-w / 2 + 0.16, w / 2 - sd, -d / 2 + 0.2, -d / 2 + sd);
          box(g, sd - 0.2, 0.22, d - 0.2, w / 2 - sd / 2 - 0.1, 0.2, 0.1, cushion, 0.04);
          box(g, sd - 0.3, 0.13, d - 0.36, w / 2 - sd / 2 - 0.1, 0.375, 0.13, cushionLight, 0.05);
          box(g, w, h - 0.09, 0.2, 0, 0.09 + (h - 0.09) / 2, -d / 2 + 0.1, cushion, 0.05);
          box(g, 0.2, h - 0.09, d, w / 2 - 0.1, 0.09 + (h - 0.09) / 2, 0, cushion, 0.05);
          box(g, 0.16, 0.6, sd, -w / 2 + 0.08, 0.39, -d / 2 + sd / 2, cushion, 0.05);
          box(g, sd, 0.5, 0.14, w / 2 - sd / 2, 0.34, d / 2 - 0.07, cushion, 0.05);
          for (let i = 0; i < 3; i++)
            box(g, 0.5, 0.38, 0.14, -w / 2 + 0.5 + i * 0.6, 0.62, -d / 2 + 0.27, cushionLight, 0.06);
          for (const [x, z] of [[-w / 2 + 0.08, -d / 2 + 0.08], [-w / 2 + 0.08, -d / 2 + sd - 0.08], [w / 2 - 0.08, -d / 2 + 0.08], [w / 2 - 0.08, d / 2 - 0.08], [w / 2 - sd + 0.08, d / 2 - 0.08]] as const)
            legs(x, z);
        } else if (id === "coffee") {
          box(g, w, 0.04, d, 0, h - 0.02, 0, oak, 0.01);
          box(g, w - 0.1, 0.025, d - 0.1, 0, 0.12, 0, oak);
          for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, 0.035, h - 0.04, 0.035, x * (w / 2 - 0.06), (h - 0.04) / 2, z * (d / 2 - 0.06), dark);
          box(g, 0.24, 0.035, 0.17, 0.25, h + 0.017, 0.02, mat("#7c8466")); // books
          cyl(g, 0.06, 0.05, 0.1, -0.28, h + 0.05, 0, stone);
        } else if (id === "sidetable") {
          cyl(g, w / 2, w / 2, 0.03, 0, h - 0.015, 0, oak);
          cyl(g, 0.018, 0.018, h - 0.03, 0, (h - 0.03) / 2, 0, m);
          cyl(g, 0.16, 0.18, 0.02, 0, 0.01, 0, m);
        } else if (id === "tvunit") {
          const unitH = 0.5;
          box(g, w, unitH - 0.08, d, 0, 0.08 + (unitH - 0.08) / 2, 0, m, 0.01);
          for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, 0.035, 0.08, 0.035, x * (w / 2 - 0.06), 0.04, z * (d / 2 - 0.06), dark);
          for (let i = 0; i < 3; i++) box(g, w / 3 - 0.03, unitH - 0.14, 0.012, -w / 3 + (i * w) / 3, 0.08 + (unitH - 0.08) / 2, d / 2 + 0.004, oak);
          box(g, 0.3, 0.012, 0.18, 0, unitH + 0.006, -0.02, dark); // TV foot
          box(g, 0.04, 0.12, 0.04, 0, unitH + 0.07, -0.05, dark);
          box(g, 1.23, 0.71, 0.04, 0, unitH + 0.12 + 0.355, -0.05, dark); // 55" frame
          box(g, 1.2, 0.68, 0.004, 0, unitH + 0.12 + 0.355, -0.028, screen);
          box(g, 0.12, 0.2, 0.12, w / 2 - 0.15, unitH + 0.1, 0, stone); // speaker
          pot(g, -w / 2 + 0.18, unitH, 0, 0.2);
        } else if (id === "bookcase") {
          for (const x of [-1, 1]) box(g, 0.035, h, d, x * (w / 2 - 0.0175), h / 2, 0, m);
          box(g, w, h, 0.015, 0, h / 2, -d / 2 + 0.0075, oak);
          for (let i = 0; i < 6; i++) {
            const y = 0.04 + i * ((h - 0.06) / 5);
            box(g, w - 0.07, 0.03, d, 0, y, 0, m);
            if (i === 5) continue;
            for (let j = 0; j < 6; j++) {
              const x = -w / 2 + 0.09 + j * ((w - 0.18) / 5);
              if ((i + j) % 4 === 3) pot(g, x, y + 0.015, 0, 0.18);
              else if ((i + j) % 4 !== 1)
                box(g, 0.035, 0.22 + ((i + j) % 3) * 0.02, d - 0.1, x, y + 0.13, 0, mat(["#7c8466", "#c0ad91", "#8e6a52", "#e3d7bc"][(i * 2 + j) % 4]));
            }
          }
        } else if (id === "rugRound") {
          cyl(g, w / 2, w / 2, h, 0, h / 2, 0, m);
          cyl(g, w / 2 - 0.12, w / 2 - 0.12, h + 0.002, 0, h / 2, 0, mat("#bba57f", 0.98));
        } else if (id === "dtable4" || id === "dtable6") {
          box(g, w, 0.045, d, 0, h - 0.0225, 0, oak, 0.012);
          for (const x of [-1, 1])
            for (const z of [-1, 1]) {
              const leg = box(g, 0.055, h - 0.045, 0.055, x * (w / 2 - 0.12), (h - 0.045) / 2, z * (d / 2 - 0.1), oak);
              leg.rotation.z = x * 0.04;
            }
          box(g, w - 0.3, 0.07, 0.025, 0, h - 0.08, -d / 2 + 0.1, oak);
          box(g, w - 0.3, 0.07, 0.025, 0, h - 0.08, d / 2 - 0.1, oak);
          pot(g, 0, h, 0, 0.28);
        } else if (id === "sideboard") {
          box(g, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0, m, 0.01);
          for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, 0.035, 0.12, 0.035, x * (w / 2 - 0.06), 0.06, z * (d / 2 - 0.06), dark);
          for (let i = 0; i < 3; i++) {
            const x = -w / 3 + (i * w) / 3;
            box(g, w / 3 - 0.02, h - 0.17, 0.012, x, 0.12 + (h - 0.12) / 2, d / 2 + 0.004, oak);
            box(g, 0.014, 0.12, 0.02, x + w / 6 - 0.06, 0.12 + (h - 0.12) / 2, d / 2 + 0.014, brass);
          }
          cyl(g, 0.07, 0.05, 0.28, -w / 2 + 0.25, h + 0.14, 0, stone);
          box(g, 0.4, 0.3, 0.02, w / 2 - 0.4, h + 0.15, -d / 2 + 0.06, mat("#c0ad91"));
        }
      } else if (BED_BATH_IDS.has(id)) {
        // Bedroom and bathroom. Fronts face +z; backs against the wall at -z.
        const linen = mat("#ece6da", 0.95),
          porcelain = mat("#f4f3ef", 0.22),
          chrome = mat("#d7dad6", 0.18, 0.85),
          shadowed = mat("#cfd6d4", 0.3),
          glass = mat("#bcd2ce", 0.08, 0.1),
          knob = (x: number, y: number, z = d / 2 + 0.012) =>
            ball(g, 0.016, x, y, z, brass);
        glass.transparent = true;
        glass.opacity = 0.28;
        glass.depthWrite = false;
        if (id === "bed2" || id === "bed1") {
          for (const x of [-1, 1])
            for (const z of [-1, 1])
              box(g, 0.05, 0.12, 0.05, x * (w / 2 - 0.06), 0.06, z * (d / 2 - 0.06), dark);
          box(g, w, 0.2, d, 0, 0.22, 0, oak, 0.02);
          box(g, w - 0.06, 0.2, d - 0.12, 0, 0.42, 0.04, linen, 0.05);
          box(g, w - 0.02, 0.07, d * 0.62, 0, 0.54, d * 0.18, m, 0.035);
          box(g, w - 0.02, 0.025, 0.22, 0, 0.555, -d * 0.12, linen, 0.012); // folded sheet
          const pillows = w > 1.2 ? [-w / 4, w / 4] : [0];
          for (const x of pillows)
            box(g, Math.min(0.62, w - 0.14), 0.13, 0.4, x, 0.585, -d / 2 + 0.3, linen, 0.06);
          box(g, w + 0.04, h, 0.09, 0, h / 2, -d / 2 + 0.045, id === "bed2" ? m : oak, 0.035);
        } else if (id === "nightstand" || id === "dresser") {
          const drawers = id === "dresser" ? 4 : 1;
          box(g, w, h - 0.08, d, 0, 0.08 + (h - 0.08) / 2, 0, m, 0.012);
          for (const x of [-1, 1])
            for (const z of [-1, 1])
              box(g, 0.03, 0.08, 0.03, x * (w / 2 - 0.05), 0.04, z * (d / 2 - 0.05), dark);
          const fh = (h - 0.14) / drawers;
          for (let i = 0; i < drawers; i++) {
            const y = 0.11 + fh * (i + 0.5);
            box(g, w - 0.04, fh - 0.012, 0.015, 0, y, d / 2 + 0.004, oak);
            knob(0, y);
          }
          if (id === "nightstand") {
            cyl(g, 0.06, 0.07, 0.03, -0.08, h + 0.015, 0, dark); // lamp base
            cyl(g, 0.008, 0.008, 0.28, -0.08, h + 0.17, 0, brass);
            cyl(g, 0.07, 0.11, 0.14, -0.08, h + 0.33, 0, mat("#f1e6cc", 0.9));
            box(g, 0.16, 0.03, 0.22, 0.1, h + 0.015, 0.02, mat("#7c8466"));
          }
        } else if (id === "wardrobe") {
          box(g, w - 0.04, 0.08, d - 0.06, 0, 0.04, -0.02, dark);
          box(g, w, h - 0.08, d - 0.02, 0, 0.08 + (h - 0.08) / 2, -0.01, m);
          for (const x of [-1, 1]) {
            box(g, w / 2 - 0.006, h - 0.1, 0.02, (x * w) / 4, 0.08 + (h - 0.08) / 2, d / 2 - 0.01, mat("#ece6d8", 0.55));
            box(g, 0.018, 0.5, 0.025, x * 0.035, 1.15, d / 2 + 0.01, brass);
          }
        } else if (id === "desk") {
          box(g, w, 0.035, d, 0, h - 0.0175, 0, oak, 0.008);
          for (const x of [-1, 1])
            for (const z of [-1, 1])
              box(g, 0.03, h - 0.035, 0.03, x * (w / 2 - 0.05), (h - 0.035) / 2, z * (d / 2 - 0.05), dark);
          box(g, w - 0.1, 0.02, 0.03, 0, h - 0.1, -d / 2 + 0.05, dark);
          box(g, 0.34, 0.018, 0.24, 0.15, h + 0.009, 0.02, mat("#3f423d", 0.35, 0.3)); // laptop
          cyl(g, 0.05, 0.06, 0.02, -w / 2 + 0.15, h + 0.01, -d / 2 + 0.15, dark);
          box(g, 0.012, 0.36, 0.012, -w / 2 + 0.15, h + 0.19, -d / 2 + 0.15, brass);
          cyl(g, 0.04, 0.08, 0.1, -w / 2 + 0.2, h + 0.38, -d / 2 + 0.17, mat("#f1e6cc", 0.9));
        } else if (id === "deskchair") {
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2,
              leg = box(g, 0.03, 0.03, w / 2 - 0.02, Math.sin(a) * (w / 4), 0.06, Math.cos(a) * (w / 4), dark);
            leg.rotation.y = a;
            ball(g, 0.025, Math.sin(a) * (w / 2 - 0.04), 0.025, Math.cos(a) * (w / 2 - 0.04), dark);
          }
          cyl(g, 0.025, 0.025, 0.34, 0, 0.24, 0, chrome);
          box(g, w - 0.06, 0.08, d - 0.08, 0, 0.47, 0.02, m, 0.035);
          box(g, w - 0.1, h - 0.6, 0.06, 0, (h + 0.6) / 2, -d / 2 + 0.07, m, 0.03);
          box(g, 0.03, 0.2, 0.03, 0, 0.6, -d / 2 + 0.09, dark);
        } else if (id === "toilet") {
          box(g, 0.24, 0.36, 0.36, 0, 0.18, 0.04, porcelain, 0.05); // pedestal
          const bowl = cyl(g, 0.19, 0.17, 0.08, 0, 0.38, 0.1, porcelain);
          bowl.scale.set(1, 1, 1.35);
          const seat = cyl(g, 0.19, 0.19, 0.025, 0, 0.43, 0.1, mat("#ffffff", 0.3));
          seat.scale.set(1, 1, 1.35);
          box(g, w, 0.42, 0.18, 0, 0.62, -d / 2 + 0.09, porcelain, 0.03); // cistern
          box(g, w - 0.02, 0.03, 0.2, 0, 0.845, -d / 2 + 0.1, porcelain, 0.012);
          cyl(g, 0.025, 0.025, 0.008, 0, 0.865, -d / 2 + 0.1, chrome);
        } else if (id === "vanity") {
          const top = 0.85;
          box(g, w, top - 0.2, d - 0.02, 0, 0.2 + (top - 0.2) / 2, -0.01, m, 0.01);
          for (const x of [-1, 1]) knob(x * 0.06, 0.62);
          box(g, w - 0.006, 0.004, 0.01, 0, 0.52, d / 2 - 0.004, dark);
          box(g, w + 0.02, 0.04, d + 0.01, 0, top + 0.02, 0, porcelain, 0.01);
          const basin = box(g, 0.46, 0.006, 0.3, 0, top + 0.041, 0.03, shadowed, 0);
          basin.scale.set(0.46, 0.006, 0.3);
          cyl(g, 0.018, 0.02, 0.2, 0, top + 0.14, -d / 2 + 0.07, chrome);
          box(g, 0.022, 0.022, 0.13, 0, top + 0.23, -d / 2 + 0.13, chrome);
          box(g, w - 0.08, 0.72, 0.025, 0, h - 0.4, -d / 2 + 0.0125, mat("#cfdcde", 0.12, 0.15)); // mirror: no env map, so not metallic (would render black)
          box(g, w - 0.06, 0.74, 0.02, 0, h - 0.4, -d / 2 + 0.006, dark);
        } else if (id === "shower") {
          box(g, w, 0.05, d, 0, 0.025, 0, porcelain, 0.01);
          cyl(g, 0.04, 0.04, 0.006, 0, 0.052, 0, chrome); // drain
          box(g, w * 0.7, h - 0.1, 0.01, -w * 0.15, 0.05 + (h - 0.1) / 2, d / 2 - 0.02, glass);
          box(g, w * 0.7, 0.025, 0.03, -w * 0.15, h - 0.05, d / 2 - 0.02, chrome);
          box(g, 0.02, 0.02, d - 0.05, -w / 2 + 0.01, h - 0.05, 0, chrome); // brace
          cyl(g, 0.012, 0.012, h - 0.35, w / 2 - 0.15, 0.05 + (h - 0.35) / 2, -d / 2 + 0.03, chrome);
          box(g, 0.02, 0.02, 0.3, w / 2 - 0.15, h - 0.3, -d / 2 + 0.18, chrome);
          cyl(g, 0.11, 0.11, 0.015, w / 2 - 0.15, h - 0.31, -d / 2 + 0.32, chrome);
          box(g, 0.1, 0.12, 0.04, w / 2 - 0.15, 1.05, -d / 2 + 0.03, chrome); // mixer
        } else if (id === "bathtub") {
          box(g, w, h, d, 0, h / 2, 0, porcelain, 0.06);
          box(g, w - 0.14, 0.006, d - 0.14, 0, h + 0.001, 0, shadowed);
          box(g, w - 0.22, 0.006, d - 0.22, 0.02, h + 0.004, 0, mat("#bcd2ce", 0.1, 0.1));
          cyl(g, 0.02, 0.02, 0.16, -w / 2 + 0.12, h + 0.08, -d / 2 + 0.06, chrome);
          box(g, 0.025, 0.025, 0.12, -w / 2 + 0.12, h + 0.16, -d / 2 + 0.12, chrome);
        } else if (id === "towelrad") {
          const bottom = c.mount!;
          for (const x of [-1, 1])
            cyl(g, 0.014, 0.014, h - bottom, x * (w / 2 - 0.02), (h + bottom) / 2, 0, chrome);
          for (let y = bottom + 0.05; y < h - 0.02; y += 0.09)
            box(g, w - 0.04, 0.018, 0.018, 0, y, 0, chrome);
          box(g, w * 0.6, 0.5, 0.05, 0, h - 0.35, 0.03, mat("#a9b49a", 0.95), 0.015); // towel
        }
      } else if (KITCHEN_IDS.has(id)) {
        // Kitchen units. Fronts face +z; worktops sit at 0.9 m.
        const steel = mat("#c8cbc5", 0.32, 0.65),
          black = mat("#1d201d", 0.18, 0.25),
          front = mat("#ece6d8", 0.55),
          front2 = mat("#ddd5c3", 0.55),
          handle = (x: number, y: number, len: number, vertical = false) =>
            vertical
              ? box(g, 0.018, len, 0.025, x, y, d / 2 + 0.012, brass)
              : box(g, len, 0.018, 0.025, x, y, d / 2 + 0.012, brass);
        /** Floor unit: recessed plinth, carcass, worktop; drawer + door. */
        const unit = (fronts = true, top = stone) => {
          box(g, w - 0.04, 0.1, d - 0.09, 0, 0.05, -0.03, dark);
          box(g, w, h - 0.14, d - 0.03, 0, 0.1 + (h - 0.14) / 2, -0.015, front2);
          box(g, w + 0.004, 0.04, d + 0.02, 0, h - 0.02, 0.01, top);
          if (!fronts) return;
          box(g, w - 0.006, 0.16, 0.02, 0, h - 0.13, d / 2 - 0.02, front);
          box(g, w - 0.006, h - 0.37, 0.02, 0, 0.1 + (h - 0.37) / 2 + 0.005, d / 2 - 0.02, front);
          handle(0, h - 0.13, w * 0.45);
          handle(w / 2 - 0.07, h - 0.36, 0.16, true);
        };
        if (id === "kbase") unit();
        else if (id === "kwall") {
          const bottom = c.mount!,
            ch = h - bottom;
          box(g, w, ch, d - 0.02, 0, bottom + ch / 2, -0.01, front2);
          for (const x of [-1, 1]) {
            box(g, w / 2 - 0.006, ch - 0.006, 0.02, (x * w) / 4, bottom + ch / 2, d / 2 - 0.01, front);
            box(g, 0.018, 0.14, 0.025, x * 0.04, bottom + 0.12, d / 2 + 0.008, brass);
          }
        } else if (id === "ksink") {
          unit();
          // Basin: a dark recess and a steel rim, set into the worktop.
          box(g, 0.5, 0.004, 0.38, -0.12, h + 0.001, 0.02, black);
          box(g, 0.56, 0.006, 0.44, -0.12, h, 0.02, steel);
          box(g, 0.48, 0.005, 0.36, -0.12, h + 0.003, 0.02, mat("#8e938d", 0.3, 0.7));
          for (let i = 0; i < 6; i++)
            box(g, 0.3, 0.004, 0.012, 0.3, h + 0.002, -0.1 + i * 0.05, steel);
          // Tap: column, swan neck, lever.
          cyl(g, 0.022, 0.026, 0.3, -0.12, h + 0.15, -d / 2 + 0.09, brass);
          box(g, 0.026, 0.026, 0.18, -0.12, h + 0.3, -d / 2 + 0.17, brass);
          box(g, 0.05, 0.012, 0.012, -0.07, h + 0.22, -d / 2 + 0.09, brass);
        } else if (id === "krange") {
          box(g, w - 0.04, 0.1, d - 0.09, 0, 0.05, -0.03, dark);
          box(g, w, h - 0.14, d - 0.02, 0, 0.1 + (h - 0.14) / 2, -0.01, steel);
          box(g, w, 0.03, d, 0, h - 0.015, 0, black); // glass hob
          for (const [x, z, r] of [[-0.14, -0.12, 0.085], [0.14, -0.12, 0.07], [-0.14, 0.13, 0.07], [0.14, 0.13, 0.085]] as const) {
            cyl(g, r, r, 0.004, x, h + 0.001, z, mat("#5b5f59", 0.4, 0.3));
            cyl(g, r * 0.6, r * 0.6, 0.005, x, h + 0.002, z, black);
          }
          box(g, w - 0.08, 0.42, 0.02, 0, 0.42, d / 2, black); // oven window
          box(g, w - 0.02, 0.5, 0.012, 0, 0.42, d / 2 - 0.012, steel);
          handle(0, 0.7, w * 0.7);
          for (let i = 0; i < 4; i++)
            cyl(g, 0.016, 0.016, 0.02, -0.18 + i * 0.12, h - 0.08, d / 2 + 0.01, black).rotation.x = Math.PI / 2;
        } else if (id === "kfridge") {
          box(g, w, h - 0.04, d - 0.02, 0, h / 2 + 0.02, -0.01, steel, 0.02);
          box(g, w - 0.01, 0.006, 0.006, 0, 0.78, d / 2, black); // freezer gap
          box(g, w - 0.08, 0.05, d - 0.1, 0, 0.025, -0.02, dark);
          handle(w / 2 - 0.08, 1.35, 0.6, true);
          handle(w / 2 - 0.08, 0.55, 0.3, true);
        } else if (id === "kdish") {
          unit(false);
          box(g, w - 0.006, h - 0.17, 0.02, 0, 0.1 + (h - 0.17) / 2, d / 2 - 0.02, steel);
          box(g, w - 0.006, 0.07, 0.022, 0, h - 0.08, d / 2 - 0.018, mat("#8e938d", 0.3, 0.7));
          handle(0, h - 0.16, w * 0.6);
          ball(g, 0.006, w / 2 - 0.06, h - 0.08, d / 2 + 0.005, mat("#7fbf8a", 0.4, 0));
        } else if (id === "khood") {
          const bottom = c.mount!;
          box(g, w, 0.05, d, 0, bottom + 0.025, 0, steel);
          const canopy = box(g, w, 0.22, d, 0, bottom + 0.16, -0.02, steel);
          canopy.scale.set(w * 0.94, 0.22, d * 0.8);
          box(g, 0.26, h - bottom - 0.27, 0.24, 0, (h + bottom + 0.27) / 2, -d / 2 + 0.12, steel);
          box(g, w - 0.08, 0.004, d - 0.08, 0, bottom - 0.001, 0, mat("#8e938d", 0.3, 0.7)); // filter
        } else if (id === "kisland") {
          // Oak body with drawers on the kitchen side (-z) and a quartz top
          // that overhangs the seating side (+z).
          const bodyD = d - 0.3;
          box(g, w - 0.04, 0.1, bodyD - 0.08, 0, 0.05, -0.15, dark);
          box(g, w - 0.1, h - 0.14, bodyD, 0, 0.1 + (h - 0.14) / 2, -0.15, m);
          box(g, w, 0.04, d, 0, h - 0.02, 0, stone, 0.006);
          for (let i = 0; i < 3; i++) {
            const x = -w / 3 + (i * w) / 3;
            box(g, w / 3 - 0.04, h - 0.18, 0.02, x, 0.1 + (h - 0.18) / 2, -0.15 - bodyD / 2 - 0.01, oak);
            box(g, 0.16, 0.018, 0.025, x, h - 0.12, -0.15 - bodyD / 2 - 0.025, brass);
          }
        }
      } else if (id === "elevator") {
        // Shaft: three concrete walls and a front with steel double doors.
        const shaft = mat(c.color, 0.9),
          steel = mat("#c8ccc8", 0.25, 0.7),
          t = 0.15,
          door = 1.0,
          dh = 2.1;
        box(g, w, h, t, 0, h / 2, -d / 2 + t / 2, shaft);
        for (const x of [-1, 1]) box(g, t, h, d, x * (w / 2 - t / 2), h / 2, 0, shaft);
        const side = (w - door) / 2;
        for (const x of [-1, 1]) box(g, side, h, t, x * (door / 2 + side / 2), h / 2, d / 2 - t / 2, shaft);
        box(g, door, h - dh, t, 0, dh + (h - dh) / 2, d / 2 - t / 2, shaft);
        for (const x of [-1, 1]) box(g, door / 2 - 0.006, dh, 0.03, x * (door / 4), dh / 2, d / 2 - t / 2, steel);
        box(g, door + 0.1, 0.05, 0.05, 0, dh + 0.025, d / 2 - t / 2 + 0.02, steel); // frame head
        for (const x of [-1, 1]) box(g, 0.05, dh, 0.05, x * (door / 2 + 0.025), dh / 2, d / 2 - t / 2 + 0.02, steel);
        box(g, 0.3, 0.1, 0.02, 0, dh + 0.2, d / 2 + 0.005, mat("#1f2120", 0.3)); // floor indicator
        box(g, 0.08, 0.16, 0.02, door / 2 + 0.2, 1.1, d / 2 + 0.005, steel); // call button
        box(g, w - 2 * t, 0.04, d - 2 * t, 0, 0.02, 0, mat("#8f8a80", 0.6)); // cabin floor
      } else if (isStair(id)) {
        // Every stair type is built from the same step list (stairs.ts) as
        // its plan symbol, floor opening and walking height. Local plan y is
        // 3D z. Scaling an instance to the floor-to-floor height keeps the
        // riser count and stretches the risers.
        const rail = (x: number, top: number, z: number, along: number, axis: "x" | "z", post: boolean) => {
          if (post) box(g, 0.03, 0.9, 0.03, x, top + 0.45, z, dark);
          if (axis === "z") box(g, 0.04, 0.04, along, x, top + 0.9, z, dark);
          else box(g, along, 0.04, 0.04, x, top + 0.9, z, dark);
        };
        stairSteps(stairKind(id)!, w, d).forEach((st, i) => {
          const top = st.top * h;
          if (st.type === "rect") {
            const sw = st.x1 - st.x0,
              sd = st.y1 - st.y0,
              cx = (st.x0 + st.x1) / 2,
              cz = (st.y0 + st.y1) / 2;
            box(g, sw, top, sd, cx, top / 2, cz, m);
            box(g, sw, 0.02, sd, cx, top + 0.01, cz, oak);
            const post = i % 3 === 0;
            if (st.rail === "x+") rail(st.x1 - 0.04, top, cz, sd, "z", post);
            else if (st.rail === "x-") rail(st.x0 + 0.04, top, cz, sd, "z", post);
            else if (st.rail === "y-") rail(cx, top, st.y0 + 0.04, sw, "x", post);
          } else {
            // Spiral tread: an oak board from the column to the rim.
            const mid = (st.a0 + st.a1) / 2,
              span = Math.abs(st.a1 - st.a0),
              len = st.r1 - st.r0,
              rc = (st.r0 + st.r1) / 2,
              tread = box(g, len, 0.05, Math.min(span, 0.6) * st.r1, Math.cos(mid) * rc, top - 0.025, Math.sin(mid) * rc, oak);
            tread.rotation.y = -mid;
            // Rim post and a short rail piece along the turn.
            const px = Math.cos(mid) * (st.r1 - 0.04),
              pz = Math.sin(mid) * (st.r1 - 0.04);
            box(g, 0.025, 0.9, 0.025, px, top + 0.45, pz, dark);
            const piece = box(g, 0.035, 0.035, span * st.r1, px, top + 0.9, pz, dark);
            piece.rotation.y = -mid;
          }
        });
        if (stairKind(id) === "spiral")
          cyl(g, 0.08, 0.08, h + 0.9, 0, (h + 0.9) / 2, 0, mat("#5b5f59", 0.35, 0.6));
      } else if (id === "plant") pot(g, 0, 0, 0, 1.4);
      else if (id === "rug") box(g, w, h, d, 0, 0.01, 0, m, 0.005);
      else if (id === "lamp") {
        cyl(g, 0.2, 0.2, 0.035, 0, 0.02, 0, brass);
        cyl(g, 0.018, 0.018, 1.43, 0, 0.75, 0, brass);
        const glow = mat("#fff2d5");
        glow.emissive.set("#f0c687");
        glow.emissiveIntensity = 0.35;
        ball(g, 0.2, 0, 1.48, 0, glow);
      } else {
        box(g, w, h - 0.07, d, 0, (h + 0.07) / 2, 0, m, 0.015);
        box(g, w * 0.8, 0.07, d * 0.8, 0, 0.035, 0, dark);
        if (id === "pedestal") {
          cyl(g, 0.13, 0.1, 0.25, 0, h + 0.125, 0, mat("#9b7961"));
          ball(g, 0.12, 0, h + 0.28, 0, mat("#c5ac89"));
        }
      }
      // Merge immutable catalog parts by material once. Instances reuse these GPU
      // buffers; moving a chair never allocates another chair's worth of geometry.
      g.updateMatrixWorld(true);
      const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const geo = (
            o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
          ).applyMatrix4(o.matrixWorld);
          const m = o.material as THREE.Material;
          if (!batches.has(m)) batches.set(m, []);
          batches.get(m)!.push(geo);
        }
      });
      const merged = new THREE.Group();
      for (const [m, parts] of batches) {
        const geo = mergeGeometries(parts)!;
        geometries.set(`template-${id}-${m.uuid}`, geo);
        parts.forEach((p) => p.dispose());
        const mesh = new THREE.Mesh(geo, m);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        merged.add(mesh);
      }
      templates.set(id, merged);
      return merged;
    }
    const groundMat = new THREE.MeshStandardMaterial({ color: "#9aaa7a", roughness: 1.0 });
    // Cartoonish graph-paper ground for urban: canvas texture with 5m labels per major cell.
    const urbanGridMat = (() => {
      const S = 512; // px per 5 m major cell
      const sub = 5; // minor subdivisions
      const cv = document.createElement("canvas");
      cv.width = S; cv.height = S;
      const ctx = cv.getContext("2d")!;
      // Background — light blueprint blue
      ctx.fillStyle = "#ddeaf8";
      ctx.fillRect(0, 0, S, S);
      // Minor grid lines
      ctx.strokeStyle = "#a8bcd8";
      ctx.lineWidth = 1.5;
      for (let i = 1; i < sub; i++) {
        const p = (i / sub) * S;
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke();
      }
      // Major border — bold dark blue
      ctx.strokeStyle = "#2a4a80";
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, S - 5, S - 5);
      // "5m × 5m" label — cartoonish bold text
      ctx.fillStyle = "#2a4a80";
      ctx.font = `bold ${Math.round(S / 7)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("5m × 5m", S / 2, S / 2);
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(200 / 5, 200 / 5); // ground = 200 m, cell = 5 m
      return new THREE.MeshBasicMaterial({ map: tex });
    })();
    const ground: THREE.Mesh = new THREE.Mesh(
      geom("ground", () => new THREE.PlaneGeometry(200, 200)),
      groundMat,
    );
    ground.rotation.x = -Math.PI / 2;
    // Just under floor level, so garden items placed outside the building
    // stand on the ground (slab tops are at 0; no coplanar faces).
    ground.position.y = -0.015;
    ground.receiveShadow = true;
    scene.add(ground);
    let content = new THREE.Group();
    scene.add(content);
    let context = new THREE.Group(); // floors below the edited one
    scene.add(context);
    const elevation = () => current.current.elevation ?? 0;
    // The floor a stair-triggered level change was requested from; no new
    // request is made until the edited floor actually changes.
    let levelRequest: Design | null = null;
    const MAX_SHADOWED_LAMPS = 16;
    let shadowedLamps = 0;
    let outlines = new THREE.Group();
    scene.add(outlines);
    const customLoaded = new Map<string, THREE.Group>();
    let mounted = true;
    function loadCustomGLB(item: {
      id: string;
      width: number;
      depth: number;
      height: number;
      glbDataUrl: string;
    }) {
      const base64 = item.glbDataUrl.split(",")[1];
      if (!base64) return;
      const binary = atob(base64);
      const array = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++)
        array[i] = binary.charCodeAt(i);
      new GLTFLoader().parse(array.buffer, "", (gltf) => {
        if (!mounted) return;
        const g = gltf.scene;
        const box3 = new THREE.Box3().setFromObject(g);
        const sz = new THREE.Vector3();
        box3.getSize(sz);
        if (sz.x > 0 && sz.y > 0 && sz.z > 0) {
          g.scale.set(
            item.width / sz.x,
            item.height / sz.y,
            item.depth / sz.z,
          );
          g.updateMatrixWorld(true);
          const box3b = new THREE.Box3().setFromObject(g);
          g.position.y = -box3b.min.y;
        }
        g.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        customLoaded.set(item.id, g);
        rebuild();
      });
    }
    let editMs = 0,
      frameTimes: number[] = [],
      last = performance.now(),
      frames = 0,
      raf = 0,
      walkYaw = 0,
      walkPitch = 0;
    const keys = new Set<string>();
    const disposeGroup = (g: THREE.Group) =>
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (o instanceof THREE.InstancedMesh) o.dispose();
        if (o instanceof THREE.PointLight) o.dispose(); // frees its shadow map
        if (m.geometry?.userData.temporary) m.geometry.dispose();
        if (m.userData.temporaryMaterial) {
          const ms = Array.isArray(m.material) ? m.material : [m.material];
          ms.forEach((m) => m?.dispose());
        }
      });
    const temporary = (geo: THREE.BufferGeometry) => {
      geo.userData.temporary = true;
      return geo;
    };
    let lastElevation: number | null = null,
      keepCamera = false;
    function rebuild() {
      wallMeshes = [];
      const start = performance.now(),
        d = current.current.design,
        isWalk = current.current.mode === "walk";
      scene.remove(content);
      disposeGroup(content);
      content = new THREE.Group();
      content.position.y = elevation();
      scene.add(content);
      scene.remove(context);
      disposeGroup(context);
      context = new THREE.Group();
      scene.add(context);
      renderer.toneMappingExposure = d.lighting.exposure;
      hemi.intensity = 0.9 + d.lighting.daylight * 1.1;
      sun.intensity = d.lighting.daylight * 3.1;
      // Time of day: sun direction, colour and sky; absent = studio sun.
      const hour = d.lighting.sunHour,
        sky = hour === undefined ? null : sunAt(hour);
      if (sky) {
        sun.position.set(sky.dir[0] * 20, sky.dir[1] * 20, sky.dir[2] * 20);
        sun.intensity *= Math.min(1, Math.max(0, (sky.elevation + 1) / 9));
        hemi.intensity *= 0.15 + 0.85 * sky.day;
      } else sun.position.set(-3, 13, 4);
      const env = ENV_PRESETS[current.current.environment ?? "day"];
      sun.color.set(sky?.sunColor ?? "#fff0d5");
      hemi.color.set(sky?.skyColor ?? env.hemiSky);
      hemi.groundColor.set(sky?.groundColor ?? env.hemiGround);
      // Urban uses a flat overcast sky (no gradient); others use the full gradient.
      const skyTop = env.flatSky && !sky ? env.skyHorizon : (sky?.skyColor ?? env.skyTop);
      skyUniforms.uTop.value.set(skyTop);
      skyUniforms.uHorizon.value.set(sky?.background ?? env.skyHorizon);
      (scene.fog as THREE.Fog).color.set(sky?.background ?? env.skyHorizon);
      // Urban: procedural concrete grid; others: plain colour.
      if (env.flatSky) {
        ground.material = urbanGridMat;
      } else {
        groundMat.color.set(env.ground);
        ground.material = groundMat;
      }
      // Each floor's slab is opened over the stairs of the floor below it.
      const below = current.current.below ?? [];
      shadowedLamps = 0; // the edited floor's lamps get shadows first
      const openingsFrom = (x?: Design) => (x ? floorOpenings(x) : []);
      buildLevel(d, content, isWalk, openingsFrom(below.at(-1)?.design), false, elevation() > 0);
      below.forEach((b, i) => {
        const g = new THREE.Group();
        g.position.y = b.elevation;
        if (b.id) g.userData.levelId = b.id;
        // Floors more than two below the edited one are drawn as shells.
        buildLevel(b.design, g, isWalk, openingsFrom(below[i - 1]?.design), i < below.length - 2, b.elevation > 0);
        context.add(g);
      });
      // Whole-building view: every floor above as a shell, each opened over
      // the stairs and lifts of the floor under it.
      const above = current.current.above ?? [];
      above.forEach((b, i) => {
        const g = new THREE.Group();
        g.position.y = b.elevation;
        g.userData.levelId = b.id;
        buildLevel(b.design, g, isWalk, openingsFrom(i ? above[i - 1].design : d), true, true);
        context.add(g);
      });
      // Switching floors: the orbit camera moves up or down with the floor.
      const z = elevation();
      if (lastElevation !== null && z !== lastElevation && !isWalk && !keepCamera) {
        camera.position.y += z - lastElevation;
        controls.target.y += z - lastElevation;
        controls.update();
      }
      lastElevation = z;
      keepCamera = false;
      renderer.shadowMap.needsUpdate = true;
      select();
      editMs = performance.now() - start;
    }
    /** Build one floor's meshes into `content` at local height 0. */
    function buildLevel(
      d: Design,
      content: THREE.Group,
      isWalk: boolean,
      openings: Vec2[][] = [],
      /** Far floors of a tower: slabs, walls and openings only. */
      shell = false,
      /** A floor above the ground: its walls reach down through the slab to
       * meet the walls below, so the outside reads as one block. */
      upper = false,
    ) {
      for (const r of detectRooms(d)) {
        // Cut stair openings from the floor below out of this floor's slab.
        const ring = (pts: Vec2[]): [number, number][] =>
            pts.map((p) => [p.x, p.y]),
          pieces = openings.length
            ? polygonClipping.difference(
                [ring(r.points)],
                ...openings.map((o) => [ring(o)]),
              )
            : [[ring(r.points)]];
        const shapes = pieces.map((poly) => {
          // polygon-clipping returns closed rings; Three.js wants them open.
          const toV = (q: [number, number][]) => {
            const [first, last] = [q[0], q.at(-1)!],
              open =
                q.length > 3 && first[0] === last[0] && first[1] === last[1]
                  ? q.slice(0, -1)
                  : q;
            return open.map(([x, y]) => new THREE.Vector2(x, -y));
          };
          const shape = new THREE.Shape(toV(poly[0] as [number, number][]));
          for (const hole of poly.slice(1))
            shape.holes.push(new THREE.Path(toV(hole as [number, number][])));
          return shape;
        });
        if (!shapes.length) continue;
        // For upper floors the slab bottom would be coplanar with the wall tops
        // of the floor below (both at y = wall_height in world space), causing
        // Z-fighting.  Extending the slab 1 mm downward pushes its bottom face
        // just below those wall tops so the faces never coincide.
        const slabExtra = upper ? 0.001 : 0;
        const geo = temporary(
          new THREE.ExtrudeGeometry(shapes, {
            depth: FLOOR_SLAB + slabExtra,
            bevelEnabled: false,
          }),
        );
        geo.rotateX(-Math.PI / 2);
        geo.translate(0, -FLOOR_SLAB - slabExtra, 0);
        const mesh = new THREE.Mesh(geo, surface(roomFloorMaterial(d, r.id)));
        mesh.receiveShadow = true;
        // Slabs block light, so a lamp only lights its own floor.
        mesh.castShadow = true;
        mesh.userData.entityId = r.id;
        content.add(mesh);
      }
      const wallMats = [...new Set(d.walls.map((w) => surface(w.material)))],
        view = isWalk ? "full" : (current.current.wallView ?? "auto"),
        facings = wallFacings(d);
      for (const layer of wallLayers(d, false, view === "low" ? LOW_WALL : undefined))
        for (const poly of layer.polygons) {
          const shape = new THREE.Shape(
            poly[0].map((p) => new THREE.Vector2(p[0], -p[1])),
          );
          for (const hole of poly.slice(1))
            shape.holes.push(
              new THREE.Path(hole.map((p) => new THREE.Vector2(p[0], -p[1]))),
            );
          const drop = upper && layer.bottom === 0 ? FLOOR_SLAB : 0,
            geo = temporary(
              new THREE.ExtrudeGeometry(shape, {
                depth: layer.top - layer.bottom + drop,
                bevelEnabled: false,
              }),
            );
          geo.rotateX(-Math.PI / 2);
          geo.translate(0, layer.bottom - drop, 0);
          geo.clearGroups();
          const a = geo.attributes.position,
            owners: number[] = [],
            bases: number[] = [];
          for (let i = 0; i < a.count; i += 3) {
            const p = {
              x: (a.getX(i) + a.getX(i + 1) + a.getX(i + 2)) / 3,
              y: (a.getZ(i) + a.getZ(i + 1) + a.getZ(i + 2)) / 3,
            };
            let best = 0,
              owner = 0,
              dist = Infinity;
            d.walls.forEach((w, k) => {
              const n = wallProject(d, w, p).dist;
              if (n < dist) {
                dist = n;
                owner = k;
                best = wallMats.indexOf(surface(w.material));
              }
            });
            owners.push(owner);
            bases.push(best);
            const last = geo.groups.at(-1);
            if (last && last.materialIndex === best) last.count += 3;
            else geo.addGroup(i, 3, best);
          }
          // Each finish has a see-through twin right after the solid ones.
          const mesh = new THREE.Mesh(geo, [...wallMats, ...wallMats.map(ghostOf)]);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData.wallUnion = true;
          mesh.userData.solidCount = wallMats.length;
          wallMeshes.push({ mesh, d, facings, owners, bases, view, key: "" });
          content.add(mesh);
        }
      for (const o of d.openings) {
        const p = openingPose(d, o),
          w = d.walls.find((w) => w.id === o.wallId)!,
          // Low walls are cut below most openings: draw only thresholds.
          cut = view === "low";
        const g = new THREE.Group();
        g.position.set(p.x, 0, p.y);
        g.rotation.y = -p.rotation;
        g.userData.entityId = o.id;
        if (o.type === "door") {
          // Threshold across the full wall thickness. Room slabs stop at the
          // wall centreline, so without it the slab edge and the ground show
          // through under the door. Its top sits 12 mm above the floor (never
          // coplanar with it) and it reaches down to the slab's underside.
          box(
            g,
            o.width - 0.002,
            FLOOR_SLAB + 0.012,
            w.thickness + 0.02,
            o.width / 2,
            (0.012 - FLOOR_SLAB) / 2,
            0,
            stone,
          );
          // Leaves by style. Local x runs along the wall from the opening's
          // start; a positive swing turns a leaf toward +z (the plan's +y).
          const style = doorStyle(o),
            pane = mat("#c4d8d6", 0.08, 0.1);
          pane.transparent = true;
          pane.opacity = 0.3;
          pane.depthWrite = false;
          /** One leaf of length `lw`, hinged at x = hx, opening toward +z. */
          const leaf = (hx: number, lw: number, mirror: boolean) => {
            const l = new THREE.Group(),
              dir = mirror ? -1 : 1;
            l.position.x = hx;
            l.rotation.y = (dir * -o.angle * Math.PI) / 180;
            if (style === "glass") {
              // Slim oak frame around a glass panel.
              for (const x of [0.03, lw - 0.03]) box(l, 0.06, o.height, 0.045, dir * x, o.height / 2, 0, oak);
              for (const y of [0.05, o.height - 0.05]) box(l, lw, 0.1, 0.045, (dir * lw) / 2, y, 0, oak);
              box(l, lw - 0.12, o.height - 0.2, 0.012, (dir * lw) / 2, o.height / 2, 0, pane);
            } else box(l, lw, o.height, 0.045, (dir * lw) / 2, o.height / 2, 0, oak);
            box(l, 0.018, 0.22, 0.05, dir * (lw - 0.08), 1, 0.043, brass);
            g.add(l);
          };
          if (cut) {
            /* low walls: no leaves */
          } else if (style === "double") {
            leaf(0, o.width / 2, false);
            leaf(o.width, o.width / 2, true);
          } else if (style === "garage") {
            // Sectional door on the +z face: the shut part hangs from the
            // top, the open part runs flat under the head on two tracks.
            const f = slideOpen(o),
              side = garageSide(d, o),
              z = side * (w.thickness / 2 + 0.04),
              white = mat("#e9e8e2", 0.5, 0.1),
              shut = o.height * (1 - f),
              run = o.height * f,
              rib = (len: number) => Math.max(1, Math.round(len / 0.5));
            if (shut > 0.01) {
              box(g, o.width, shut, 0.04, o.width / 2, o.height - shut / 2, z, white);
              const n = rib(shut);
              for (let i = 1; i < n; i++) box(g, o.width - 0.04, 0.012, 0.012, o.width / 2, o.height - (shut * i) / n, z + side * 0.022, mat("#cfcdc4", 0.6));
              box(g, 0.5, 0.04, 0.03, o.width / 2, o.height - shut + 0.12, z + side * 0.035, dark); // handle
            }
            if (run > 0.01) {
              box(g, o.width, 0.04, run, o.width / 2, o.height + 0.02, z + (side * run) / 2, white);
              const n = rib(run);
              for (let i = 1; i < n; i++) box(g, o.width - 0.04, 0.012, 0.012, o.width / 2, o.height - 0.002, z + (side * run * i) / n, mat("#cfcdc4", 0.6));
            }
            for (const x of [-0.03, o.width + 0.03]) {
              box(g, 0.035, o.height, 0.05, x, o.height / 2, z, dark); // side tracks
              box(g, 0.035, 0.05, o.height + 0.1, x, o.height + 0.04, z + (side * o.height) / 2, dark); // ceiling tracks
            }
          } else if (style === "sliding") {
            // Panel on the +z face, slid toward -x along a top track.
            const shift = o.width * slideOpen(o),
              z = w.thickness / 2 + 0.035;
            box(g, o.width, o.height - 0.02, 0.035, o.width / 2 - shift, (o.height - 0.02) / 2 + 0.01, z, oak);
            box(g, 0.02, 0.3, 0.03, o.width - shift - 0.08, 1, z + 0.03, brass);
            box(g, o.width * 2 + 0.06, 0.04, 0.05, 0, o.height + 0.03, z, dark);
          } else leaf(0, o.width, false);
          if (!cut) {
            for (const x of [0, o.width])
              box(g, 0.045, o.height, 0.065, x, o.height / 2, 0, oak);
            box(g, o.width + 0.08, 0.055, 0.065, o.width / 2, o.height, 0, oak);
          }
        } else if (!cut) {
          const style = windowStyle(o),
            frame = mat("#e6e1d4"),
            glass = mat("#afc6c0", 0.15, 0.05),
            cy = o.sill + o.height / 2;
          glass.transparent = true;
          glass.opacity = 0.26;
          glass.depthWrite = false;
          if (style === "round") {
            // The wall hole is rectangular: fill its corners with wall and
            // set a round frame and pane in the middle.
            const r = Math.min(o.width, o.height) / 2 - 0.03,
              shape = new THREE.Shape();
            shape.moveTo(0, o.sill);
            shape.lineTo(o.width, o.sill);
            shape.lineTo(o.width, o.sill + o.height);
            shape.lineTo(0, o.sill + o.height);
            shape.closePath();
            shape.holes.push(new THREE.Path().absarc(o.width / 2, cy, r, 0, Math.PI * 2, true));
            const infill = new THREE.Mesh(
              temporary(new THREE.ExtrudeGeometry(shape, { depth: w.thickness, bevelEnabled: false, curveSegments: 32 })),
              surface(w.material),
            );
            infill.position.z = -w.thickness / 2;
            infill.castShadow = infill.receiveShadow = true;
            g.add(infill);
            const ring = new THREE.Mesh(
              temporary(new THREE.TorusGeometry(r, 0.03, 8, 40)),
              frame,
            );
            ring.position.set(o.width / 2, cy, 0);
            g.add(ring);
            const pane = cyl(g, r, r, 0.014, o.width / 2, cy, 0, glass);
            pane.rotation.x = Math.PI / 2;
          } else {
            if (style === "curtain") {
              // Slim dark aluminium posts and a transom; tinted glass.
              const alu = mat("#3e4239", 0.4, 0.5),
                tint = mat("#9fb7bd", 0.08, 0.15);
              tint.transparent = true;
              tint.opacity = 0.34;
              tint.depthWrite = false;
              for (const f of [0, ...curtainPosts(o.width), 1])
                box(g, 0.05, o.height, 0.12, o.width * f, cy, 0, alu);
              for (const y of [o.sill + 0.03, o.sill + Math.min(1.1, o.height / 2), o.sill + o.height - 0.03])
                box(g, o.width, 0.05, 0.1, o.width / 2, y, 0, alu);
              box(g, o.width, o.height, 0.014, o.width / 2, cy, 0, tint);
            } else {
            const posts =
              style === "picture"
                ? [0, o.width]
                : style === "grid"
                  ? [0, o.width / 3, (2 * o.width) / 3, o.width]
                  : [0, o.width / 2, o.width];
            for (const x of posts)
              box(g, x === 0 || x === o.width ? 0.04 : style === "grid" ? 0.025 : 0.04, o.height, style === "picture" ? 0.06 : 0.08, x, cy, 0, frame);
            if (style === "grid")
              for (const y of [o.sill + o.height / 3, o.sill + (2 * o.height) / 3])
                box(g, o.width, 0.025, 0.06, o.width / 2, y, 0, frame);
            box(g, o.width, o.height, 0.014, o.width / 2, cy, 0, glass);
            }
          }
          if (style !== "curtain")
            for (const y of [o.sill, o.sill + o.height])
              box(g, o.width + 0.06, 0.055, 0.12, o.width / 2, y, 0, stone);
        }
        g.traverse((obj) => (obj.userData.entityId = o.id));
        content.add(g);
      }
      for (const catalogId of new Set((shell ? d.furniture.filter((f) => isStair(f.catalogId)) : d.furniture).map((f) => f.catalogId))) {
        const items = d.furniture.filter((f) => f.catalogId === catalogId);
        const customItem = current.current.customItems?.find(
          (ci) => ci.id === catalogId,
        );
        if (customItem) {
          const loaded = customLoaded.get(catalogId);
          if (!loaded) loadCustomGLB(customItem);
          for (const f of items) {
            const g = new THREE.Group();
            if (loaded) {
              g.add(loaded.clone(true));
            } else {
              const s = furnitureSize(f);
              const mesh = new THREE.Mesh(
                geom(
                  `cbox-${s.width}-${s.height}-${s.depth}`,
                  () => new THREE.BoxGeometry(s.width, s.height, s.depth),
                ),
                mat(customItem.color || "#b89c75"),
              );
              mesh.position.y = s.height / 2;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              g.add(mesh);
            }
            g.position.set(f.x, 0.012, f.y);
            g.rotation.y = (-f.rotation * Math.PI) / 180;
            g.traverse((o) => {
              o.userData.entityId = f.id;
            });
            content.add(g);
          }
          continue;
        }
        const c = CATALOG.find((c) => c.id === catalogId);
        if (!c) continue;
        const source = template(catalogId),
          main = mainPart(catalogId);
        // One batch per colour: a recoloured item swaps its main finish.
        for (const color of new Set(items.map((f) => f.color ?? ""))) {
        const batch = items.filter((f) => (f.color ?? "") === color);
        for (const part of source.children) {
          const mesh = part as THREE.Mesh,
            instances = new THREE.InstancedMesh(
              mesh.geometry,
              color && part === main ? repaint(mesh.material as THREE.MeshStandardMaterial, color) : mesh.material,
              batch.length,
            ),
            transform = new THREE.Object3D();
          batch.forEach((f, i) => {
            const s = furnitureSize(f);
            transform.position.set(f.x, 0.012, f.y);
            transform.rotation.set(0, (-f.rotation * Math.PI) / 180, 0);
            transform.scale.set(
              s.width / c.width,
              s.height / c.height,
              s.depth / c.depth,
            );
            transform.updateMatrix();
            instances.setMatrixAt(i, transform.matrix);
          });
          instances.userData.instanceIds = batch.map((f) => f.id);
          instances.instanceMatrix.needsUpdate = true;
          instances.computeBoundingSphere();
          instances.castShadow = true;
          instances.receiveShadow = true;
          content.add(instances);
        }
        }
      }
      for (const l of shell ? [] : d.lights) {
        const g = new THREE.Group(),
          kind = lightKind(l);
        g.position.set(l.x, l.height, l.y);
        const glow = new THREE.MeshStandardMaterial({
          color: l.color,
          emissive: l.color,
          emissiveIntensity: d.lighting.interior,
        });
        const light = new THREE.PointLight(
          l.color,
          l.intensity * d.lighting.interior,
          9,
          2,
        );
        if (kind === "ceiling") {
          // Flush disc on the ceiling with a glowing diffuser underneath.
          cyl(g, 0.2, 0.22, 0.05, 0, 0.025, 0, mat("#f1efe8", 0.5));
          cyl(g, 0.19, 0.19, 0.012, 0, -0.006, 0, glow).userData.temporaryMaterial = true;
          light.position.y = -0.12;
        } else if (kind === "wall") {
          // Sconce: back plate on the wall, short arm, shade facing the room.
          const face = nearestWallFace(d, l);
          if (face) g.rotation.y = Math.atan2(face.nx, face.ny);
          box(g, 0.1, 0.18, 0.02, 0, 0, -0.06, brass);
          box(g, 0.016, 0.016, 0.07, 0, 0, -0.025, brass);
          cyl(g, 0.06, 0.09, 0.14, 0, 0.02, 0.03, mat("#f1e6cc", 0.9));
          cyl(g, 0.085, 0.085, 0.006, 0, -0.05, 0.03, glow).userData.temporaryMaterial = true;
          light.position.set(0, -0.02, 0.16);
        } else {
          const shade = cyl(g, 0.09, 0.24, 0.16, 0, 0, 0, mat("#bca478", 0.4, 0.4));
          shade.userData.entityId = l.id;
          cyl(g, 0.205, 0.205, 0.015, 0, -0.075, 0, glow).userData.temporaryMaterial = true;
          const cord = Math.max(0.05, Math.max(3, ...d.walls.map((w) => w.height)) - l.height);
          box(g, 0.009, cord, 0.009, 0, cord / 2, 0, dark);
          light.position.y = -0.14;
        }
        // A fitting must not shadow its own light (the shade would throw
        // hard wedges onto the wall); fittings are small, so they cast none.
        g.traverse((o) => (o.castShadow = false));
        // Shadows stop a lamp's light at walls and floor slabs (it would
        // otherwise light the floors above and below). Shadow maps update only
        // on rebuild (autoUpdate is off), so the cost is per edit, not per
        // frame; the number of shadowed lamps is capped per rebuild.
        if (shadowedLamps < MAX_SHADOWED_LAMPS) {
          shadowedLamps++;
          light.castShadow = true;
          light.shadow.mapSize.set(256, 256);
          light.shadow.camera.near = 0.05;
          light.shadow.camera.far = 9;
          light.shadow.bias = -0.004;
          light.shadow.normalBias = 0.03;
        }
        g.add(light);
        g.traverse((o) => (o.userData.entityId = l.id));
        content.add(g);
      }
    }
    function select() {
      scene.remove(outlines);
      outlines.traverse((o) => {
        const l = o as THREE.LineSegments;
        l.geometry?.dispose();
        if (l.material) (l.material as THREE.Material).dispose();
      });
      outlines = new THREE.Group();
      scene.add(outlines);
      // BoxHelpers are computed in world space; the hand-built outlines
      // below are in floor space, so they go in a group raised to the floor.
      const local = new THREE.Group();
      local.position.y = elevation();
      outlines.add(local);
      for (const id of current.current.selectedIds) {
        const object = content.children.find(
          (o) =>
            o.userData.entityId === id ||
            o.children.some((c) => c.userData.entityId === id),
        );
        if (object) {
          const box = new THREE.BoxHelper(object, "#ed955c");
          outlines.add(box);
        } else {
          const d = current.current.design,
            w = d.walls.find((w) => w.id === id),
            f = d.furniture.find((f) => f.id === id);
          if (f) {
            const s = furnitureSize(f),
              box = new THREE.Box3Helper(
                new THREE.Box3(
                  new THREE.Vector3(-s.width / 2, 0, -s.depth / 2),
                  new THREE.Vector3(s.width / 2, s.height, s.depth / 2),
                ),
                new THREE.Color("#ed955c"),
              );
            const g = new THREE.Group();
            g.position.set(f.x, 0.012, f.y);
            g.rotation.y = (-f.rotation * Math.PI) / 180;
            g.add(box);
            local.add(g);
          }
          if (w) {
            const [a, b] = wallPoints(d, w);
            const points = [
              new THREE.Vector3(a.x, 0.2, a.y),
              new THREE.Vector3(b.x, 0.2, b.y),
            ];
            const line = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(points),
              new THREE.LineBasicMaterial({
                color: "#e68b55",
                depthTest: false,
              }),
            );
            line.renderOrder = 999;
            local.add(line);
          }
        }
      }
      outlines.visible = !current.current.presentation;
    }
    function reset() {
      const d = current.current.design,
        vs = d.vertices.length
          ? d.vertices
          : [
              { x: 0, y: 0 },
              { x: 10, y: 8 },
            ];
      const minX = Math.min(...vs.map((v) => v.x)),
        maxX = Math.max(...vs.map((v) => v.x)),
        minY = Math.min(...vs.map((v) => v.y)),
        maxY = Math.max(...vs.map((v) => v.y)),
        cx = (minX + maxX) / 2,
        cy = (minY + maxY) / 2,
        s = Math.max(maxX - minX, maxY - minY, 6);
      const z = elevation();
      controls.target.set(cx, z + 0.65, cy);
      camera.position.set(cx + s * 0.9, z + s * 1.04, cy + s * 1.16);
      camera.lookAt(controls.target);
      camera.updateMatrixWorld();
      for (let i = 0; i < 3; i++) {
        const points = vs
          .flatMap((v) => [
            new THREE.Vector3(v.x, z, v.y),
            new THREE.Vector3(v.x, z + 3, v.y),
          ])
          .map((v) => v.project(camera));
        const scale = Math.max(
          1,
          ...points.map((p) =>
            Math.max(Math.abs(p.x) / 0.9, Math.abs(p.y) / 0.86),
          ),
        );
        if (scale <= 1) break;
        camera.position
          .sub(controls.target)
          .multiplyScalar(scale)
          .add(controls.target);
        camera.updateMatrixWorld();
      }
      controls.update();
    }
    function recover() {
      const d = current.current.design,
        rooms = detectRooms(d);
      const candidates = rooms.flatMap((r) => {
        const minX = Math.min(...r.points.map((p) => p.x)),
          maxX = Math.max(...r.points.map((p) => p.x)),
          minY = Math.min(...r.points.map((p) => p.y)),
          maxY = Math.max(...r.points.map((p) => p.y)),
          p = [];
        for (let y = maxY - 0.8; y > minY; y -= 0.4)
          for (let x = (minX + maxX) / 2; x < maxX; x += 0.4)
            if (pointInside({ x, y }, r.points)) p.push({ x, y });
        return p;
      });
      const p = candidates.find((p) => canOccupy(d, p)) || { x: -1, y: -1 };
      camera.position.set(p.x, elevation() + 1.65, p.y);
      walkYaw = 0;
      walkPitch = 0;
      camera.rotation.order = "YXZ";
      camera.rotation.set(0, 0, 0);
    }
    function mode() {
      const walk = current.current.mode === "walk";
      controls.enabled = !walk;
      if (walk) recover();
      else {
        if (document.pointerLockElement === renderer.domElement)
          document.exitPointerLock();
        reset();
      }
      rebuild();
    }
    const api: SceneAPI = {
      reset,
      capture: () => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL("image/png");
      },
      getView: () => ({
        position: camera.position.toArray() as [number, number, number],
        target: controls.target.toArray() as [number, number, number],
      }),
      setView: (v) => {
        camera.position.fromArray(v.position);
        controls.target.fromArray(v.target);
        camera.lookAt(controls.target);
        if (current.current.mode === "walk") {
          camera.rotation.order = "YXZ";
          walkYaw = camera.rotation.y;
          walkPitch = camera.rotation.x;
        } else controls.update();
      },
      recover,
      exportGLB: async () => {
        // Build every floor afresh (full walls, as in walkthrough), outside
        // the live scene, then hand it to the exporter.
        const floors = current.current.floors ?? [
            { design: current.current.design, elevation: elevation(), name: "Floor" },
          ],
          root = new THREE.Group();
        root.name = "Forma";
        floors.forEach((f, i) => {
          const level = new THREE.Group();
          level.name = f.name;
          level.position.y = f.elevation;
          buildLevel(f.design, level, true, i > 0 ? floorOpenings(floors[i - 1].design) : [], false, i > 0);
          root.add(level);
        });
        // Lamps do not translate between apps; instanced furniture becomes
        // one mesh per item so each piece is its own object in Blender.
        const lights: THREE.Object3D[] = [],
          instanced: THREE.InstancedMesh[] = [];
        root.traverse((o) => {
          if (o instanceof THREE.PointLight) lights.push(o);
          if (o instanceof THREE.InstancedMesh) instanced.push(o);
        });
        lights.forEach((l) => l.removeFromParent());
        const matrix = new THREE.Matrix4();
        for (const im of instanced) {
          const ids: string[] = im.userData.instanceIds ?? [];
          for (let i = 0; i < im.count; i++) {
            const mesh = new THREE.Mesh(im.geometry, im.material);
            im.getMatrixAt(i, matrix);
            mesh.applyMatrix4(matrix);
            mesh.name = ids[i] ?? `${im.name || "item"}-${i}`;
            im.parent!.add(mesh);
          }
          im.removeFromParent();
          im.dispose();
        }
        try {
          return (await new GLTFExporter().parseAsync(root, { binary: true })) as ArrayBuffer;
        } finally {
          disposeGroup(root);
        }
      },
      stats: () => ({
        frames,
        frameTimes: [...frameTimes],
        editMs,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        triangles: renderer.info.render.triangles,
        drawCalls: renderer.info.render.calls,
        camera: camera.position.toArray(),
        mode: current.current.mode,
        renderer: renderer
          .getContext()
          .getParameter(renderer.getContext().RENDERER),
      }),
      probe: (from, to) => {
        content.updateMatrixWorld(true);
        const a = new THREE.Vector3(...from),
          b = new THREE.Vector3(...to),
          ray = new THREE.Raycaster(
            a,
            b.clone().sub(a).normalize(),
            0,
            a.distanceTo(b),
          );
        return ray.intersectObjects(content.children, true).map((h) => ({
          wall: !!h.object.userData.wallUnion,
          entityId:
            h.instanceId !== undefined
              ? h.object.userData.instanceIds[h.instanceId]
              : h.object.userData.entityId || null,
          distance: h.distance,
        }));
      },
    };
    current.current.apiRef.current = api;
    let initialSize = true;
    const resize = new ResizeObserver(() => {
      renderer.setSize(el.clientWidth, el.clientHeight);
      camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
      camera.updateProjectionMatrix();
      if (initialSize) {
        reset();
        initialSize = false;
      }
    });
    resize.observe(el);
    const ray = new THREE.Raycaster();
    let down = { x: 0, y: 0 };
    const pointerDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
    };
    const click = (e: MouseEvent) => {
      if (current.current.mode === "walk") {
        renderer.domElement.requestPointerLock()?.catch(() => {});
        return;
      }
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        camera,
      );
      const hits = ray.intersectObjects([...content.children, ...context.children], true);
      for (const hit of hits) {
        if (
          hit.object.userData.wallUnion &&
          (hit.face?.materialIndex ?? 0) >= hit.object.userData.solidCount
        )
          continue; // a ghost wall: look behind it
        // Another floor (whole-building view or a floor below): go to it.
        let up: THREE.Object3D | null = hit.object;
        while (up && up.userData.levelId === undefined) up = up.parent;
        if (up) {
          if (!current.current.onPickLevel) continue; // context only
          keepCamera = true; // the clicked floor is already in view
          current.current.onPickLevel(up.userData.levelId);
          return;
        }
        let id =
          hit.instanceId !== undefined
            ? hit.object.userData.instanceIds[hit.instanceId]
            : hit.object.userData.entityId;
        if (
          hit.object.userData.wallUnion &&
          (hit.face?.materialIndex ?? 0) >= hit.object.userData.solidCount
        )
          continue; // a ghost wall: pick what is behind it
        if (hit.object.userData.wallUnion) {
          const p = { x: hit.point.x, y: hit.point.z },
            d = current.current.design;
          id = [...d.walls].sort(
            (a, b) =>
              wallProject(d, a, p).dist - wallProject(d, b, p).dist,
          )[0]?.id;
        }
        if (id) {
          current.current.onSelect(id, e.shiftKey);
          return;
        }
      }
      current.current.onSelect("");
    };
    let ignoreFirstLockedMove = true;
    const lockChange = () => {
      ignoreFirstLockedMove = true;
    };
    const mouse = (e: MouseEvent) => {
      if (document.pointerLockElement === renderer.domElement) {
        if (ignoreFirstLockedMove) {
          ignoreFirstLockedMove = false;
          return;
        }
        walkYaw -= e.movementX * 0.002;
        walkPitch = Math.max(
          -1.3,
          Math.min(1.3, walkPitch - e.movementY * 0.002),
        );
      }
    };
    const keyDown = (e: KeyboardEvent) => {
      if (
        e.code === "Escape" &&
        document.pointerLockElement === renderer.domElement
      )
        document.exitPointerLock();
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      keys.add(e.code);
      if (
        current.current.mode === "walk" &&
        [
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "Space",
        ].includes(e.code)
      )
        e.preventDefault();
    };
    const keyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const blur = () => keys.clear();
    renderer.domElement.addEventListener("pointerdown", pointerDown);
    renderer.domElement.addEventListener("click", click);
    document.addEventListener("mousemove", mouse);
    document.addEventListener("pointerlockchange", lockChange);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", blur);
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now(),
        elapsed = now - last,
        dt = Math.min(elapsed / 1000, 0.05);
      last = now;
      if (frames > 10) {
        frameTimes.push(elapsed);
        if (frameTimes.length > 240) frameTimes.shift();
      }
      frames++;
      if (current.current.mode !== "walk") updateGhosts();
      if (current.current.mode === "walk") {
        camera.rotation.order = "YXZ";
        camera.rotation.set(walkPitch, walkYaw, 0);
        let x =
            (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
            (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0),
          z =
            (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) -
            (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0);
        const len = Math.hypot(x, z) || 1,
          speed = (keys.has("ShiftLeft") ? 3 : 1.8) * dt;
        const dx =
            ((x / len) * Math.cos(walkYaw) + (z / len) * Math.sin(walkYaw)) *
            speed,
          dz =
            ((-x / len) * Math.sin(walkYaw) + (z / len) * Math.cos(walkYaw)) *
            speed;
        const d = current.current.design,
          below = current.current.below?.at(-1)?.design,
          p = { x: camera.position.x, y: camera.position.z };
        if (canWalk(d, p, { x: p.x + dx, y: p.y }, 0.18, below))
          camera.position.x += dx;
        const q = { x: camera.position.x, y: camera.position.z };
        if (canWalk(d, q, { x: q.x, y: q.y + dz }, 0.18, below))
          camera.position.z += dz;
        // Stairs: the eye follows the steps; near the top of a flight we
        // move to the floor above, and part-way down an opening to the floor
        // below (the gap between 0.97 and 0.9 stops flip-flopping).
        const at = { x: camera.position.x, y: camera.position.z },
          up = stairAt(d, at),
          down = below ? stairAt(below, at) : null,
          waiting = levelRequest === d;
        if (!waiting && up && up.u >= 0.97 && current.current.onLevelChange?.(1))
          levelRequest = d;
        else if (!waiting && down && down.u < 0.9 && current.current.onLevelChange?.(-1))
          levelRequest = d;
        const lift = up ? up.rise : down ? down.rise - down.height : 0;
        camera.position.y = elevation() + lift + 1.65;
      } else controls.update();
      skySphere.position.copy(camera.position);
      renderer.render(scene, camera);
    };
    engine.current = { rebuild, select, mode };
    rebuild();
    reset();
    animate();
    return () => {
      mounted = false;
      cancelAnimationFrame(raf);
      resize.disconnect();
      controls.dispose();
      document.removeEventListener("mousemove", mouse);
      document.removeEventListener("pointerlockchange", lockChange);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", blur);
      renderer.domElement.removeEventListener("pointerdown", pointerDown);
      renderer.domElement.removeEventListener("click", click);
      disposeGroup(content);
      outlines.traverse((o) => {
        const l = o as THREE.LineSegments;
        l.geometry?.dispose();
        if (l.material) (l.material as THREE.Material).dispose();
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      el.removeChild(renderer.domElement);
      current.current.apiRef.current = null;
      engine.current = null;
    };
  }, []);
  useEffect(() => {
    engine.current?.rebuild();
  }, [props.design, props.elevation, props.below, props.above, props.wallView, props.environment]);
  useEffect(() => {
    engine.current?.rebuild();
  }, [props.customItems]);
  useEffect(() => {
    engine.current?.rebuild();
  }, [props.customMaterials]);
  useEffect(() => {
    engine.current?.select();
  }, [props.selectedIds, props.presentation]);
  useEffect(() => {
    engine.current?.mode();
  }, [props.mode]);
  return <div className="scene-host" ref={host} />;
}
