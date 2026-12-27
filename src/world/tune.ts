/**
 * The tune on Carillon's cylinder: eight bars turned into pin positions.
 * Written for this machine, in D minor without the sixth, which keeps any two notes agreeable.
 */

const SCALE = [0, 2, 3, 5, 7, 10]
/** Twenty-four teeth, low to high, in hertz. */
export const NOTES: readonly number[] = Array.from({ length: 24 }, (_, i) => 293.66 * Math.pow(2, Math.floor(i / 6) + SCALE[i % 6] / 12) / 2)

export interface Pin {
  /** Position around the cylinder, 0 to 1. */
  step: number
  /** Which tooth it lifts. */
  note: number
}

const BARS = 8
const BEATS = 6

/** Upper line as scale steps, one row per bar. A dot is a rest. */
const MELODY = [
  '16 . 14 13 . 12',
  '13 . . 10 . .',
  '12 . 13 14 . 16',
  '15 . . 13 . .',
  '18 . 16 15 . 14',
  '16 . . 12 . 13',
  '14 . 13 12 . 10',
  '12 . . . . .',
]
const BASS = [
  [0, 4],
  [3, 7],
  [2, 6],
  [4, 8],
  [0, 4],
  [2, 6],
  [3, 7],
  [0, 6],
]

export const TUNE: readonly Pin[] = [
  ...MELODY.flatMap((row, bar) =>
    row.split(' ').flatMap((x, beat): Pin[] => (x === '.' ? [] : [{ step: (bar + beat / BEATS) / BARS, note: Number(x) }])),
  ),
  // Under it, a rocking figure in eighth notes that never stops, the way small music boxes fill the air.
  ...BASS.flatMap(([a, b], bar): Pin[] =>
    [a, b, b + 2, b + 4, b + 2, b, a + 2, b, b + 3, b + 5, b + 3, b].map((note, i) => ({ step: (bar + i / 12) / BARS, note })),
  ),
  // High grace notes, so the comb is used from end to end.
  ...[21, 23, 20, 22].map((note, i): Pin => ({ step: (i * 2 + 1.84) / BARS, note })),
]
