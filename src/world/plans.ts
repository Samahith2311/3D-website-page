import { carillon } from './carillon'
import { cathedral } from './cathedral'
import { captions } from '../hud/captions'
import { hud } from '../hud/hud'
import type { Plan } from './chapter'
import { cinder } from './cinder'
import { fathom } from './fathom'
import { frame as cage } from './frame'
import { heart as movement } from './heart'
import { lantern } from './lantern'
import { remnant } from './remnant'
import { rime } from './rime'
import { sky } from './sky'

/** Everything that is built while the loading core turns, grouped by the job that builds it. */
export const frame: readonly Plan[] = [cage, lantern]
export const wheels: readonly Plan[] = [cathedral]
export const worlds: readonly Plan[] = [cinder, rime, fathom, carillon, remnant]
export const heart: readonly Plan[] = [movement, sky]
/** Letters and instruments. They are fitted last, because labels hang from finished planets. */
export const titles: readonly Plan[] = [captions, hud]
