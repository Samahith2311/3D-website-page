import { Color } from 'three'

/**
 * The six named colours of the machine, its lamp, and heat-blued steel for screws and hairsprings.
 * No other file introduces a hue.
 */
export const HEX = {
  black: '#000000',
  brass: '#C8994B',
  steel: '#1C1E20',
  ivory: '#F0E4CB',
  verdigris: '#4E8C7C',
  ruby: '#A8142E',
  lamp: '#FFB568',
  blued: '#1D3F7A',
} as const

export type Ink = keyof typeof HEX

export const ink = (name: Ink) => new Color(HEX[name])
