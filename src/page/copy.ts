import type { PlanetId, StopId } from '../core/store'

/** Every word on the site. The 3D letters and the readable page both use this file. */

export interface PartNote {
  name: string
  note: string
}

export interface PlanetCopy {
  name: string
  line: string
  parts: readonly PartNote[]
}

export const PLANETS: Record<PlanetId, PlanetCopy> = {
  cinder: {
    name: 'Cinder',
    line: 'A crust of blackened steel holds a melt that never sets.',
    parts: [
      { name: 'Crust', note: 'Eight plates, forged by hand' },
      { name: 'Cage', note: 'Brass ribs that carry the plates' },
      { name: 'Melt', note: 'Glows for as long as the lamp burns' },
      { name: 'Governor', note: 'Spins to keep the heat even' },
    ],
  },
  rime: {
    name: 'Rime',
    line: 'Ground from ice glass. The movement inside runs cold and exact.',
    parts: [
      { name: 'Mantle', note: 'Ice glass, cut in eighty facets' },
      { name: 'Movement', note: 'Three wheels under one bridge' },
      { name: 'Hairspring', note: 'Steel, heated until it turned blue' },
      { name: 'Seat', note: 'Holds the glass without a screw' },
    ],
  },
  fathom: {
    name: 'Fathom',
    line: 'Thirty-one enamel discs on one camshaft make the tide.',
    parts: [
      { name: 'Tide discs', note: 'Each one lifted by its own cam' },
      { name: 'Camshaft', note: 'One turn is one swell' },
      { name: 'Ship', note: 'Rides the highest disc' },
      { name: 'Core', note: 'Brass, for ballast' },
    ],
  },
  carillon: {
    name: 'Carillon',
    line: 'A music box with rings for a body. Open it and it plays.',
    parts: [
      { name: 'Rings', note: 'Engraved brass, cut from one sheet' },
      { name: 'Cylinder', note: 'Its pins are the tune' },
      { name: 'Comb', note: 'Twenty-four steel teeth, tuned by filing' },
      { name: 'Fly', note: 'Beats the air to hold the tempo' },
    ],
  },
  remnant: {
    name: 'Remnant',
    line: 'The fifth one broke, and the machine stopped with it.',
    parts: [
      { name: 'Shell', note: 'Enamel on brass, held where it broke' },
      { name: 'Mainspring', note: 'Snapped at its third coil' },
      { name: 'Arbor', note: 'Bent, and still in place' },
      { name: 'Dust', note: 'The maker never swept it up' },
    ],
  },
}

export const COPY = {
  title: 'The Orrery',
  arrival: 'A model of a solar system, built by a watchmaker nobody remembers.',
  hint: { mouse: 'Scroll to turn the crank', touch: 'Swipe up to turn the crank' },
  stopped: 'It stopped long ago. Scroll,\nor drag to push it round.',
  cathedral: {
    name: 'Gear Cathedral',
    line: 'Every arch is two wheels in mesh. The first pair counts 60 teeth against 72.',
    mirror: 'The maker hung a mirror outside, so that lamplight could reach the lowest wheels.',
  },
  heart: {
    name: 'The Heart',
    line: 'The balance has been waiting for one push. Pull the lever.',
  },
  finale: {
    name: 'The Winding Key',
    line: 'The dust of the broken planet, back in the sky.',
    since: 'Running since',
    stop: 'Stop the machine',
    back: 'Back to the start',
  },
  sound: { on: 'Turn sound off', off: 'Turn sound on' },
  atlas: 'Chapters',
  tour: { on: 'Stop', off: 'Tour' },
  calm: { on: 'Lively', off: 'Calm' },
  skip: { mouse: 'Double click or press Esc to skip', touch: 'Double tap to skip' },
  help: {
    on: 'Close',
    off: 'Help',
    lines: ['Scroll or swipe to travel', 'Drag to look around', 'Tap empty space to knock', 'Drag a planet to turn it', 'Arrow keys change chapter', 'Keys 1 to 8 jump there', 'T starts the tour'],
  },
} as const

export const NAMES: Record<StopId, string> = {
  arrival: 'Arrival',
  cathedral: COPY.cathedral.name,
  cinder: PLANETS.cinder.name,
  rime: PLANETS.rime.name,
  fathom: PLANETS.fathom.name,
  carillon: PLANETS.carillon.name,
  remnant: PLANETS.remnant.name,
  heart: COPY.heart.name,
}
