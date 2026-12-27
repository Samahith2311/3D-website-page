# The Orrery: plan

A scroll-driven film set inside one machine. The visitor's scroll is the crank: while it moves, the machine moves; when it stops, the machine coasts to rest. Nothing in the scene is a page section. Everything is a part.

This file was written before any code. Sections 3 to 8 were then brought in line with what was built, and section 9 records the two critique passes.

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
| Instancing for repeated parts, points for particles, capped pixel ratio, simpler planets on slow machines while they are small in the picture | ui-ux-pro-max: Three.js stack, performance rows |
| The lever works by drag, by click and by keyboard | ui-ux-pro-max: "dragging movements" (WCAG 2.2 AA) |
| Reduced motion shows each station in its final readable state, no flights, live `matchMedia` listener | ui-ux-pro-max: motion sensitivity and reduced motion rows |
| Full reading order in the DOM, a real button lying over every 3D control instead of ray casting, visible 3D focus ring, 44 px touch targets | ui-ux-pro-max: accessibility rows |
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
- Sizes are set in screen pixels and converted to world units per station: chapter name 7.7% of view height (34 to 92 px), body 16.5 to 30 px, labels 15 px or more.
- Lines stay under 46 characters. Text is left aligned. Labels left of a planet are right aligned, toward their rod.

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
                 toothed meridian ring, r 52 to 54
              .-----------------------.
          .-'            |            '-.
        .'   (planets on posts, y = 0)   '.
  -----[====== horizon ring r 50, THE ORRERY ======]-----  y = 0
        '.        ( lamp globe, r 6.2 )   .'
          '-.          ||column        .-'
              '--.-----||---------.--'
                 [==== top plate ====]                     y = -14
     mirror      |  o   Gear     o   |
     ( | )       |  o  Cathedral o   |                     base r 34
       '--.      |  o            o   |
           '-----[=== bottom plate ==]                     y = -54
                      \  finial  /
                    weights on chains
