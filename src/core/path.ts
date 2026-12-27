/**
 * A smooth track through keyframes: cubic Hermite, continuous in position and velocity.
 *
 * `flow` scales the tangent at a key. Low values make the camera lean in and rest there,
 * 1 lets it pass straight through.
 */
export interface TrackKey {
  s: number
  flow?: number
  v: readonly number[]
}

export class Track {
  private readonly keys: readonly TrackKey[]
  private readonly tangents: number[][]
  readonly size: number

  constructor(keys: readonly TrackKey[]) {
    this.keys = keys
    this.size = keys[0].v.length
    const n = keys.length
    this.tangents = keys.map((k, i) => {
      const a = keys[Math.max(0, i - 1)]
      const b = keys[Math.min(n - 1, i + 1)]
      const h0 = k.s - a.s
      const h1 = b.s - k.s
      const flow = k.flow ?? 1
      return k.v.map((v, c) => {
        if (i === 0 || i === n - 1) return 0
        const d0 = (v - a.v[c]) / h0
        const d1 = (b.v[c] - v) / h1
        // The steeper side is weighted by the shorter interval, so uneven spacing does not cause overshoot.
        return (flow * (d0 * h1 + d1 * h0)) / (h0 + h1)
      })
    })
  }

  get start() {
    return this.keys[0].s
  }

  get end() {
    return this.keys[this.keys.length - 1].s
  }

  at(s: number, out: number[]): number[] {
    const { keys, tangents } = this
    const last = keys.length - 1
    if (s <= keys[0].s) return copy(keys[0].v, out)
    if (s >= keys[last].s) return copy(keys[last].v, out)
    let i = 0
    while (s > keys[i + 1].s) i++
    const a = keys[i]
    const b = keys[i + 1]
    const h = b.s - a.s
    const t = (s - a.s) / h
    const t2 = t * t
    const t3 = t2 * t
    const h00 = 2 * t3 - 3 * t2 + 1
    const h10 = t3 - 2 * t2 + t
    const h01 = -2 * t3 + 3 * t2
    const h11 = t3 - t2
    for (let c = 0; c < this.size; c++) out[c] = h00 * a.v[c] + h10 * h * tangents[i][c] + h01 * b.v[c] + h11 * h * tangents[i + 1][c]
    return out
  }
}

function copy(v: readonly number[], out: number[]) {
  for (let c = 0; c < v.length; c++) out[c] = v[c]
  return out
}

/** Critically damped spring, solved exactly, so it is stable at any frame rate. */
export class Spring {
  x: number
  v = 0
  private readonly omega: number

  constructor(x: number, omega: number) {
    this.x = x
    this.omega = omega
  }

  step(target: number, dt: number): number {
    const e = Math.exp(-this.omega * dt)
    const d = this.x - target
    const k = (this.v + this.omega * d) * dt
    this.v = (this.v - this.omega * k) * e
    this.x = target + (d + k) * e
    return this.x
  }

  snap(x: number) {
    this.x = x
    this.v = 0
  }
}

export const clamp = (x: number, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (lo: number, hi: number, x: number) => {
  const t = clamp((x - lo) / (hi - lo))
  return t * t * (3 - 2 * t)
}
/** Frame-rate independent approach toward a target. */
export const damp = (x: number, target: number, rate: number, dt: number) => mix(target, x, Math.exp(-rate * dt))
