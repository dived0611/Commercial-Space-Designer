export type CatalogItem = {
  id: string;
  name: string;
  category: string;
  width: number;
  depth: number;
  height: number;
  price: number;
  color: string;
  description: string;
  /** Wall-hung items: height of the underside above the floor (m), at the
   * catalog height; it scales with the item's height. Absent = on the floor. */
  mount?: number;
  /** Snaps to the nearest wall when placed, back against the wall. */
  wall?: boolean;
  /** Context objects (a parked car): shown and collision-checked, but never
   * priced or listed in the schedule. */
  uncosted?: boolean;
};
export const CATALOG: CatalogItem[] = [
  {
    id: "bistro",
    name: "Arc bistro table",
    category: "Tables",
    width: 0.8,
    depth: 0.8,
    height: 0.74,
    price: 28500,
    color: "#b99265",
    description: "Solid oak top / black steel base",
  },
  {
    id: "chair",
    name: "Sora dining chair",
    category: "Seating",
    width: 0.48,
    depth: 0.51,
    height: 0.79,
    price: 16500,
    color: "#af6c4e",
    description: "Bent oak / saddle upholstery",
  },
  {
    id: "lounge",
    name: "Forma lounge chair",
    category: "Seating",
    width: 0.78,
    depth: 0.78,
    height: 0.76,
    price: 48000,
    color: "#b6b39a",
    description: "Sculptural frame / boucle seat",
  },
  {
    id: "banquette",
    name: "Channel banquette",
    category: "Seating",
    width: 2.4,
    depth: 0.72,
    height: 1.05,
    price: 145000,
    color: "#7c8466",
    description: "Channel-stitched moss upholstery",
  },
  {
    id: "stool",
    name: "Palo counter stool",
    category: "Seating",
    width: 0.42,
    depth: 0.42,
    height: 0.76,
    price: 19500,
    color: "#b58b5c",
    description: "Oak seat / slender steel frame",
  },
  {
    id: "communal",
    name: "Gather communal table",
    category: "Tables",
    width: 2.4,
    depth: 0.9,
    height: 0.75,
    price: 89000,
    color: "#c39d72",
    description: "Natural oak / trestle legs",
  },
  {
    id: "counter",
    name: "Linea service counter",
    category: "Counters",
    width: 3,
    depth: 0.85,
    height: 1.05,
    price: 285000,
    color: "#ae8158",
    description: "Fluted oak / limestone worktop",
  },
  {
    id: "island",
    name: "Monolith display island",
    category: "Counters",
    width: 1.6,
    depth: 0.8,
    height: 0.86,
    price: 125000,
    color: "#cbbca4",
    description: "Honed stone / recessed plinth",
  },
  {
    id: "shelf",
    name: "Grid open shelving",
    category: "Displays",
    width: 1.6,
    depth: 0.35,
    height: 2.1,
    price: 68000,
    color: "#a88157",
    description: "Five-tier oak merchandising system",
  },
  {
    id: "rack",
    name: "Rail garment display",
    category: "Displays",
    width: 1.2,
    depth: 0.5,
    height: 1.65,
    price: 34000,
    color: "#595b50",
    description: "Powder-coated rail / oak base",
  },
  {
    id: "pedestal",
    name: "Plinth display pedestal",
    category: "Displays",
    width: 0.55,
    depth: 0.55,
    height: 0.95,
    price: 22000,
    color: "#c6bda9",
    description: "Architectural limestone composite",
  },
  {
    id: "partition",
    name: "Reed slatted divider",
    category: "Partitions",
    width: 1.6,
    depth: 0.16,
    height: 2.2,
    price: 74000,
    color: "#a9835b",
    description: "Open oak slats / freestanding base",
  },
  {
    id: "plant",
    name: "Ficus in clay planter",
    category: "Decor",
    width: 0.6,
    depth: 0.6,
    height: 1.65,
    price: 18500,
    color: "#607254",
    description: "Indoor ficus / handmade terracotta",
  },
  {
    id: "rug",
    name: "Weave area rug",
    category: "Decor",
    width: 2.4,
    depth: 1.8,
    height: 0.012,
    price: 32000,
    color: "#cfbd9d",
    description: "Flat-woven wool / natural sand",
  },
  {
    id: "lamp",
    name: "Halo floor light",
    category: "Decor",
    width: 0.42,
    depth: 0.42,
    height: 1.7,
    price: 27500,
    color: "#b8a783",
    description: "Brass stem / opal globe",
  },
  {
    id: "bench",
    name: "Studio oak bench",
    category: "Seating",
    width: 1.6,
    depth: 0.4,
    height: 0.46,
    price: 39000,
    color: "#b9976d",
    description: "Solid oak / softened edges",
  },
  {
    // Rises toward the plan's "up" arrow (local -depth). Its height is set to
    // the floor-to-floor height when placed, and it opens the floor above.
    id: "stair",
    name: "Straight oak staircase",
    category: "Stairs",
    width: 1.1,
    depth: 4.2,
    height: 3,
    price: 480000,
    color: "#b9976d",
    description: "17 risers / opens the floor above",
  },
];
export const STAIR_ID = "stair";
CATALOG.push(
  {
    id: "stairL",
    name: "L-shaped staircase",
    category: "Stairs",
    width: 2.6,
    depth: 3.4,
    height: 3,
    price: 620000,
    color: "#b9976d",
    description: "Quarter turn with landing / opens the floor above",
  },
  {
    id: "stairU",
    name: "U-shaped staircase",
    category: "Stairs",
    width: 2.1,
    depth: 3.0,
    height: 3,
    price: 690000,
    color: "#b9976d",
    description: "Half turn with landing / opens the floor above",
  },
  {
    id: "stairSpiral",
    name: "Spiral staircase",
    category: "Stairs",
    width: 1.6,
    depth: 1.6,
    height: 3,
    price: 540000,
    color: "#b9976d",
    description: "Steel column / oak treads / round opening",
  },
  {
    // A lift shaft one storey tall (set to floor-to-floor when placed); it
    // opens the floor above, so repeated floors make one continuous shaft.
    id: "elevator",
    name: "Elevator",
    category: "Stairs",
    width: 2.0,
    depth: 2.2,
    height: 3,
    price: 3800000,
    color: "#cfcac0",
    description: "8 persons / shaft and doors / opens the floor above",
  },
);
export const isElevator = (id: string) => id === "elevator";

