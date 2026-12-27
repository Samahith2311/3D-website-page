import { create } from 'zustand'

export type PlanetId = 'cinder' | 'rime' | 'fathom' | 'carillon' | 'remnant'
export type StopId = 'arrival' | 'cathedral' | PlanetId | 'heart'
export type Phase = 'loading' | 'unlocking' | 'live'
/** 3 is full quality, 0 is the lowest. */
export type Tier = 0 | 1 | 2 | 3
export type Pointing = 'mouse' | 'touch'

/**
 * Slow facts only. Anything that changes every frame lives in plain objects (see director.ts),
 * so React never re-renders because the camera moved.
 */
export interface OrreryState {
  phase: Phase
  /** Finished loading work divided by total loading work. */
  progress: number
  job: string
  stop: StopId
  open: PlanetId | null
  running: boolean
  sound: boolean
  tier: Tier
  reduced: boolean
  pointing: Pointing
  /** Control under the pointer or keyboard focus, by name. */
  hot: string | null
  focus: string | null
  atlas: boolean
  /** The machine is showing itself round. */
  tour: boolean
  help: boolean
}

export const useOrrery = create<OrreryState>(() => ({
  phase: 'loading',
  progress: 0,
  job: '',
  stop: 'arrival',
  open: null,
  running: false,
  sound: false,
  tier: 3,
  reduced: false,
  pointing: 'mouse',
  hot: null,
  focus: null,
  atlas: false,
  tour: false,
  help: false,
}))

export const get = useOrrery.getState
export const set = useOrrery.setState
