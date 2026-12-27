import { cathedral } from './cathedral'
import type { Plan } from './chapter'
import { cinder } from './cinder'
import { frame as cage } from './frame'
import { lantern } from './lantern'

/** Everything that is built while the loading core turns, grouped by the job that builds it. */
export const frame: readonly Plan[] = [cage, lantern]
export const wheels: readonly Plan[] = [cathedral]
export const worlds: readonly Plan[] = [cinder]
export const heart: readonly Plan[] = []