// Kitchen: fronts face +z (the plan's "down" at rotation 0); worktops at 0.9 m
// so base units, sink, range and dishwasher line up in a run.
CATALOG.push(
  {
    id: "kbase",
    name: "Base cabinet",
    category: "Kitchen",
    width: 0.6,
    depth: 0.6,
    height: 0.9,
    price: 42000,
    color: "#e4dccb",
    description: "Drawer over door / quartz worktop",
  },
  {
    id: "kwall",
    name: "Wall cabinet",
    category: "Kitchen",
    width: 0.8,
    depth: 0.35,
    height: 2.2,
    mount: 1.45,
    price: 36000,
    color: "#e4dccb",
    description: "Two doors / hung 1.45 m above the floor",
  },
  {
    id: "ksink",
    name: "Sink unit",
    category: "Kitchen",
    width: 1.0,
    depth: 0.6,
    height: 0.9,
    price: 98000,
    color: "#e4dccb",
    description: "Undermount steel basin / brass tap",
  },
  {
    id: "krange",
    name: "Range cooker",
    category: "Kitchen",
    width: 0.6,
    depth: 0.6,
    height: 0.9,
    price: 145000,
    color: "#c8cbc5",
    description: "Four-burner glass hob / fan oven",
  },
  {
    id: "kfridge",
    name: "Tall fridge freezer",
    category: "Kitchen",
    width: 0.7,
    depth: 0.7,
    height: 2.0,
    price: 189000,
    color: "#c8cbc5",
    description: "Brushed steel / bottom freezer",
  },
  {
    id: "kdish",
    name: "Dishwasher",
    category: "Kitchen",
    width: 0.6,
    depth: 0.6,
    height: 0.9,
    price: 89000,
    color: "#c8cbc5",
    description: "Under-counter / steel front",
  },
  {
    id: "khood",
    name: "Cooker hood",
    category: "Kitchen",
    width: 0.6,
    depth: 0.5,
    height: 2.4,
    mount: 1.6,
    price: 69000,
    color: "#c8cbc5",
    description: "Chimney hood / hung over the range",
  },
  {
    id: "kisland",
    name: "Kitchen island",
    category: "Kitchen",
    width: 1.8,
    depth: 0.9,
    height: 0.92,
    price: 245000,
    color: "#b9976d",
    description: "Oak base / quartz top / seating overhang",
  },
);
// Bedroom and bathroom: fronts face +z, backs (headboard, cistern, mirror,
// tap wall) at -z so the back goes against a wall at rotation 0.
const room = (
  category: "Bedroom" | "Bathroom",
  id: string,
  name: string,
  [width, depth, height]: [number, number, number],
  price: number,
  color: string,
  description: string,
  mount?: number,
): CatalogItem => ({ id, name, category, width, depth, height, price, color, description, ...(mount ? { mount } : {}) });
CATALOG.push(
  room("Bedroom", "bed2", "Double bed", [1.6, 2.1, 1.0], 129000, "#c9b9a0", "Upholstered headboard / linen bedding"),
  room("Bedroom", "bed1", "Single bed", [0.95, 2.05, 0.95], 69000, "#a9b49a", "Oak frame / linen bedding"),
  room("Bedroom", "nightstand", "Nightstand", [0.5, 0.4, 0.55], 19000, "#b9976d", "Oak / one drawer"),
  room("Bedroom", "wardrobe", "Wardrobe", [1.2, 0.6, 2.2], 115000, "#e4dccb", "Two doors / hanging rail and shelf"),
  room("Bedroom", "dresser", "Chest of drawers", [0.9, 0.48, 0.85], 52000, "#b9976d", "Oak / four drawers"),
  room("Bedroom", "desk", "Writing desk", [1.2, 0.6, 0.75], 48000, "#b9976d", "Oak top / slim steel legs"),
  room("Bedroom", "deskchair", "Desk chair", [0.55, 0.55, 0.95], 26000, "#7c8466", "Swivel / five-star base"),
  room("Bathroom", "toilet", "Toilet", [0.38, 0.68, 0.8], 42000, "#f2f1ec", "Close-coupled / soft-close seat"),
  room("Bathroom", "vanity", "Vanity with mirror", [0.8, 0.48, 1.95], 76000, "#b9976d", "Oak cabinet / ceramic basin / mirror"),
  room("Bathroom", "shower", "Walk-in shower", [0.9, 0.9, 2.05], 135000, "#f2f1ec", "Low tray / glass screen / rain head"),
  room("Bathroom", "bathtub", "Bathtub", [1.7, 0.75, 0.58], 118000, "#f2f1ec", "Acrylic / wall-side tap"),
  room("Bathroom", "towelrad", "Towel radiator", [0.5, 0.1, 1.4], 24000, "#d7dad6", "Chrome ladder / wall-hung", 0.2),
);
// Living room and dining: seats and screens face +z, backs at -z.
const living = (
  category: "Living" | "Dining",
  id: string,
  name: string,
  [width, depth, height]: [number, number, number],
  price: number,
  color: string,
  description: string,
): CatalogItem => ({ id, name, category, width, depth, height, price, color, description });
CATALOG.push(
  living("Living", "sofa3", "Three-seat sofa", [2.2, 0.95, 0.85], 189000, "#a7a08c", "Deep seat / linen upholstery"),
  living("Living", "sofaL", "Corner sofa", [2.8, 2.0, 0.85], 289000, "#a7a08c", "L-shaped / chaise on the right"),
  living("Living", "coffee", "Coffee table", [1.1, 0.6, 0.4], 39000, "#b9976d", "Oak top / lower shelf"),
  living("Living", "sidetable", "Side table", [0.45, 0.45, 0.55], 16000, "#3e4239", "Round / steel and oak"),
  living("Living", "tvunit", "TV unit with TV", [1.8, 0.42, 1.25], 135000, "#b9976d", "Low oak cabinet / 55-inch screen"),
  living("Living", "bookcase", "Bookcase", [1.0, 0.35, 2.0], 56000, "#b9976d", "Five shelves / books and plants"),
  living("Living", "rugRound", "Round rug", [2.0, 2.0, 0.012], 38000, "#cdbb98", "Hand-tufted wool"),
  living("Dining", "dtable4", "Dining table for 4", [1.4, 0.85, 0.75], 89000, "#b9976d", "Solid oak / tapered legs"),
  living("Dining", "dtable6", "Dining table for 6", [2.0, 0.95, 0.75], 129000, "#b9976d", "Solid oak / tapered legs"),
  living("Dining", "sideboard", "Sideboard", [1.6, 0.45, 0.8], 98000, "#b9976d", "Three doors / brass handles"),
);
// Wall decor: thin items whose back (-z) goes against a wall.
CATALOG.push(
  { id: "curtains", name: "Curtains", category: "Wall decor", width: 1.8, depth: 0.14, height: 2.7, price: 34000, color: "#cfc3a8", description: "Floor-length linen / brass rod", wall: true },
  { id: "blind", name: "Roller blind", category: "Wall decor", width: 1.4, depth: 0.07, height: 2.4, mount: 0.9, price: 16000, color: "#e6dfcf", description: "Light-filtering / slim cassette", wall: true },
  { id: "mirrorWall", name: "Wall mirror", category: "Wall decor", width: 0.7, depth: 0.04, height: 1.95, mount: 0.75, price: 22000, color: "#b9976d", description: "Oak frame / full height", wall: true },
  { id: "mirrorRound", name: "Round mirror", category: "Wall decor", width: 0.7, depth: 0.04, height: 2.0, mount: 1.3, price: 18000, color: "#b39a62", description: "Brass frame / 70 cm", wall: true },
  { id: "artwork", name: "Framed artwork", category: "Wall decor", width: 1.0, depth: 0.04, height: 2.0, mount: 1.3, price: 26000, color: "#3e4239", description: "Abstract print / black frame", wall: true },
);
// Garden and outdoor. Lawn and deck are flat (< 6 cm), so they never block
// walking or clash with what stands on them, like rugs.
const garden = (id: string, name: string, [width, depth, height]: [number, number, number], price: number, color: string, description: string): CatalogItem => ({
  id, name, category: "Garden", width, depth, height, price, color, description,
});
CATALOG.push(
  garden("tree", "Shade tree", [2.6, 2.6, 4.6], 85000, "#6f8a52", "Deciduous / broad canopy"),
  garden("olive", "Olive tree in pot", [1.1, 1.1, 2.3], 42000, "#8e9c78", "Silver foliage / terracotta pot"),
  garden("hedge", "Hedge", [1.6, 0.6, 1.1], 18000, "#5f7a46", "Clipped boxwood"),
  garden("lawn", "Lawn", [4.0, 4.0, 0.02], 24000, "#8fb27a", "Turf, 4 x 4 m"),
  garden("deck", "Wooden deck", [3.0, 3.0, 0.05], 96000, "#b9976d", "Hardwood boards / terrace"),
  garden("pool", "Pool", [4.0, 2.5, 0.4], 920000, "#5fa8c6", "Raised plunge pool / stone coping"),
  garden("lounger", "Sun lounger", [0.7, 1.95, 0.75], 38000, "#e9e3d6", "Teak frame / outdoor cushion"),
  garden("gardenBench", "Garden bench", [1.5, 0.6, 0.85], 34000, "#b9976d", "Teak slats / cast legs"),
  garden("umbrellaTable", "Table with umbrella", [1.0, 1.0, 2.5], 56000, "#e3d7bc", "Round teak table / 2.6 m parasol"),
);
// Office: desks and chairs face +z (the user sits on the +z side).
const office = (id: string, name: string, [width, depth, height]: [number, number, number], price: number, color: string, description: string, extra: Partial<CatalogItem> = {}): CatalogItem => ({
  id, name, category: "Office", width, depth, height, price, color, description, ...extra,
});
CATALOG.push(
  office("officeDesk", "Office desk", [1.6, 0.8, 1.2], 72000, "#e9e6dc", "Drawer pedestal / 27-inch monitor"),
  office("benchDesk", "Double bench desk", [1.6, 1.6, 1.2], 138000, "#e9e6dc", "Two facing workplaces / screen divider"),
  office("meetingTable", "Meeting table", [2.4, 1.1, 0.75], 119000, "#b9976d", "Seats 6-8 / cable box"),
  office("officeChair", "Office chair", [0.65, 0.65, 1.05], 39000, "#3e4239", "Mesh back / armrests / swivel"),
  office("fileCabinet", "Filing cabinet", [0.45, 0.6, 1.3], 29000, "#cfd2cc", "Four drawers / steel"),
  office("storageCabinet", "Storage cabinet", [1.0, 0.45, 2.0], 54000, "#e9e6dc", "Two doors / adjustable shelves"),
  office("whiteboard", "Whiteboard", [1.8, 0.05, 2.1], 21000, "#f7f7f4", "Magnetic / pen tray", { mount: 0.9, wall: true }),
);
// People: scale figures for the 3D view. They cost nothing, never count in
// quantities, and never clash with furniture (a seated figure sits on a chair).
const person = (id: string, name: string, [width, depth, height]: [number, number, number], color: string, description: string): CatalogItem => ({
  id, name, category: "People", width, depth, height, price: 0, color, description,
});
CATALOG.push(
  person("personStanding", "Standing person", [0.5, 0.3, 1.75], "#8a9a86", "Scale figure / 1.75 m"),
  person("personWalking", "Walking person", [0.5, 0.6, 1.7], "#a08c74", "Scale figure / mid-stride"),
  person("personSeated", "Seated person", [0.5, 0.6, 1.3], "#7f8fa0", "Place on a chair or sofa"),
  person("personChild", "Child", [0.36, 0.24, 1.2], "#b39a7a", "Scale figure / 1.20 m"),
);
// Garage: the car faces +z (its bonnet toward the plan's +y at rotation 0).
const garage = (id: string, name: string, [width, depth, height]: [number, number, number], price: number, color: string, description: string, extra: Partial<CatalogItem> = {}): CatalogItem => ({
  id, name, category: "Garage", width, depth, height, price, color, description, ...extra,
});
CATALOG.push(
  garage("car", "Car", [1.85, 4.6, 1.45], 0, "#4f6b7a", "Family saloon / for scale, not costed", { uncosted: true }),
  garage("bicycle", "Bicycle", [0.6, 1.75, 1.05], 45000, "#2f6f86", "City bike / steel frame"),
  garage("workbench", "Workbench", [1.8, 0.7, 0.92], 42000, "#b9976d", "Beech top / steel frame / vice"),
  garage("toolWall", "Pegboard tool wall", [1.6, 0.05, 2.0], 12000, "#d9cdb3", "Pegboard with hand tools", { mount: 1.0, wall: true }),
  garage("garageShelf", "Garage shelving", [1.2, 0.5, 1.9], 18000, "#9aa09a", "Steel rack / storage boxes"),
  garage("toolChest", "Rolling tool chest", [0.7, 0.46, 1.0], 39000, "#b3392f", "Seven drawers / castors"),
);
// Laundry: appliances face +z.
const laundry = (id: string, name: string, [width, depth, height]: [number, number, number], price: number, color: string, description: string): CatalogItem => ({
  id, name, category: "Laundry", width, depth, height, price, color, description,
});
CATALOG.push(
  laundry("washer", "Washing machine", [0.6, 0.6, 0.85], 59000, "#f2f2ee", "Front loader / 8 kg"),
  laundry("dryer", "Tumble dryer", [0.6, 0.6, 0.85], 54000, "#f2f2ee", "Heat pump / 8 kg"),
  laundry("washerDryer", "Stacked washer and dryer", [0.6, 0.65, 1.75], 109000, "#f2f2ee", "Washer below / dryer above"),
  laundry("utilitySink", "Utility sink", [0.6, 0.5, 0.9], 32000, "#e9e6dc", "Deep basin / cabinet below"),
  laundry("ironingBoard", "Ironing board", [1.3, 0.38, 0.9], 6500, "#c9d3d8", "Folding / steam iron"),
  laundry("laundryBasket", "Laundry basket", [0.5, 0.35, 0.55], 3500, "#c9a77b", "Woven / folded towels"),
);
// Balcony: a slab whose top is the floor level (it is flat, so things stand
// on it without clashing) and railings that run along their width.
const balcony = (id: string, name: string, [width, depth, height]: [number, number, number], price: number, color: string, description: string): CatalogItem => ({
  id, name, category: "Balcony", width, depth, height, price, color, description,
});
CATALOG.push(
  balcony("balconySlab", "Balcony slab", [3.0, 1.5, 0.02], 210000, "#d9d6cc", "Precast concrete / place outside a wall"),
  balcony("glassRailing", "Glass railing", [2.0, 0.08, 1.05], 68000, "#bfd7dc", "Frameless glass / steel handrail"),
  balcony("steelRailing", "Steel railing", [2.0, 0.06, 1.05], 42000, "#3e4239", "Vertical bars / flat handrail"),
);
export const BALCONY_IDS = new Set(
  CATALOG.filter((c) => c.category === "Balcony").map((c) => c.id),
);
/** Railings join at corners, so two railings never clash. */
export const isRailing = (id: string) => id === "glassRailing" || id === "steelRailing";
export const GARAGE_IDS = new Set(
  CATALOG.filter((c) => c.category === "Garage").map((c) => c.id),
);
export const LAUNDRY_IDS = new Set(
  CATALOG.filter((c) => c.category === "Laundry").map((c) => c.id),
);
export const PEOPLE_IDS = new Set(
  CATALOG.filter((c) => c.category === "People").map((c) => c.id),
);
export const isPerson = (id: string) => PEOPLE_IDS.has(id);
/** People and context objects (the car) are never priced or scheduled. */
export const isUncosted = (id: string) =>
  isPerson(id) || !!CATALOG.find((c) => c.id === id)?.uncosted;
