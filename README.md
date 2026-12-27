# The Orrery

A giant mechanical model of a solar system, floating in the dark. The visitor travels through it by scrolling: scrolling turns the crank, and the crank turns the machine.

Everything is one 3D scene, including the text, the navigation, the buttons, the cursor and the loading screen. All models, textures and sounds are made in code. Only the two typefaces come from elsewhere.

## Run it

You need Node.js 22.12 or newer (version 20 works from 20.19), and a browser with WebGL 2 and hardware acceleration.

```
npm install
npm run dev
```

Then open http://localhost:5173.

For the version that visitors get:

```
npm run build
npm run preview
```

Then open http://localhost:4173. The build is the `dist` folder. It holds only static files with relative paths, so any web server can serve it from any folder. Opening `dist/index.html` by double-clicking does not work, because browsers do not load modules from the disk.

## Find your way

| Input | What it does |
|---|---|
| Wheel, trackpad, swipe, arrow keys, Page Down, Space | Turn the crank and travel |
| Astrolabe, lower right | Shows all eight chapters and jumps to any of them |
| Horn, lower left | Turns the sound on and off. It is off at first |
| A planet, or its Open button | Takes the planet apart and names its parts. Escape closes it |
| Tour, or the T key | Carries you from chapter to chapter. Scrolling takes back control |
| Help, or the H key | Shows the controls |
| Left and right arrows, or 1 to 8 | Goes to a chapter |
| Drag across a planet | Turns it |
| Drag empty space | Looks round the machine, and a sideways sweep spins its wheels |
| Click or tap empty space | Knocks the machine, so the wheels jump and a note sounds if sound is on |
| The lever in the Heart | Pull it down, click it, or press Space on it. It starts the machine and unlocks the last part of the page |
| Tab | Reaches every control in reading order |

Links to chapters work: `#arrival`, `#cathedral`, `#cinder`, `#rime`, `#fathom`, `#carillon`, `#remnant`, `#heart`.

With "reduce motion" switched on in the operating system, the camera changes place behind a short dip of the light and does not travel.

## Address options

| Option | What it does |
|---|---|
| `?tier=0` to `?tier=3` | Fixes the quality, from lowest to highest. Without it the site chooses, and lowers the quality by itself when frames take too long |
| `?nowebgl` | Shows the readable page that visitors get when 3D is not available |
| `?probe` | Opens a door for the test tools below |

## Commands

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks the types |
| `npm run check -- --url http://localhost:4173` | Plays through the site with mouse, keyboard and touch, with reduced motion, and without a graphics card. 63 checks |
| `npm run probe -- --url http://localhost:4173` | Measures loading and frame rate |
| `npm run shoot -- --at 0,3.75,9.55:rime` | Takes pictures at places along the way, here with Rime open. Fails on any console error |
| `npm run cut-type` | Cuts the letter outlines again. Only needed after changing a typeface |

The three test tools need a running site and an installed Google Chrome. They were written for Windows. On another system, change the `CARD` line in `tools/chrome.mjs`.

`PLAN.md` holds the art direction, the storyboard, the structure of the code, the performance budget and both critique passes.

## Measured

Production build, full quality, 1920 x 1080, Chrome on Windows 11 with an RTX 4060 Laptop GPU, served from the same computer.

| | |
|---|---|
| Frame rate over the whole journey | 144 frames per second, which is the limit of that screen |
| Slowest single frame | Between 8 and 16 ms, depending on the run |
| Frame rate with the limit switched off | 190 to 270 at the chapter stops |
| First picture | 1.0 s |
| Everything ready | 2.3 s |
| Visitor in control, after the flight out of the core | 10.4 s |
| Download, compressed | 0.7 MB |

## What is still not perfect

**Not tested**

- It has only been run in Chrome on one computer. Phones and tablets were imitated in Chrome, with touch and their screen sizes. No real phone, no Safari, no Firefox.
- The automatic drop in quality was tested by drawing far more pixels, not on a slow graphics card. How the site feels on an old laptop is not known.
- The sound was checked by measuring it: the wheels can be heard and nothing is too loud. Nobody has judged by ear how it is mixed or how the music box sounds.
- Keyboard order, names and roles are checked by a script. No one has used the site with a real screen reader.

**Known weak spots**

- The loading core stands still twice, for about 250 and 125 ms, while large parts are handed to the graphics card.
- Unlocking the core and flying out of it takes about eight seconds. Scrolling makes the flight faster, and Escape or a double click or tap skips it, but nothing on screen says so. Double tap has not been tried on a real phone.
- The compressed code is 620 kB, more than the 500 kB in the plan. The first and last view also draw more than planned, about 480 and 510 calls and more than two million triangles. The graphics card above does not mind. Weaker ones may drop to a lower quality there.
- On the lowest quality there are no light beams, so the Gear Cathedral loses much of its mood.
- Between Carillon and Remnant the picture is dark for a moment while the light moves on.
- In the last chapter on a small phone, some words stand in front of the machine: one button when the phone is held sideways, the name of the chapter when it is held upright. They stay readable.
- Rime's ice bends a flat picture of the movement inside, and does not trace light through the glass. From a steep angle that can be seen.
- The camera turns fastest after the mirror and when it leaves Remnant, up to 108 degrees in one screen of scrolling. People who get motion sick should switch on "reduce motion". The page has no switch of its own for it.

**Before you publish it**

- There is no preview picture for links shared in chats and social networks. It needs the final web address.
- Words and dates are in English only.

## Typefaces

Bona Nova and National Park, both under the SIL Open Font License 1.1. The licence texts are in `public/type`.
