import type { Plan } from './chapter'
import { frame as cage } from './frame'

/** Everything that is built while the loading core turns, grouped by the job that builds it. */
export const frame: readonly Plan[] = [cage]
export const wheels: readonly Plan[] = []
export const worlds: readonly Plan[] = []
export const heart: readonly Plan[] = []