export const OFFICE_IDS = new Set(
  CATALOG.filter((c) => c.category === "Office").map((c) => c.id),
);
export const GARDEN_IDS = new Set(
  CATALOG.filter((c) => c.category === "Garden").map((c) => c.id),
);
export const WALL_DECOR_IDS = new Set(
  CATALOG.filter((c) => c.category === "Wall decor").map((c) => c.id),
);
// Existing wall-hung items snap to walls too.
for (const id of ["kwall", "khood", "towelrad"]) {
  const c = CATALOG.find((c) => c.id === id);
  if (c) c.wall = true;
}
export const LIVING_IDS = new Set(
  CATALOG.filter((c) => c.category === "Living" || c.category === "Dining").map((c) => c.id),
);
export const BED_BATH_IDS = new Set(
  CATALOG.filter((c) => c.category === "Bedroom" || c.category === "Bathroom").map((c) => c.id),
);
export const KITCHEN_IDS = new Set(
  CATALOG.filter((c) => c.category === "Kitchen").map((c) => c.id),
);
export type CustomCatalogItem = CatalogItem & { glbDataUrl: string };

export type CustomMaterial = {
  id: string;
  name: string;
  color: string;
  roughness: number;
  metalness: number;
  pattern: "plain";
  price: number;
  imageDataUrl: string;
};

