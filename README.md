# Forma

**Space to imagine.** A local-first, browser-based commercial interior designer built with React, TypeScript, SVG, and Three.js. The starting cafe is an editable spatial document, not a rendered backdrop.

> Originally published by [h4ni0](https://github.com/h4ni0). Extended by [dived0611](https://github.com/dived0611) with multi-floor support, stairs, curved walls, plan tracing, per-room finishes and PDF client sheets.

## Start

Requires Node.js 20.19+ (verified with Node 24) and a recent WebGL2-capable browser.

```sh
npm install && npm start
```

Open **http://localhost:5185**. This one command starts the complete application. There is no backend, account, API key, vendor connection, or remote computation. After installation, `npm start` and all core editing work without internet access. The application loads no external textures, fonts, images, or asset servers.

For a LAN demo, open the server's IP address with the same port. Geometry IDs use `crypto.getRandomValues`, so object creation also works on plain HTTP origins where `crypto.randomUUID` is unavailable.

For a production bundle: `npm run build`. Serve it with `npm run preview`, also on port 5185; stop the development server first or pass `-- --port 5186`.

## Design Workflow

- The Sunday Cafe opens in linked 2D/3D view: 80 m2, a service counter, open back-bar shelving, six bistro tables, dining chairs, a banquette, stools, plants, and pendant lighting.
- **Workspace** or the project title opens the editable examples: the cafe, a 69 m2 L-shaped boutique, a 48 m2 exhibition booth, and a blank project. Each furnished example has two independent alternatives and its own arrangement and finishes.
- Pick a catalog item, then click in the plan. There are 91 distinct procedural catalog items across seating, tables, counters, displays, partitions, decor, wall decor, office, garden, living room, dining, kitchen, bedroom, bathroom, garage, laundry, balcony, stairs and people.
- **Office:** office desk (drawer pedestal, monitor, keyboard), double bench desk with a fabric divider, meeting table, office chair, filing cabinet, storage cabinet and a wall-snapping whiteboard. Users sit on the front (+y at rotation 0) side.
- **Colour per object:** select a built-in item and pick a **Colour** (ten quick swatches, the rainbow button for any colour, **Reset** for the catalog colour). It recolours the item's main finish in 3D: the part in the catalog colour (upholstery, car paint, appliance body, clothing) or, when there is none, its largest part (a table top or steel frame); other parts keep their materials. The plan symbol and the SVG footprint use the colour too. Saved per item (`color`, optional hex), copied by Duplicate, undoable; it never changes the price. Uploaded GLB objects keep their own colours.
- **Balcony:** a **balcony slab** (precast concrete, 3 × 1.5 m to start; resize it) whose top is the floor level, so place it outside a wall on an upper floor and it lines up with that floor; it is flat, so railings and furniture stand on it without clashes. **Glass railing** (frameless panels about 1 m wide, 1.05 m high, steel handrail) and **steel railing** (vertical bars) run along their width: set the width to the edge length and rotate 90° for the sides. Two railings never clash with each other, so they can meet at corners. Pair a balcony with a sliding door. A walkthrough is not stopped at a balcony edge.
- **Garage:** a car (a smooth saloon with glass, alloy wheels, lights and mirrors; its bonnet faces +y at rotation 0), bicycle, workbench with a vice, a wall-snapping pegboard with hand tools (hung at 1 m, above the workbench), steel shelving with storage boxes and a rolling tool chest. The car is a context object: it is collision-checked and blocks walking like furniture, but it is never priced or listed in the schedule (the catalog shows "Not costed").
- **Laundry:** front-loading washing machine, tumble dryer, stacked washer and dryer, utility sink with a deep basin, ironing board with an iron, and a laundry basket. Fronts face +y at rotation 0.
- **People:** standing, walking and seated figures and a child, so clients can read the scale in 3D. They face +y at rotation 0; put a seated figure on a chair or sofa with the same rotation. People are never priced or listed in the schedule, never clash with furniture and do not block the walkthrough.
- **Garden:** shade tree, olive tree in a pot, hedge, lawn, wooden deck (terrace), raised plunge pool, sun lounger, garden bench and a table with an umbrella. Place them outside the walls; the 3D ground sits just under floor level so they stand on it. Lawn and deck are flat (under 6 cm), so they never block walking or clash with what stands on them.
- **Wall decor:** curtains (pleated panels on a rod), roller blind, wall mirror, round mirror and framed artwork. Wall pieces (these, plus kitchen wall cabinets, the cooker hood and the towel radiator) **snap to the nearest wall within 1.2 m when placed**, back against the wall face and facing the room; drag or rotate them afterwards as usual.
- **Living room:** three-seat sofa, corner sofa (chaise on the right), coffee table, round side table, TV unit with a 55-inch screen, bookcase and a round rug (a flat rug never blocks walking or clashes with what stands on it). **Dining:** tables for four and six, and a sideboard; the existing dining chairs, lounge chair and floor lamp complete these rooms.
- **Bedroom:** double bed, single bed, nightstand (with lamp), wardrobe, chest of drawers, writing desk and desk chair. **Bathroom:** toilet, vanity with mirror, walk-in shower, bathtub and a wall-hung towel radiator. Like kitchen units, their backs (headboard, cistern, mirror, taps) sit at the top of the plan symbol at rotation 0, so rotate with R to put the back against a wall.
- **Kitchen:** base cabinet, wall cabinet, sink unit, range cooker, tall fridge freezer, dishwasher, cooker hood and island. Worktops line up at 0.9 m; fronts face the plan's downward direction at rotation 0 (rotate with R). Wall cabinets and the hood hang above the floor (they are drawn dashed in the plan), so a wall cabinet over a base unit or the hood over the range is not reported as a clash: collision checks compare height ranges as well as footprints.
- Select in either view. The same entity is selected in the other view and inspector. A mobile selection opens a dismissible inspector drawer.
- **Curved walls:** select a wall and drag the diamond handle at its middle to bend it into an arc (drag back to the line to straighten), or type an exact **Curve** in the inspector (signed distance in meters from the straight line to the middle of the arc). Room areas, the 3D walls, doors and windows, collisions, walking, wall-finish quantities and the SVG/PDF exports all follow the curve; the plan shows the length along the curve. Editing a curved wall's length keeps its shape.
- Select a wall to enter its exact length, thickness, height, endpoints, and finish. Length editing moves its end vertex along its current direction. Every wall sharing that vertex follows. Openings retain their explicit host-relative offsets.
- **Window styles:** select a window and choose **Standard** (two panes), **Picture** (one large pane), **Grid** (divided panes) or **Round** (a circular pane; the rest of the rectangular hole is filled with wall). **Curtain** makes a glass façade: slim dark aluminium posts about every 1.2 m, a transom and tinted glass; choosing it makes the window floor-to-ceiling and, when nothing else is on the wall, the full wall length (5 cm from each end). **Floor-to-ceiling** sets the sill to 0 and the height to the wall height minus 0.2 m. Older projects open with standard windows.
- **Door styles:** select a door and choose **Single**, **Double** (two half-width leaves), **Glass** (oak frame, glass panel) or **Sliding** (a panel that slides along the wall on a top track). For a sliding door the **Open** slider sets how far it is open (stored as 0-90 in the door's angle); it has no swing, so nothing in front of it is flagged, and walkthrough passes only through the open part. **Garage** is an up-and-over sectional door: choosing it widens the opening to 2.5 m where the wall allows (at least 2.1 m high) and shuts it; **Open** raises it, and the open part runs flat under the head on ceiling tracks. It always opens into the room (the side of the wall with a room), whichever way the wall was drawn; the plan shows the overhead run dashed. It needs no floor clearance, and walkthrough passes only once at least 1.9 m of the opening is clear. Older projects open with single doors. Every style uses the same door rate.
- Use **Door** or **Window**, then click a host wall. Inspect width, height, offset, sill elevation, and door angle. Holes, reveals, frames, glazing, and door leaves are real geometry. No opening is painted onto a solid wall.
- **Finishes** changes actual scene materials and sets that finish's sample rate. Rates can then be independently overridden in **View schedule**. **Per-wall finishes:** select a wall (Shift-click for several) and pick a wall finish; only those walls change, and **Use the default wall finish** puts them back. With no wall selected, a wall finish sets the default: walls still on the old default follow it on every floor, walls with their own finish keep it. Wall finishes are visual; the wall cost rate is a single explicitly editable project-wide rate. **Per-room floors:** click a room's floor (2D or 3D) and pick a floor finish to change only that room; **Use the default floor** removes the override. With no room selected, the floor finish sets the default for every room without its own. A room with its own floor is priced at that finish's sample rate; all other rooms use the editable default floor rate. **View schedule** lists each room-floor line.
- **Time of day:** under Atmosphere, switch from **Studio light** (the fixed, even sun of older projects) to **Time of day** and drag the slider from 05:00 to 21:00. The sun rises in the east around 05:00, is due south and 65° high at noon and sets in the west around 19:00 (north is up in the plan), so shadows move across the room; dawn and evening light is warm and the sky turns peach, and after sunset the sky goes dark and only the lamps light the space. It is a simple summer day for mood and presentation, not a solar study for a real location. Saved with the design (`lighting.sunHour`, optional) and undoable.
- **Lighting** controls daylight, interior output, exposure, and lamp placement. Three lamp types: **Pendant** (on a cord), **Ceiling light** (flush disc at the ceiling) and **Wall lamp** (a sconce that snaps to the nearest wall face within 0.8 m, at 1.8 m, facing the room). Choose the type in the Lighting tab before placing, or change it in the lamp's panel; older projects open with pendants. Lamps cast shadows and floor slabs block light, so a lamp lights only its own floor and room (walls block it too); up to 16 lamps per view cast shadows, the edited floor's first. Select a pendant to edit its position, elevation, intensity, and color.
- The camera button saves the actual view in the current alternative. **Present** removes studio chrome; saved views and current-scene PNG capture remain available.
- **Align and space evenly:** select two or more objects (Shift-click) and the panel shows **Align** (left, centre, right, top, middle, bottom edges) and, from three objects, **Space evenly** **Across** or **Down** (equal gaps; the two outermost objects stay). It moves furniture and lamps only; edges use each object's turned footprint, lamps are points. One undo step each.
- The alternative **+** duplicates the entire current design. **Compare** shows measured plans, quantities, complete costs, and deltas against the first alternative. Alternative names are editable there.
- **Wall elevation:** select a wall and click **Elevation** to see it straight on, as a drawing: the wall in its finish colour, doors in their style (a garage door shows how far it is open), windows with their panes, every object within 1.0 m of that face at its real height (wall cabinets, mirrors and the pegboard hang where they are mounted; far objects are drawn behind near ones) and wall lamps, with the overall length, the height and each opening's width × height. It opens from the room side; **Other side** turns it round (mirrored). **Download SVG** saves it (1:20 at native size). A curved wall is shown unrolled at its arc length. Furniture shows as its outline box, not its detailed shape.
- **Measure** (ruler icon, M): press and drag anywhere in the plan to read a distance to the millimetre. It snaps like wall drawing and changes nothing in the design; the last line stays until the next measurement, a tool change, or Escape.
- **Dimension lines** (double-arrow icon, D): press and drag to add a dimension that **stays** on the plan, showing its length to the centimetre ("4.20 m"). It snaps like Measure; draw as many as you need, then Escape. Click a line to select it: drag to move it, set its **Length** in the panel (the end point moves along the line), Duplicate or Delete it. Dimension lines are saved per floor in the project (`dimensions`, optional), are undoable, and appear in the SVG export and the printed client sheet. They are notes, not constraints: moving a wall later does not move them.
- **Plan image underlay** (image icon in the toolbar): upload a PNG/JPG/WEBP of an existing plan. Click **Set scale**, click both ends of a dimension you know on the image, and type its real length; the first click stays fixed. **Move** drags the image to line it up, then drag walls over it with **Draw wall**. Opacity, hide, lock, replace, and remove are in the same panel.
- **Seat count:** each room's plan label shows its seats ("80.00 m² · 14 seats"). The space panel shows the seats of the whole design (all floors), or of the selected room with its floor area per seat ("5.7 m²/seat"), and the client sheet lists seats per room and in total. Chairs, stools, lounge chairs, desk and office chairs and sun loungers seat 1, a corner sofa 5; banquettes (0.6 m per seat), benches and garden benches (0.5 m) and the three-seat sofa (0.7 m) count by their current width, at least 1. A seat belongs to the room containing its centre; seats outside every room still count in the total. Tables, people figures and uploaded objects seat nobody. This is a furniture count, not a building-code occupancy calculation.
- **Room types:** select a room and choose its **Room type** (Living room, Kitchen, Dining, Bedroom, Bathroom, Office, Hallway, Storage, Outdoor, Shop, Café). The plan tints the room and shows the type next to its area; an unnamed room takes the type's name ("Bedroom 2"). The client sheet lists each room's type and the area per type. Types are stored per floor (`roomTypes`, keyed by room ID; optional in project files).
- **Elevator** (in **Stairs**): a 2.0 × 2.2 m lift shaft with concrete walls, steel double doors (front, +y at rotation 0), a floor indicator and a call button. Like a staircase its height is set to the floor-to-floor height when placed, and it cuts its footprint out of the floor above (shown as *Lift shaft* in that floor's plan), so a repeated floor gives one continuous shaft. It is solid for walking; the walkthrough does not ride it (use stairs, or switch floors).
- **Towers:** the **Repeat floor** button (layers icon in the floor bar) stacks copies of the floor you are editing straight on top of it (it asks how many): walls, doors and windows, furniture, lamps, dimension lines and room names, finishes and types, all with new IDs. Floors with their default "Floor n" name are renumbered; renamed floors ("Roof") keep their names and stay on top. One undo removes all the copies. With more than six floors the floor bar becomes a compact picker (▼ floor ▲ and a rename button). In 3D, floors more than two below the edited one are drawn as shells (slabs, walls, doors and windows, no furniture or lamps) to stay fast.
- **Floors:** the floor bar in the toolbar (**Ground**, **Floor 1**, ...) switches the floor you edit. **+** adds a floor on top; double-click a floor to rename it; the trash icon deletes the current upper floor (undoable). The floor below is drawn faded in the plan and its corners are snap targets, and an empty floor offers **Copy walls from** the floor below. In 3D, floors below are stacked under the edited one and floors above are hidden. Each floor's 0.13 m slab rests on the tallest walls of the floor below (floor-to-floor = tallest wall + 0.13 m), so no floor surface coincides with a wall top. Every door has a 12 mm stone threshold across the full wall thickness. Walkthrough walks the edited floor. **Stairs:** four types in the **Stairs** category: straight, **L-shaped** (quarter turn with a landing), **U-shaped** (half turn with a landing) and **spiral** (oak treads around a steel column). Place one on a floor; it rises along its **UP** arrow, its height is set to that floor's floor-to-floor height (tallest wall + 0.13 m slab) when placed, and it cuts an opening of its own shape in the floor above (L-shaped for an L stair, round for a spiral), shown as *Stairs from below* in that floor's plan. In **Walkthrough**, walk onto a staircase from its bottom end and keep going: eye height follows the steps and, at the top, the walkthrough moves to the floor above; walk back into the opening from its top end to go down. Flights can only be entered or left at their ends (the sides are a drop).
- **Your projects:** every project you start, open or import is kept in the **Workspace** (project title or **+**) under **Your projects**, with a 3D thumbnail, last edit time, floors and area; **Open**, **Duplicate** or **Delete** it there. Starting a new project adds it to the list instead of replacing the current one. Autosave writes the open project into this browser's library; **Export > Editable project** is the portable backup. A project saved by an older version is moved into the library automatically.
- **Concepts:** **+** next to the concept tabs duplicates the current concept (every floor); the trash icon deletes the current concept (undoable; the last concept cannot be deleted).

## Controls

| Action                         | Control                                               |
| ------------------------------ | ----------------------------------------------------- |
| Select / multiselect           | Click / Shift-click                                   |
| Move selected objects or walls | Drag in plan                                          |
| Edit wall endpoint             | Drag a selected wall's circular handle                |
| Draw a wall                    | W, then press, drag, and release; one wall per drag   |
| Connect walls / close a room   | Start each drag on an existing end; close the loop    |
| Select tool                    | V                                                     |
| Plan pan                       | H, middle drag, or Alt-drag                           |
| Zoom plan                      | Scroll, centered at cursor; or +/-                    |
| Fit plan / reset orbit camera  | F / target icons                                      |
| Rotate furniture               | R, 15 degrees; exact angle in inspector               |
| Duplicate selection            | Ctrl/Cmd+D                                            |
| Delete                         | Delete or Backspace                                   |
| Undo / redo                    | Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z; Ctrl+Y also works      |
| Export project                 | Ctrl/Cmd+S                                            |
| Cancel wall / selection        | Escape                                                |
| Orbit / pan in 3D              | Left drag / right drag                                |
| Enter walkthrough              | Walkthrough, then click 3D view for pointer lock      |
| Walk / faster walk             | WASD or arrow keys / Shift                            |
| Look                           | Mouse while pointer locked                            |
| Measure a distance             | M, then press and drag; snaps to corners, grid, 45°   |
| Add a dimension line           | D, then press and drag; Escape to finish              |
| Calibrate plan image           | Set scale, click two points, enter the real length    |
| Release mouse                  | Escape, explicitly handled as well as browser default |
| Leave walkthrough              | Orbit or X in the walkthrough instruction strip       |
| Recover camera after an edit   | Target icon in walkthrough instruction strip          |

Drawing snaps to existing endpoints, host-wall junctions, a 0.1 m grid, and nearby 45-degree angle increments. Snap targets and live lengths are shown. Arbitrary angles remain supported away from the angle snap. Numeric entry is not restricted to the grid. Pointer drags use 0.1 m increments; a completed drag commits once, not once per pointer event. Invalid intermediate states never replace the valid spatial model.

## Spatial Conventions

- All model lengths are **full-precision meters**. Plan X is right and Y is down; Three.js maps plan `(x,y)` to `(x,height,z=y)`. Furniture rotation and door opening angles are degrees. Light output is a sample point-light intensity in candela.
- Displayed wall lengths are **centerline endpoint distances**. Room and floor-finish areas use **centerline polygons**, not the smaller finished-face clear area. This is an estimating/design convention, not an as-built survey.
- Rooms are derived using planar directed-edge face walks. Endpoint/T connections form a shared graph. T-junction creation splits the host wall, rebases opening offsets when required, and rejects a cut through an opening. Dangling partitions do not destroy a surrounding floor.
- Room IDs are deterministic boundary-vertex keys. Moving existing vertices preserves room IDs and names. Topology changes that change a room's boundary vertex set create a new room key and default label; old metadata is retained in the project. Renaming a newly detected room is available in its inspector.
- Actual wall geometry is a union of wall-thickness strips in horizontal height bands. Door and window rectangles remove the complete host thickness in the relevant bands. Polygon union eliminates overlapping coplanar wall faces and cracks at supported endpoints and T-junctions. End caps and reveals are real surfaces.
- **Walls in 3D** (the **Walls** switch next to Orbit / Walkthrough): **Auto** (default) turns see-through the outside walls you are looking at from outside and any wall standing between the camera and the point it orbits, and updates as you rotate, so you always see in; **Inner** makes inside walls (rooms on both sides) see-through and keeps outside walls solid; **Ghost** makes every wall see-through; **Low** cuts every wall to 1.0 m (door leaves and windows are hidden, thresholds stay); **Full** shows every wall solid. See-through walls keep their shadows, and clicks pass through them to what is behind. The choice is remembered in this browser (`forma-wall-view`), not saved in the project. **Walkthrough always shows full walls and openings.** The spatial/cost document is not changed by the wall view.
- Floor, wall, terrazzo, tile, and wood textures are procedurally generated locally. Floor/wall UVs come from metric geometry: one tile/terrazzo repeat per meter, wood pattern per two meters. Furniture uses authored solid-color PBR materials and modeled details rather than imported texture assets.

## Collision Model

- Furniture uses rotated rectangular width/depth footprints and height intervals: floor items start at the floor, wall-hung items (catalog `mount`) start at their mounting height, and two items only clash when both their footprints and their height ranges overlap. Items at or below 0.06 m are treated as nonblocking floor decor, so a rug under a chair is valid. This is a deliberately conservative footprint model: a round table's square bounding footprint is used, and the space beneath tabletops is not walkable.
- Separating-axis checks distinguish overlap from valid contact. Furniture contact tolerance is 0.005 m; wall checks allow a 0.005 m proximity band, classifying shallow contact separately from overlap. Contact does not appear as an error.
- Door clearance is the **full inward 90-degree swing sector**, independent of the current angle. It is a design envelope, not a claim of accessibility/code clearance. Warnings select the involved entities and never move unrelated objects.
- Walking uses a 0.18 m body radius and 1.65 m eye height. Walls and blocking furniture cannot be crossed. Only floor-level doors at least 1.9 m high, with sufficient width and at least 55 degrees opening, are candidate portals; the actual rotated leaf is still checked. Windows are never portals.
- Motion is capped to 0.05 seconds of simulation per frame and checked in spatial substeps no longer than 0.05 m. Ordinary stalls slow motion instead of allowing tunneling. Axis-separated sliding is supported. Walkthrough is not a physics engine: there is no jumping, crouching, or dynamic furniture pushing. Stairs are followed geometrically (eye height interpolated along the flight), not simulated.
- A valid edit can encompass an existing camera position. Use the clearly labeled recovery target to find a clear point in a detected room; this avoids silently moving the camera on each edit. In a plan without a safe room, recovery falls back outside the plan.

## Quantities And Money

**Currency: USD. Every catalog price and unit rate is an explicit local sample, not a live vendor quote.**

| Category     | Computation                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| Floor finish | Rooms without their own floor: area x default floor rate; each room with its own floor: area x that finish's sample rate; summed, then rounded once |
| Wall finish  | `2 * sum(centerline wall length * wall height) - 2 * sum(opening width * opening height)` x wall rate |
| Doors        | Count x door rate                                                                                     |
| Windows      | Count x window rate                                                                                   |
| Furniture    | Sum of each item's integer-cent unit price; custom dimensions/prices create separate schedule rows    |

Both longitudinal centerline allowance faces of each unique wall are costed once, including exterior walls. Shared walls are entities, not duplicated per room. No wall end caps, reveals, or junction-thickness corrections are added to the estimate; geometric union is used for rendering, but the cost convention remains the two centerline allowance faces. This is stated in the UI, CSV, and here so totals are reproducible, not an assertion that the allowance equals every exposed mesh triangle's area.

Money is stored in integer **cents**. Geometry keeps full precision. Multiply the full category area by its integer-cent rate, then round that category once to the nearest cent, half-up (`Math.round` for these nonnegative amounts). Furniture and opening subtotals are integer arithmetic. Add rounded categories to form the total. With several floors, each floor is costed this way and the floor totals are added; the schedule, budget, compare view and CSV cover all floors. The displayed/exported grand total includes cents; compact category summaries round to whole dollars for readability.

No labor, structural construction, MEP, tax, installation, or pendant-light fixture costs are invented. A catalog floor lamp is a priced furniture item; a placed pendant/point light is a lighting-design source and excluded from this small estimate.

The isolated 4 m x 3 m wall fixture with a 1 m x 2 m door and 1 m x 1 m window is **9 m2 per costed face**, 18 m2 for the two-face budget convention.

## Persistence And Files

- `Project.version = 1`; a project contains its name, active design ID, and 1-12 independent `Design` documents.
- Each design contains vertices, walls referencing vertex IDs, openings referencing host wall IDs and offsets, catalog furniture with transforms/dimension/price overrides, lights, room names, optional per-room floor finishes (`roomFloors`, keyed by room ID; older files without it still import), optional upper floors (`levels`, each with its own vertices, walls, openings, furniture, lights, room names and room floors; the top-level geometry is the ground floor), finishes, lighting, rates, and saved camera vectors. See the exported TypeScript types in `src/model.ts`.
- JSON export preserves all these fields and IDs. Import validates the complete project **before** changing history or autosave. Unsupported versions, malformed collections, nonfinite/out-of-range values, bad references, duplicate IDs, invalid materials/prices, impossible opening positions, and crossing/overlapping walls are rejected without replacing current work. Import size limit is 10 MB.
- SVG is vector geometry with full-precision coordinates, `data-length-m` attributes, room areas to 0.001 m2, door swings, window extents, furniture footprints, and dimension text to 0.001 m. Native page size is **1:10**; its title explicitly states the scale and centerline convention.
- CSV combines the furniture schedule, finish quantities, opening counts, editable sample rates, subtotals, total, USD currency, and cost/rounding conventions. Dimensions and numeric quantities derive from the same document as the UI.
- **3D model (GLB):** **Export > 3D model** saves every floor as one binary glTF for Blender, Sketchfab or a 3D viewer: floors are named groups at their real heights with full walls (no cutaway), furniture items are separate objects named by their IDs, finishes and textures are included, and lamps are left out. It needs the 3D panel open.
- **Client sheet (PDF):** **Export > Client sheet** builds one A4 landscape page (plan of every floor, the current 3D view, a room list with floor finishes and areas, and the budget summary, with the same totals as the schedule) and opens the browser's print dialog; choose **Save as PDF**. It is plain HTML/CSS printed by the browser, so it works offline with no PDF library. The 3D view is included only when the 3D panel is open.
- PNG comes directly from the current WebGL framebuffer. It is the actual design/camera/material/light state, without studio chrome, not a stock image or an HTML screenshot substitute.
- The plan image underlay is a tracing reference, not part of the design document. It is downscaled to at most 2400 px (JPEG), stored under its own localStorage key (`forma-underlay`), and is not exported, costed, or included in undo history. There is one underlay per browser, shared across examples and alternatives. If the browser refuses to store it, it stays for the session and a notice says so.
- History stores complete immutable project transactions, capped at 80 undo steps. Geometry, openings, furniture, materials, rates, lights, saved views, new projects, imports, and alternative duplication are restored together. Deleting a wall with openings requires confirmation and removes those attachments in that same undoable transaction. History itself is session-local, not included in exported projects.

## Supported Boundaries

- Up to 60 floors per alternative, each a separate plan; floors are linked only by staircase openings (the upper floor's area and floor-finish quantity are not reduced by the opening); straight or circular-arc walls (a curve bows at most into a half circle); room loops with no crossing edges; arbitrary plan angles; endpoint joins, and T-junctions on straight walls only (a curved wall connects only at its ends; two walls may not share both ends). No spline/freeform walls, structural engineering, or building-code certification.
- Coordinates must be finite and between -50 and 50 m. Wall-vertex extents must fit a 50 x 50 m plan. Maximum 200 walls, 400 vertices, 500 furniture items, and 40 lights per alternative.
- Walls: minimum 0.1 m length, thickness 0.06-0.80 m, height 0.30-6 m. Openings: minimum 0.3 m width/height, 0.05 m margin at host ends and between openings, elevation within the host, door angle 0-110 degrees.
- Furniture: width/depth 0.02-10 m (thin wall pieces such as mirrors), height 0.005-6 m. Numeric dimensions scale the procedural catalog design. Nonuniform scaling is a design affordance, not a manufacturer-configurable product promise.
- Crossing walls must be explicitly connected as endpoint/T segments, not unjoined X intersections. Nested disconnected room loops/courtyards are rejected; connect partitions to the outer boundary instead. Opening overlap is rejected even when two openings have different sill heights.
- Disconnected wall/room components are allowed. Deleting a boundary can legitimately leave no closed floor. The exhibition has a deliberately low front boundary/plinth; its area still follows the same closed centerline convention.
- Individual wall finish selections change the scene only; the wall estimating rate is uniform within an alternative. Per-room floor finishes change both the scene and the floor estimate (each at its finish's sample rate; only the default floor rate is editable). Room floor finishes follow room IDs, so a topology change that creates a new room key falls back to the default floor, just like room names. Furniture finishes are the curated catalog materials. Users can upload .glb models as custom catalog items and PNG/JPG/WEBP images as custom floor/wall finishes; both are stored in this browser's localStorage, not inside the exported project file.
- Walkthrough is keyboard/mouse oriented. Mobile supports plan drawing, orbit, catalogs, numeric property editing, materials, budgets, and exports; a physical keyboard is needed for first-person movement.
- Real-time PBR, shadows, and tone mapping are used, not offline-renderer photorealism. Software WebGL can be slow, especially at a large viewport; see the measured results rather than assuming 60 FPS.

## Verification

```sh
npm test
npm run build
```

With the app running, install the headless verification browser once if needed and exercise the actual application:

```sh
npx playwright install chromium
npm run verify:browser
```

Set `FORMA_URL` to verify a production preview on another port, for example `FORMA_URL=http://localhost:5186 npm run verify:browser`. The script uses **headless Chromium**, not a headful DevTools launch, and requires no X server. It produces screenshots, exported SVG/CSV/JSON/PNG, and `verification/report.json`.

The deterministic tests (`src/model.test.ts`, `src/underlay.test.ts`) include independent rectangular, L-shaped, rotated-rectangle, joined-corner, and T-junction references; the 9 m2 opening fixture; door/window traversal; geometry rejection; plan-image scale calibration; room-boundary edits; furniture rotation/contact/clearance; alternative isolation; malformed imports; export precision; and 50 edit/undo/redo cycles. Analytical assertions are tighter than the requested 0.001 m / 0.001 m2 tolerance.

The headless workflow checks actual numeric wall editing and live budget/area changes, actual 3D mesh-hole raycasts, pointer lock, keyboard traversal through open doors and blocking by closed doors/windows, clearance resolution, linked 3D selection, drag transaction undo, finishes/lights/views, alternatives and deltas, attached-opening deletion/undo, autosave/reload/reimport, all export types, blank-project construction, all examples, mobile numeric editing, and a visible 40-wall/100-furniture scene. Repeated edit resource counts are compared. See [VERIFICATION.md](VERIFICATION.md) for recorded measurements and limitations.

## Structure And Provenance

- `src/model.ts`: rendering-independent types, validation, topology, geometry intervals/unions, collision, quantities, transactions, import/export.
- `src/examples.ts`, `src/catalog.ts`: local, editable arrangements and explicit sample data, plus the user-uploaded GLB catalog and texture finishes.
- `src/stairs.ts`: stair types (straight, L, U, spiral): steps, outline/opening, walking height and the plan's walking line, shared by 3D, plan and walkthrough.
- `src/sheet.ts`: printable client sheet (HTML for the browser's Save as PDF).
- `src/underlay.ts`: plan image underlay type, scale calibration, image downscaling, and its localStorage persistence.
- `src/Plan.tsx`: direct-manipulation SVG editor; `src/Scene3D.tsx`: real geometry, procedural assets, instancing, picking, camera, walkthrough, image capture.
- `src/App.tsx`: one project/history owner, linked selection, inspectors, comparison, schedule, persistence, onboarding.
- `src/model.test.ts`, `scripts/browser.mjs`: deterministic fixtures and end-to-end verification.

Furniture geometry, thumbnail drawings, surface textures, layouts, brand, and UI were authored procedurally for this application. No downloaded images, architectural models, stock renders, or third-party designer applications are embedded. See [ASSETS.md](ASSETS.md) and [LICENSE](LICENSE).