```

| Part | Place |
|---|---|
| Loading core | 180 from the lamp on the left side of the machine, 12 below it, facing outward |
| Planets | Orbits 14.5, 21, 28.5, 36 and 43.5 on five arms, placed along an outward spiral. Each arm has its own wheel pair, and every pair has 96 teeth in all, so one arbor drives the five of them at five speeds |
| Gear Cathedral | Inside the open drum of the base, so it is visible from outside |
| Mirror | Outside the base at (-62, -30, 0). It throws lamplight through the rose window at (-20, -39, 0) |
| The Heart | Inside the lamp globe |
| Constellation | Above and behind the machine, after the lever |

## 4. Storyboard and camera path

Places on the path are counted in `s`. One step of `s` is about one screen of scroll, and more where the camera turns or travels fast (`core/pace.ts`). At its quickest, the camera turns 108 degrees in one screen of scroll. The page is 17 windows long, plus 3 that unlock when the lever is pulled.

The camera is a function of `s` only: a smooth Hermite path through the keys in `core/stations.ts`, with low tangents at the stops so the camera leans in and rests instead of stopping dead. ScrollTrigger feeds `s`, a critically damped spring gives it weight, and one GSAP timeline plays lights, haze and captions from the same value.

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
- The twelve wheels are the twelve loading jobs: small letters, ageing the brass, rock and ice, titles, drawings, frame, great wheels, planets, balance, fitting, shader compilation, light. A wheel seats at its hour position when its job has really finished.
- The counter shows finished work divided by all work, weighted by how long each job takes. The drums have mass, so they trail the true value slightly and never lead it.
- The core itself is built first, in under a second. Everything else is built behind it, in slices that leave room for frames.
- At 100 the bolts draw back, the door with the drums swings aside, and the lamp can be seen far away in the middle of the bore. The camera goes through and makes one long swing around the machine to the front. Scrolling during the flight makes it faster.

### 1. Arrival, `s` 0 to 2.35

| `s` | Camera | Looks at | Shot |
|---|---|---|---|
| 0 | (0, 26, 158) | (0, -5, 0) | Whole machine. Its name stands on the horizon ring, each letter on its own axle |
| 1.35 | (82, 37, 90) | (6, -1, 0) | Three-quarter, rings crossing overhead |
| 2.35 | (86, -8, 27) | (0, -27, 0) | Level with the base, wheels visible inside |

```
wide page                               tall page
+--------------------------------+      +--------------+
|     ( machine )                |      |  ( machine ) |
|   T H E   O R R E R Y          |      |  THE ORRERY  |
|                A model of...   |      |              |
|                Scroll to...    |      | A model of...|
| (horn)              (astrolabe)|      | Swipe up...  |
+--------------------------------+      +--------------+
```

### 2. Gear Cathedral, `s` 2.35 to 7.3

| `s` | Camera | Looks at | Shot |
|---|---|---|---|
| 3 | (58, -31, 23) | (6, -33, 1) | Under the ladder ring, toward the pillars |
| 3.75 | (44, -41.6, -0.6) | (0, -37.2, 0) | Through the first arch. The copy quotes its two wheels, 60 teeth against 72 |
| 4.45 | (18, -38.2, 0.2) | (-20, -36.4, 0) | Between wheels in mesh, light ahead |
| 5.1 | (3, -41, 0.5) | (-20, -38.6, 0) | The rose window fills the frame |
| 5.8 | (-19.4, -39, 0) | (-44, -34.5, -2) | Through its open hub, into the light |
| 6.2 | (-37, -33, 11) | (-57, -29.5, -8) | The mirror, with a true reflection of the lamp and planets |
| 6.85 | (-95, -12, 27) | (-37, -21, -2) | Outside, for one look at the whole way of the light: lamp, mirror, window |
| 7.3 | (-52, -6, 15.5) | (-18, -2.5, -5) | Back in over the edge of the deck |

- Every arch is two wheels in mesh. Position is the sum of pitch radii, speed is the tooth ratio, and phase is set so teeth fall into gaps.
- Shafts of light are ray marched through the real shadow map, so spokes cut them.

### 3. Planets, `s` 7.3 to 15

The camera spirals outward and stays half a step at each planet, 5 to 7 radii away, swinging 22 to 26 degrees while it stays. Planet right of centre, text left. On a tall page the planet sits above and the text below.

| Planet | Material | Mechanism | Open view shows |
|---|---|---|---|
| Cinder | Molten rock under blackened plates | Eight crust plates on a brass cage | Crust, cage, melt, governor |
| Rime | Ice glass, eighty facets | A movement running inside a lens | Mantle, movement, hairspring, seat |
| Fathom | Sea in enamel | Thirty-one discs on a camshaft | Tide discs, camshaft, ship, core |
| Carillon | Engraved brass with rings | A music box that plays | Rings, cylinder, comb, fly |
| Remnant | Broken enamel shell | Shards held where they broke | Shell, arbor, mainspring, dust |

```
closed                                   open
+-------------------------------+       +-------------------------------+
|                    .---.      |       | Crust --.   /  |  \    .-- Cage |
| Cinder            /     \     |       |  note     \  ( * )  /    note |
| One sentence.    |       |    |       | Melt ------ ( * * ) --- Governor|
| [Open]            \     /     |       |  note        \ | /       note |
|                    '-+-'      |       |            [Close]            |
+-------------------------------+       +-------------------------------+
```

### 4. The Heart, `s` 15 to 17.1, and the finale to 20.6

The lamp's leaves open as the camera comes near. Inside hang the balance wheel, its blued hairspring, the escapement and the ember. The lever stands in front.

Pulling the lever starts the balance, opens the lamp like a flower and unlocks the last part of the path. The camera is carried out by an animated scroll that the visitor can interrupt at any time. It ends wide and high, with the machine running below, the planets on their orbits, and the dust of Remnant drawn up into a new constellation, the Winding Key. A brass plate records the date and time of the pull.

### Jumping between chapters

A neighbouring chapter is reached by travelling there. Anything further away is reached behind a mechanical iris that closes in front of the lens, so the camera never crosses a wall. With reduced motion this is a short dip of the light instead.

## 5. Interface parts

All instruments hang in front of the lens in the same scene. They are drawn after depth of field, so they stay sharp.

| Part | Object | Notes |
|---|---|---|
| Navigation and progress | Astrolabe, lower right | Its rule turns with scroll and points at the chapter. Opens large on click, tap or keyboard focus and shows all eight names |
| Sound | Small brass horn, lower left | Stopper in the horn means off. Off by default |
| Buttons | Black enamel plaques with one ruby | They sink when pressed |
| Cursor | Ruby bead in two gimbal rings | Over words the rings open out into a brass wire around the whole control. On touch there is none, and on the lowest quality tier the system cursor stays, because a drawn cursor on a slow machine trails behind the hand |
| Focus | Ivory wire around the focused part | Driven by the real buttons |
| Labels | Enamel letters on brass rods | Left and right of an open planet, or below it on a tall page |

Input: wheel, trackpad, touch and scroll keys move the crank. Tab reaches every control in reading order, and focus on a planet or on the lever brings the camera there. Escape closes a planet, and during the flight out of the loading core Escape or a double click skips it. The address bar keeps the chapter (`#heart`), so links work.

Page shapes: below a width to height ratio of 1.2 words stand under the picture, above it beside the picture. Labels change at 0.92, because they need less room. On a small phone held sideways words keep their size and so take more of the page, and the lens opens by up to a third to leave them room.

If WebGL 2 is missing or refused, the same text becomes a plain readable page with a message on how to turn hardware acceleration on. The same page appears when the browser would have to draw without a graphics card, with a link that opens the machine anyway.

## 6. Component structure

```
src/
  main.tsx, App.tsx, styles.css
  core/       store, director (scroll, spring, camera), stations, pace, moods (light), jobs, quality, controls, input
  forge/      cast parts, outlines, gear wheels, bent plates, iris, seeded random
  finish/     palette, metal and enamel materials, baked grime and rock
  type/       cut letterforms, inscriptions
  world/      loading core, frame, lantern, cathedral, reflection, five planets, heart, sky, lights
  hud/        astrolabe, horn, plaques, captions, labels, cursor, focus wire, iris
  post/       passes, light beams, film finish
  sound/      Web Audio engine
  page/       every word on the site, the real page behind the scene, the readable page
tools/        type cutting, screenshots, speed, end-to-end check
```