export const CUSTOM_MATERIALS: CustomMaterial[] = [];

export function loadCustomMaterials(): CustomMaterial[] {
  try {
    const saved = localStorage.getItem("forma-custom-materials");
    if (saved) return JSON.parse(saved);
  } catch { /* ignore */ }
  return [];
}

export function saveCustomMaterials(items: CustomMaterial[]): void {
  localStorage.setItem("forma-custom-materials", JSON.stringify(items));
}

export const CUSTOM_CATALOG: CatalogItem[] = [];

export function loadCustomCatalog(): CustomCatalogItem[] {
  try {
    const saved = localStorage.getItem("forma-custom-catalog");
    if (saved) return JSON.parse(saved);
  } catch { /* ignore */ }
  return [];
}

export function saveCustomCatalog(items: CustomCatalogItem[]): void {
  localStorage.setItem("forma-custom-catalog", JSON.stringify(items));
}

export const MATERIALS = [
  {
    id: "oak",
    name: "Natural oak",
    color: "#bc9871",
    roughness: 0.72,
    metalness: 0,
    pattern: "wood",
    price: 6500,
  },
  {
    id: "terrazzo",
    name: "Warm terrazzo",
    color: "#dbd3bf",
    roughness: 0.78,
    metalness: 0,
    pattern: "terrazzo",
    price: 7800,
  },
  {
    id: "stone",
    name: "Ivory limestone",
    color: "#d6d0bd",
    roughness: 0.85,
    metalness: 0,
    pattern: "tile",
    price: 9200,
  },
  {
    id: "plaster",
    name: "Linen plaster",
    color: "#e9e4d8",
    roughness: 0.94,
    metalness: 0,
    pattern: "plain",
    price: 2400,
  },
  {
    id: "sage",
    name: "Sage mineral",
    color: "#8b967b",
    roughness: 0.91,
    metalness: 0,
    pattern: "plain",
    price: 2800,
  },
  {
    id: "clay",
    name: "Terracotta",
    color: "#b57659",
    roughness: 0.88,
    metalness: 0,
    pattern: "tile",
    price: 4600,
  },
  {
    id: "charcoal",
    name: "Graphite",
    color: "#454b46",
    roughness: 0.83,
    metalness: 0.05,
    pattern: "plain",
    price: 2800,
  },
  {
    id: "cream",
    name: "Chalk white",
    color: "#f1eee5",
    roughness: 0.94,
    metalness: 0,
    pattern: "plain",
    price: 2200,
  },
];
