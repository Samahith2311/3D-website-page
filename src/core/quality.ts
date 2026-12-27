import { get, set, type Tier } from './store'

/** Highest pixel ratio per tier. */
export const PIXELS: Record<Tier, number> = { 3: 1.5, 2: 1.25, 1: 1, 0: 0.75 }
/** Share of dust and stars drawn per tier. */
export const DENSITY: Record<Tier, number> = { 3: 1, 2: 0.7, 1: 0.45, 0: 0.25 }

const asked = new URLSearchParams(location.search).get('tier')
const pinned = asked !== null && /^[0-3]$/.test(asked)

type Context = WebGLRenderingContext | WebGL2RenderingContext

function cardName(gl: Context) {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}

/** True when the processor would have to draw everything. That gives a few frames per second. */
export const hasNoCard = (gl: Context) => !pinned && /swiftshader|llvmpipe|software|basic render/i.test(cardName(gl))

/** A first guess from the graphics card's name. The monitor below corrects it. */
export function firstTier(gl: Context): Tier {
  if (pinned) return Number(asked) as Tier
  const name = cardName(gl)
  if (matchMedia('(pointer: coarse)').matches) return navigator.hardwareConcurrency >= 8 ? 1 : 0
  if (/rtx|radeon rx [6-9]|apple m\d|arc\(?t?m?\)? [ab]\d/i.test(name)) return 3
  if (/nvidia|geforce|quadro|radeon|apple/i.test(name)) return 2
  return 1
}

/**
 * Drops one quality tier when frames take too long, and climbs back at most once.
 *
 * If a drop does not make frames faster, the screen itself is slow (battery saver, 30 Hz video wall),
 * so the tier is restored and left alone.
 */
export class Monitor {
  private time = 0
  private frames = 0
  private slow = 0
  private steady = 0
  private climbed = false
  private wait = 2
  private trial: { from: Tier; ms: number } | null = null
  private stopped = pinned

  sample(dt: number) {
    if (this.stopped) return
    // A hidden tab or a long stall says nothing about the graphics card.
    if (document.hidden || dt > 0.25) {
      this.time = this.frames = 0
      return
    }
    if (this.wait > 0) {
      this.wait -= dt
      return
    }
    this.time += dt
    this.frames++
    if (this.time < 1) return
    const ms = (this.time / this.frames) * 1000
    this.time = this.frames = 0
    const { tier } = get()

    if (this.trial) {
      const { from, ms: before } = this.trial
      this.trial = null
      if (ms > before * 0.94 && tier < from) {
        set({ tier: from })
        this.stopped = true
        return
      }
    }
    this.slow = ms > 19.5 ? this.slow + 1 : 0
    this.steady = ms < 17.2 ? this.steady + 1 : 0
    if ((this.slow >= 2 || ms > 34) && tier > 0) {
      this.trial = { from: tier, ms }
      this.move((tier - 1) as Tier)
    } else if (this.steady > 24 && !this.climbed && tier < 3 && tier > 0) {
      this.climbed = true
      this.move((tier + 1) as Tier)
    }
  }

  private move(tier: Tier) {
    set({ tier })
    this.slow = this.steady = 0
    this.wait = 1.2
  }
}