Rules: per-frame values live in plain objects, never in React state. React state holds only slow facts (chapter, open planet, sound, quality). Every geometry comes from a named builder that a loading job runs.

## 7. Performance budget

Target: 60 FPS at 1920 x 1080 on an RTX 4060 Laptop GPU. Measured on that card with the production build, full quality, Chrome.

| Budget | Limit | Measured |
|---|---|---|
| Frame rate over the whole journey | 60 | 144, the limit of the screen. Slowest single frame between 8 and 16 ms, depending on the run |
| Frame rate at the chapter stops, limit switched off | none set | 190 to 270 |
| Draw calls in one frame, all passes together | 260 | 134 to 256 in the chapters, 352 at the outside view, 477 and 512 in the first and last view. **Over budget there** |
| Triangles in one frame, all passes together | 1.6 million | 0.7 to 1.7 million, 2.2 and 2.4 million in the first and last view. **Over budget there** |
| Shader programs | 40 | 56. **Over budget**, but all are compiled while loading and none during the journey |
| Shadow maps | One spot light, 2048 px | As planned |
| JavaScript, compressed | 500 kB | 620 kB. **Over budget**: three.js, React, the postprocessing and occlusion libraries take most of it |
| Letterform files, compressed | 60 kB | 40 kB |
| First picture, all ready, visitor in control | none set | 1.0 s, 2.3 s, 10.4 s. The last includes the flight out of the core |

| Tier | Pixel ratio cap | Antialiasing | Occlusion | Depth of field | Beam steps | Dust and stars |
|---|---|---|---|---|---|---|
| Full | 1.5 | MSAA 4 | On | On | 24 | 100% |
| High | 1.25 | MSAA 2 | On | On | 16 | 70% |
| Medium | 1 | SMAA | Off | Off | 10 | 45% |
| Low | 0.75 | SMAA | Off | Off | 0 | 25% |

The starting tier comes from the GPU name, pointer type and core count. A monitor samples frame time and drops one tier when it stays above 19.5 ms. It climbs back only after a long steady run, and never more than once, so it cannot oscillate. If a drop does not help, the screen itself is slow, and the tier is given back. The light count never changes, so no tier change recompiles materials.

How the big costs are kept down: light beams are marched at half size with nine step offsets and averaged exactly; the one shadow map is drawn once a frame for all passes, and not at all while its light is out; planets on slow machines are plain bodies until they fill about 45 pixels; everything repeated is instanced.

## 8. Verification

- `tools/shoot.mjs` drives the installed Chrome, stops at fixed scroll positions, saves screenshots and fails on any console error. Each chapter was built against its pictures.
- `tools/probe.mjs` measures loading and frame time through the whole path and prints the slowest places.
- `tools/check.mjs` plays through the production build nine times: mouse, keyboard, touch, reduced motion, an impatient visitor, a resized window, no WebGL, refused WebGL and no graphics card. All 63 checks pass.

## 9. Critique passes

Both passes were done on pictures of the whole journey, looking for reasons to mark the site down.

### First pass

| Found | Done |
|---|---|
| A dot pattern in the light beams | Beams at half size, averaged over nine step offsets, weighted by depth |
| The camera turned up to 264 degrees in one screen of scroll | Scroll pace: more wheel where the camera turns fast. Now 108 degrees at most |
| An empty stretch after the rose window, and nobody understood where its light came from | The camera swings outside for one look at lamp, mirror and window |
| A furry picture in the mirror, burnt-out stained glass, a dim title | Slow waves in the mirror, lower glass, more light on the name |
| The constellation stood behind its own name | Moved clear of it |
| Captions stayed too long, crossed bright metal, and showed the edge of their shade | Earlier exits, new places, softer shade |
| The number drums ended in plain discs | An axle, posts and carrying wheels |
| Without a graphics card the page opened at 3 frames per second | The readable page, with the reason and a link |

### Second pass

| Found | Done |
|---|---|
| Planets changed from plain balls to machines in full view | The real planets at every distance on capable machines |
| Rime's movement looked olive and flat through the ice | Perlage on its plate, and less cold light through the glass |
| Brown fog flattened the way down to the cathedral | Clear air there, fog only where beams need it |
| First and last view too dark for a bright room | More key, rim and studio light. Black stays black |
| A black gap between Carillon and Remnant | The next light comes on earlier |
| A half-screen window had no layout of its own: words on top of the machine, labels in a heap | Two page shapes with a clear border, and a first view that makes room for its words |
| Labels ran into each other and off the page on a phone held sideways | They now push each other up and stop at the edge |
| The cursor covered the word it pointed at | Its rings open out into a frame around the control |
| Captions slid off the page while still lit | They are held back at the edge |
