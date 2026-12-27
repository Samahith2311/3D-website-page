# The Orrery: plan

A scroll-driven film set inside one machine. The visitor's scroll is the crank: while it moves, the machine moves; when it stops, the machine coasts to rest. Nothing in the scene is a page section. Everything is a part.

## 1. What the two design skills decided

Two skills were loaded, `frontend-design:frontend-design` and `ui-ux-pro-max:ui-ux-pro-max`. No other skill is used in this project.

| Decision | Source |
|---|---|
| Palette, finishes and details come from real watchmaking (anglage, perlage, blued screws, ruby bearings, fired enamel) instead of a "gold on black luxury" look | frontend-design: ground the design in the subject's materials |
| Bona Nova Bold and National Park, picked from a rendered specimen of 22 faces | frontend-design: choose faces deliberately, two at most, clearly distinct |
| Sentence case everywhere except the machine's own name, no eyebrow labels, no arrows on buttons, no accented single words | frontend-design: list of generated-page tells |
| One bold idea (scroll is the crank), everything else kept quiet | frontend-design: spend boldness in one place |
| Copy says what a thing is or does, and a control keeps its name ("Open" becomes "Close") | frontend-design: writing section |
| ScrollTrigger scrub for the camera, never enter/leave snaps | ui-ux-pro-max: Three.js stack, "scrub for scroll-driven camera path" |
| Instancing from 50 repeats, tiered segment counts, points for particles, one raycaster, capped pixel ratio | ui-ux-pro-max: Three.js stack, performance rows |
| The lever works by drag, by click and by keyboard | ui-ux-pro-max: "dragging movements" (WCAG 2.2 AA) |
| Reduced motion shows each station in its final readable state, no flights, live `matchMedia` listener | ui-ux-pro-max: motion sensitivity and reduced motion rows |
| Full reading order in the DOM, real buttons behind every 3D control, visible 3D focus ring | ui-ux-pro-max: accessibility rows |
| Loader names the current job and never flashes past | ui-ux-pro-max: loading indicators row |

Two database suggestions were rejected. The style match was "Brutalism", which contradicts the brief. The type match was Cormorant with Montserrat, which is the stock luxury pairing.

## 2. Art direction

### Thesis

A dark workshop with one lamp in it. The lamp is the sun of the machine. Light only ever comes from the lamp, from its reflections, and from the small light the visitor carries. The sky is completely empty until the last chapter, so that the first stars the visitor sees are the ones they made.

### Palette

| Name | Hex | Use |
|---|---|---|
| Black | `#000000` | Space. Only lamp haze ever lifts it |
| Drawn brass | `#C8994B` | Wheels, rings, letter edges |
| Blackened steel | `#1C1E20` | Plates, arbors, structure |
| Fired ivory | `#F0E4CB` | Enamel, every letter face |
| Verdigris | `#4E8C7C` | Patina in recesses, the ocean planet, cold bounce light |
| Ruby | `#A8142E` | Bearings, and anything the visitor can touch |

Lamp light is `#FFB568`. Screws and hairsprings are heat-blued steel, used only at that size.

**The ruby rule:** if a part carries a ruby, it responds to touch. Nothing else in the scene is red. Colour is never the only signal, because every ruby part also has a label.

### Finishes

- *Anglage*: every edge is chamfered at 45 degrees and polished, so each part draws its own bright outline.
- *Circular graining*: wheel faces carry anisotropic highlights that rotate with the wheel.
- *Perlage*: overlapping polished spots on the main plates.
- *Fired enamel*: glossy glass over colour, slightly uneven, with fine crackle.
- *Neglect*: verdigris and dirt collect in tooth roots. Raised edges are rubbed bright.

### Type

- **Bona Nova Bold** for titles. It revives a face by Andrzej Heidrich, who designed Polish banknotes, and it looks cut with a burin.
- **National Park** for sentences, labels and digits. Its strokes follow a router bit, which is how a workshop engraves a plate.
- Every letter is extruded geometry with an ivory enamel face and a brass edge. No letter is a texture.
- Sizes are set in screen pixels and converted to world units per station: title 11% of view height, chapter name 6.5%, body 21 px (17 px minimum), labels 17 px (15 px minimum).
- Lines stay under 46 characters. Text is left aligned.

**How text appears:** each letter sits on its own axle, like a louvre. It turns to face the visitor on arrival and turns edge-on when they leave. This is the only text transition.

### Motion

| Token | Behaviour | Where |
|---|---|---|
| `heave` | Slow start, long settle, no overshoot | Camera, large rings |
| `detent` | Quick turn with one small overshoot | Buttons, drums, astrolabe |
| `drop` | Accelerates, stops hard, one small rebound | Gears seating in the loader |
| `coast` | Exponential decay | Machine after scrolling stops |

Idle motion is limited to the escapement, dust and planets turning on their posts.

### Review of the first draft against the brief

The first draft was a black scene with gold rings, a high-contrast serif and floating particles. That is what any luxury landing page would look like, so these parts changed:

