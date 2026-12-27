import { clamp } from '../core/path'

interface Mode {
  /** Frequency in hertz, decay time in seconds, level. */
  f: number
  t: number
  a: number
}

/**
 * Every sound is synthesised here. No audio context exists until the visitor opens the horn.
 *
 * Struck parts are modelled as a few decaying sine modes plus a short burst of noise,
 * which is how small pieces of metal really ring.
 */
class Engine {
  private ctx: AudioContext | null = null
  private out!: GainNode
  private dry!: GainNode
  private wet!: GainNode
  private noise!: AudioBuffer
  private humGain!: GainNode
  private humTone!: BiquadFilterNode
  /** Strength of the latest struck sound. The horn moves with it and lets it die away. */
  beat = 0
  private on = false
  private last = 0
  private tock = false

  get live() {
    return this.on && this.ctx !== null
  }

  /** Must be called from a click or key press the first time, or the browser keeps it silent. */
  toggle(on: boolean) {
    this.on = on
    if (on && !this.ctx) this.build()
    const ctx = this.ctx
    if (!ctx) return
    if (on) void ctx.resume()
    this.out.gain.cancelScheduledValues(ctx.currentTime)
    this.out.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, on ? 0.35 : 0.08)
    if (!on) window.setTimeout(() => !this.on && void ctx.suspend(), 600)
  }

  private build() {
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    this.ctx = ctx
    this.out = ctx.createGain()
    this.out.gain.value = 0
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -14
    limit.ratio.value = 6
    this.out.connect(limit).connect(ctx.destination)

    this.dry = ctx.createGain()
    this.dry.connect(this.out)
    const room = ctx.createConvolver()
    room.buffer = this.hall(ctx, 2.6)
    this.wet = ctx.createGain()
    this.wet.gain.value = 0.22
    this.wet.connect(room).connect(this.out)

    const n = ctx.sampleRate
    this.noise = ctx.createBuffer(1, n, n)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1

    // The hum of a large slow train: a low fifth, slightly out of tune, behind a filter that opens with speed.
    this.humGain = ctx.createGain()
    this.humGain.gain.value = 0
    this.humTone = ctx.createBiquadFilter()
    this.humTone.type = 'lowpass'
    this.humTone.frequency.value = 140
    this.humTone.Q.value = 0.7
    this.humTone.connect(this.humGain)
    this.humGain.connect(this.dry)
    this.humGain.connect(this.wet)
    for (const [f, type, a] of [
      [55, 'triangle', 0.5],
      [55.37, 'sawtooth', 0.14],
      [82.6, 'triangle', 0.26],
      [110.2, 'sine', 0.16],
    ] as const) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = type
      o.frequency.value = f
      g.gain.value = a
      o.connect(g).connect(this.humTone)
      o.start()
    }
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.on) return
      void (document.hidden ? this.ctx.suspend() : this.ctx.resume())
    })
  }

  /** Echo of a large metal room, made from decaying noise. */
  private hall(ctx: AudioContext, seconds: number) {
    const n = Math.floor(ctx.sampleRate * seconds)
    const b = ctx.createBuffer(2, n, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c)
      let soft = 0
      for (let i = 0; i < n; i++) {
        const t = i / n
        soft += ((Math.random() * 2 - 1) - soft) * (0.55 - 0.42 * t)
        d[i] = soft * Math.pow(1 - t, 3.2)
      }
    }
    return b
  }

  private strike(modes: readonly Mode[], level: number, hiss: { f: number; q: number; t: number; a: number } | null, echo = 1) {
    if (!this.live) return
    this.beat = Math.max(this.beat, Math.min(1, level))
    const ctx = this.ctx!
    const now = ctx.currentTime + 0.002
    const bus = ctx.createGain()
    bus.gain.value = level
    bus.connect(this.dry)
    const send = ctx.createGain()
    send.gain.value = echo
    bus.connect(send).connect(this.wet)
    let longest = 0
    for (const m of modes) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = m.f
      g.gain.setValueAtTime(0, now)
      g.gain.linearRampToValueAtTime(m.a, now + 0.0015)
      g.gain.exponentialRampToValueAtTime(0.0001, now + m.t)
      o.connect(g).connect(bus)
      o.start(now)
      o.stop(now + m.t + 0.02)
      longest = Math.max(longest, m.t)
    }
    if (hiss) {
      const s = ctx.createBufferSource()
      s.buffer = this.noise
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.value = hiss.f
      f.Q.value = hiss.q
      const g = ctx.createGain()
      g.gain.setValueAtTime(hiss.a, now)
      g.gain.exponentialRampToValueAtTime(0.0001, now + hiss.t)
      s.connect(f).connect(g).connect(bus)
      s.start(now, Math.random() * 0.8, hiss.t + 0.02)
      longest = Math.max(longest, hiss.t)
    }
    window.setTimeout(() => bus.disconnect(), (longest + 0.3) * 1000)
  }

  /** One tooth passing. Strength 0 to 1. */
  tick(strength: number) {
    if (!this.live) return
    const now = this.ctx!.currentTime
    if (now - this.last < 0.045) return
    this.last = now
    this.tock = !this.tock
    const p = this.tock ? 0.86 : 1
    this.strike(
      [
        { f: 1750 * p, t: 0.05, a: 0.1 },
        { f: 4180 * p, t: 0.028, a: 0.06 },
      ],
      0.16 + 0.34 * clamp(strength),
      { f: 3300 * p, q: 2.4, t: 0.024, a: 0.7 },
      0.7,
    )
  }

  /** A wheel dropping onto its arbor. */
  clack(pitch: number) {
    const f = 300 + 260 * pitch
    this.strike(
      [
        { f, t: 0.22, a: 0.32 },
        { f: f * 2.71, t: 0.14, a: 0.2 },
        { f: f * 5.18, t: 0.07, a: 0.12 },
      ],
      0.5,
      { f: 1900, q: 0.9, t: 0.04, a: 0.6 },
    )
  }

  /** Bolts, hinges and the lever. */
  clunk(weight: number) {
    const f = 118 - 44 * weight
    this.strike(
      [
        { f, t: 0.6 + 0.5 * weight, a: 0.8 },
        { f: f * 1.94, t: 0.42, a: 0.34 },
        { f: f * 3.31, t: 0.22, a: 0.2 },
        { f: f * 7.6, t: 0.1, a: 0.1 },
      ],
      0.75,
      { f: 640, q: 0.8, t: 0.09, a: 0.7 },
    )
  }

  /** A small button seating. */
  press() {
    this.strike(
      [
        { f: 640, t: 0.06, a: 0.22 },
        { f: 1490, t: 0.04, a: 0.12 },
      ],
      0.5,
      { f: 2400, q: 1.4, t: 0.02, a: 0.5 },
      0.4,
    )
  }

  /** A steel comb tooth, plucked. */
  chime(f: number, velocity = 1) {
    this.strike(
      [
        { f, t: 2.4, a: 0.34 },
        { f: f * 2.003, t: 1.1, a: 0.07 },
        { f: f * 6.27, t: 0.16, a: 0.06 },
      ],
      0.42 * velocity,
      { f: 5200, q: 2, t: 0.012, a: 0.16 },
      1.6,
    )
  }

  /** The machine starting again: one deep bell. */
  toll() {
    this.strike(
      [
        { f: 55, t: 7, a: 0.7 },
        { f: 110.6, t: 5.5, a: 0.32 },
        { f: 131.2, t: 5, a: 0.24 },
        { f: 165.4, t: 4, a: 0.2 },
        { f: 221.7, t: 3, a: 0.13 },
        { f: 441, t: 1.6, a: 0.06 },
      ],
      0.8,
      { f: 300, q: 0.6, t: 0.3, a: 0.4 },
      2,
    )
  }

  /** Blades sliding over each other. */
  slide(seconds: number) {
    if (!this.live) return
    const ctx = this.ctx!
    const now = ctx.currentTime
    const s = ctx.createBufferSource()
    s.buffer = this.noise
    s.loop = true
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 1.6
    f.frequency.setValueAtTime(900, now)
    f.frequency.exponentialRampToValueAtTime(3600, now + seconds)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, now)
    g.gain.linearRampToValueAtTime(0.09, now + seconds * 0.4)
    g.gain.linearRampToValueAtTime(0, now + seconds)
    s.connect(f).connect(g).connect(this.dry)
    s.start(now)
    s.stop(now + seconds + 0.05)
  }

  /** Follows the machine. `speed` is the turning speed of the main drive, `space` is 0 in open air and 1 inside the base. */
  follow(speed: number, space: number) {
    if (!this.live) return
    const now = this.ctx!.currentTime
    const v = clamp(Math.abs(speed) / 2)
    this.humGain.gain.setTargetAtTime(0.05 + 0.17 * v + 0.05 * space, now, 0.25)
    this.humTone.frequency.setTargetAtTime(130 + 420 * v + 120 * space, now, 0.25)
    this.wet.gain.setTargetAtTime(0.16 + 0.36 * space, now, 0.6)
  }
}

export const sound = new Engine()