1. Particles as decoration were removed. Dust exists only inside light shafts. Stars exist only after the lever is pulled.
2. Gold became aged brass with verdigris, set against ivory enamel and a strict ruby rule.
3. The high-contrast serif was replaced, because its hairlines vanish when extruded.
4. The gear hall got a reason to be called a cathedral: its last wheel is a rose window with translucent enamel in the tracery, lit from behind.
5. The ocean planet stopped being a water shader. It is a stack of enamel discs on a camshaft, the way automata makers built a sea.
6. The broken planet became the plot. It is why the machine stopped, and its dust becomes the constellation.

## 3. The machine

One coordinate system, one object, Y up, units are roughly metres. The lamp is the origin.

```
                 meridian ring  r 52
              .-----------------------.
          .-'            |            '-.
        .'   (planets on posts, y = 0)   '.
  -----[====== horizon ring r 50, THE ORRERY ======]-----  y = 0
        '.        ( lamp globe, r 6.2 )   .'
          '-.          ||column        .-'
              '--.-----||---------.--'
                 [==== top plate ====]                     y = -14
                 |  o   Gear     o   |
                 |  o  Cathedral o   |                     base r 34
                 |  o            o   |
                 [=== bottom plate ==]                     y = -54
                      \  finial  /
                    weights on chains
```

| Part | Place |
|---|---|
| Loading core | On the approach axis, about 190 from the lamp, facing the camera |
| Planets | Radii 14, 20, 27, 35, 44 on five arms, placed along an outward spiral |
| Gear Cathedral | Inside the open drum of the base, so it is visible from outside |
| The Heart | Inside the lamp globe |
| Constellation | Above and behind the machine, after the lever |

## 4. Storyboard and camera path

Scroll is measured in screens (`s`). Total is about 17 screens, plus 3 that unlock when the lever is pulled. The camera is a function of `s` only: a C1 Hermite path through the keys below, with low tangents at stations so the camera leans in and rests instead of stopping dead. ScrollTrigger feeds `s`, a critically damped spring gives it weight, and one GSAP master timeline plays lights, focus, haze and text from the same value.

### 0. Loading core (time-based, no scroll)

```
+--------------------------------------------------+
|                 . - ~ ~ ~ - .                    |
|             .'  o   o   o     '.                 |
|            /  o  .-------.  o   \    12 wheels,  |
|           |  o  | [0][7][3] % |  o |  12 real jobs |
|            \  o  '-------'  o   /                |
|             '.  o   o   o     .'                 |
|                 ' - . _ . - '                    |
|               Cutting the great wheels           |
+--------------------------------------------------+
```

- The core is a planetary gear set: 60-tooth sun with an open bore, twelve 18-tooth planet wheels, 96-tooth ring. The assembly condition holds, since (60 + 96) / 12 = 13.
- The twelve wheels are the twelve loading jobs. A wheel seats at its hour position when its job has really finished.
- Drums show completed work divided by total work. They have mass, so they trail the true value slightly and never lead it.
- At 100 the bolts draw back, the drums part, the iris opens. The lamp ignites far away in the middle of the bore, and the camera goes through.

### 1. Arrival, `s` 0 to 2.6

One continuous sweep from the front, up over the right shoulder, then down to the open side of the base.

| Key | Camera | Looks at | Shot |
|---|---|---|---|
| A0 | (0, 26, 158) | (0, -2, 0) | Whole machine. Name riveted on the horizon ring |
| A1 | (74, 34, 92) | (4, -4, 0) | Three-quarter, rings crossing overhead |
| A2 | (84, -8, 22) | (0, -24, 0) | Level with the base, wheels visible inside |

```
desktop A0                              portrait A0
+--------------------------------+      +--------------+
|        ( machine, wide )       |      |  ( machine ) |
|      T H E   O R R E R Y       |      |  THE ORRERY  |
| A model of a solar system...   |      |              |
| Scroll to turn the crank   (@) |      | A model of...|
+--------------------------------+      | Swipe up (@) |
   (@) astrolabe, always this corner    +--------------+
```

### 2. Gear Cathedral, `s` 2.6 to 6.2

| Key | Camera | Looks at | Shot |
|---|---|---|---|
| C0 | (46, -20, 10) | (6, -30, 0) | Slips between two pillars |
| C1 | (24, -30, 3) | (-4, -30, -1) | Dives under wheels meshing across the nave |
| C2 | (8, -38, -2) | (-20, -34, 0) | Rose window ahead, light shafts turning with it |
| C3 | (-20, -34, 0) | (-40, -30, 0) | Through the open hub of the rose window |

- Every wheel is solved from tooth counts. Position is the sum of pitch radii, speed is the tooth ratio, and phase is set so teeth fall into gaps.
- The copy quotes a mesh that is visible in frame.
- Shafts of light are ray marched through the real shadow map, so spokes cut them.

### 3. Planets, `s` 6.2 to 14.4

The camera spirals outward and stops 3 to 4 radii from each planet, planet right of centre, text left. In portrait the planet sits above and the text below.

| Planet | Material | Mechanism | Open view shows |
|---|---|---|---|
| Cinder | Molten rock under blackened plates | Eight crust plates on a brass cage | Crust, cage, melt, governor |
| Rime | Ice glass, faceted | A movement running inside a lens | Mantle, inner shell, movement, hairspring |
| Fathom | Sea in enamel | Wave discs on a camshaft | Tide discs, camshaft, core, ship |
| Carillon | Engraved brass with rings | A music box | Rings, cylinder, comb, fly |
| Remnant | Broken enamel shell | Shards held on rods | Shell, arbor, mainspring, dust |

```
closed                                   open
+-------------------------------+       +-------------------------------+
|                    .---.      |       | Crust --.   /  |  \    .-- Cage |
| Cinder            /     \     |       |  note     \  ( * )  /    note |
| One sentence.    |       |    |       | Melt ------ ( * * ) --- Governor|
| [Open]            \     /     |       |  note        \ | /       note |
|                    '-+-'      |       | [Close]                       |
+-------------------------------+       +-------------------------------+
```

### 4. The Heart, `s` 14.4 to 17

| Key | Camera | Looks at | Shot |
|---|---|---|---|
| H0 | (-16, 3, 12) | (0, 0, 0) | The globe fills the frame |
| H1 | (0, 0.6, 5) | (0, -0.2, 0) | Inside. Balance wheel above, lever in front |

Pulling the lever starts the train, opens the globe like a flower and unlocks three more screens of path. The camera is carried back out by an animated scroll the visitor can interrupt at any time. It ends wide and high, with the machine running below and the dust of Remnant drawn up into a new constellation, the Winding Key. A plate records the date and time of the pull.

### Jumping between chapters

The astrolabe never flies the camera through walls. A mechanical iris closes in front of the lens, the machine turns to the new chapter, the iris opens. With reduced motion this is a short dip of the light instead.

## 5. Interface parts

| Part | Object | Notes |
|---|---|---|
| Navigation and progress | Astrolabe, lower right | Its rule turns with scroll. Studs on the limb mark chapters. Opens larger on hover, focus or tap and shows names |
| Sound | Small brass horn, lower left | Stopper in the horn means off. Off by default |
| Buttons | Enamel plaques with one ruby | They sink when pressed |
| Cursor | Ruby bead in a gimbal ring | Replaced by the system cursor when frame rate is low, hidden on touch |
| Focus | Ivory ring around the focused part | Driven by real, focusable DOM buttons |

Input: wheel, trackpad, touch and scroll keys move the crank. Tab reaches every control. Escape closes a planet. The address bar keeps the chapter (`#heart`), so links work.

If WebGL is unavailable, the same text content becomes a plain readable page with a message on how to turn hardware acceleration on.

## 6. Component structure

```
src/
  main.tsx, App.tsx, styles.css
  core/       store, director (scroll, spring, camera path), stations, loading jobs, quality, input
  forge/      extruder, wheels, gear train solver, lathe and frame parts, noise, seeded random
  finish/     procedural textures, metal, enamel, glass, letter materials, studio environment
  type/       cut letterforms, inscriptions, placement on a station
  world/      loader, machine, cathedral, planets/*, heart, constellation, dust, lights
  hud/        layer, astrolabe, horn, plaque, cursor, iris
  post/       composer, haze, finish pass
  sound/      Web Audio engine
  page/       semantic document, control proxies, no-WebGL page
tools/        type cutting, screenshots, performance probe
```

Rules: per-frame values live in plain objects and refs, never in React state. React state holds only slow facts (chapter, open planet, sound, quality). Every geometry comes from a named builder that a loading job runs.

## 7. Performance budget

Target: 60 FPS at 1920 x 1080 on an RTX 4060 Laptop GPU.

| Budget | Limit |
|---|---|
| GPU time per frame at pixel ratio 1 | 10 ms |
| Main thread per frame | 5 ms |
| Draw calls, main pass | 260 |
| Triangles in view | 1.6 million |
| Shader programs | 40 |
| Shadow maps | One spot light, 2048 px |
| JavaScript, compressed | 500 kB |
| Downloaded assets | Two letterform files, under 60 kB together |

| Tier | Pixel ratio cap | Antialiasing | Occlusion | Depth of field | Haze steps | Dust and stars |
|---|---|---|---|---|---|---|
| Full | 1.5 | MSAA 4 | On | On | 24 | 100% |
| High | 1.25 | MSAA 2 | On | On | 16 | 70% |
| Medium | 1 | SMAA | Off | Off | 10 | 45% |
| Low | 0.75 | SMAA | Off | Off | 0 | 25% |

The starting tier comes from the GPU name, pointer type and core count. A monitor samples frame time and drops one tier when it stays above budget. It climbs back only after a long stable run, and never more than once, so it cannot oscillate. The light count never changes, so no tier change recompiles materials.

## 8. Verification

- `tools/shoot.mjs` drives an installed Chrome, stops at fixed scroll positions, saves screenshots and fails on any console error.
- `tools/probe.mjs` measures frame time through the whole path with vsync off and prints the slowest stations.
- Each chapter is checked at desktop, portrait phone and reduced motion before the next one starts.
- Two full critique passes at the end, each written down before fixes begin.
