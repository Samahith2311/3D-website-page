import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { centre, place } from '../world/layout'
import { scoreMoods } from './moods'
import { placeAt, scrollFor } from './pace'
import { clamp, damp, mix, Spring } from './path'
import { STOPS, END_S, HEART_S, LOAD_END, LOAD_START, path, POSE, RESTS, stay, stop, stopAt } from './stations'
import { get, set, useOrrery, type PlanetId, type StopId } from './store'
import { sound } from '../sound/engine'

gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ ignoreMobileResize: true })

/** Events that mean the visitor wants to move by hand. */
const HANDS = ['wheel', 'touchstart', 'keydown'] as const
export const SHORTCUT = /^([1-8thTH?]|ArrowLeft|ArrowRight)$/

/** Size of running text on a wide page. It stops shrinking at 17 pixels. */
export const bodySize = (height: number) => clamp(height * 0.0262, 17, 30)

/**
 * What a page of this shape asks for. A `tall` page carries its words under the picture, a wide one beside it.
 * `below` is the same choice for the labels of an open planet. They need less room, so they move later.
 * `lens` widens the view, so that a narrow page still holds the whole subject. It also does so on a small page
 * held sideways, where words take a bigger part of the width than they do on a desk.
 */
export function shape(aspect: number, height: number) {
  const tall = aspect < 1.2 ? 1 : 0
  const crowd = tall ? 1 : Math.max(1, bodySize(height) / (height * 0.0262) / aspect / 0.84)
  return { tall, below: aspect < 0.92 ? 1 : 0, lens: Math.max(Math.pow(1.6 / aspect, 0.55), tall ? 1.5 : 1) * crowd }
}

/** Lens shift of the first view on a wide page. */
const FIRST = path.at(0, [])[POSE.wide]

/**
 * Lens shift for this page. Only the first view has its words on the right. They keep their size on a small page
 * and so take a bigger part of it. The machine then moves left until it ends where they begin.
 */
function slide(v: readonly number[], aspect: number, height: number): [number, number] {
  const { tall, lens } = shape(aspect, height)
  const words = 30 + 15.5 * bodySize(height)
  const need = 1 - (2 * (words + (0.41 * height) / lens)) / (height * aspect)
  const x = v[POSE.wide]
  const wide = x < 0 ? x * Math.max(1, need / FIRST) : x
  return [mix(wide, v[POSE.tall], tall), mix(v[POSE.wide + 1], v[POSE.tall + 1], tall)]
}

/**
 * Turns scroll into one number, `s`, and plays everything from it.
 *
 * ScrollTrigger reads the scrollbar. A critically damped spring gives the camera mass.
 * One paused GSAP timeline holds lights, haze and captions, and is moved to `s` every frame.
 */
class Director {
  /** Where the camera is on the path, and how fast it moves. */
  s = LOAD_START
  speed = 0
  /** Turn of the main drive in radians. Follows scroll, then coasts. */
  crank = 0
  /** Extra turn from the running machine. */
  run = 0
  runSpeed = 0
  /** 0 is lit, 1 is dark. Used to change view without motion. */
  dip = 0
  /** 0 is open, 1 is closed. Drawn as a mechanical iris in front of the lens. */
  shut = 0
  /** Workshop light during loading: 0 before the metal is polished, 1 after. */
  lit = 0
  /** Lamp ignition. */
  ignite = 0
  /** 0 is up, 1 is pulled. */
  lever = 0
  /** Seconds since the lever was pulled. Negative while the machine is stopped. */
  since = -1
  /** The ember flares when the machine starts, then settles. */
  flare = 0
  /** Vertical field of view in use, in degrees. */
  fov = 42
  /** Drawing pixels per page pixel. Changes with the quality tier. */
  ratio = 1
  /** The camera as it stands this frame. Parts that hang in front of the lens follow it. */
  camera = new PerspectiveCamera()
  /** 0 is closed, 1 is fully open. */
  readonly open = { t: 0, id: null as PlanetId | null }
  readonly pose: number[] = new Array(POSE.size).fill(0)
  readonly pointer = { x: 0, y: 0, down: false, seen: false }
  readonly shift = { x: 0, y: 0 }
  aspect = 16 / 9
  height = 900
  unit = 900

  readonly master = gsap.timeline({ paused: true, defaults: { ease: 'none' } })
  private target = 0
  /** Where the camera was last frame. The flight and the dips move `s` between frames. */
  private last = LOAD_START
  /** False while the loading core still holds the camera. */
  private launched = false
  private flying = true
  private readonly spring = new Spring(LOAD_START, 5.4)
  private track: HTMLElement | null = null
  private trigger: ScrollTrigger | null = null
  private carry: gsap.core.Tween | null = null
  private trip: gsap.core.Timeline | null = null
  /** The chapter the camera is on its way to. */
  bound: StopId | null = null
  private coast = 0
  /** Spin given to the wheelwork by hand. */
  private flick = 0
  /** Where a drag asks the view to turn, in radians, and where it has got to. Both return to zero on release. */
  readonly peek = { yaw: 0, pitch: 0 }
  private readonly view = { yaw: 0, pitch: 0 }
  private readonly lean = { x: 0, y: 0 }
  private rest = 0
  private readonly eye = new Vector3()
  private readonly look = new Vector3()
  private readonly q = new Quaternion()
  private readonly up = new Vector3(0, 1, 0)

  constructor() {
    scoreMoods(this.master, this.time)
    // Keeps the timeline long enough to be sought anywhere on the path.
    this.master.set({}, {}, this.time(END_S) + 0.5)
  }

  readonly time = (s: number) => s - LOAD_START

  /** Registers a value that rises to 1 between two scroll positions and falls after them. */
  reveal(from: number, to: number, rise = 0.32, fall = 0.26): { v: number } {
    const r = { v: 0 }
    this.master.fromTo(r, { v: 0 }, { v: 1, duration: rise, ease: 'sine.out', immediateRender: false }, this.time(from))
    this.master.to(r, { v: 0, duration: fall, ease: 'sine.in' }, this.time(to))
    return r
  }

  get maxS() {
    return get().running ? END_S : HEART_S
  }

  attach(track: HTMLElement) {
    this.track = track
    history.scrollRestoration = 'manual'
    this.measure()
    this.trigger = ScrollTrigger.create({
      trigger: track,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        this.target = placeAt(self.scroll() / this.unit)
      },
    })
    let width = window.innerWidth
    const resize = () => {
      // Phone browsers change height when their toolbar hides. Only a real resize may rescale the path.
      if (window.innerWidth === width && matchMedia('(pointer: coarse)').matches) return
      width = window.innerWidth
      const s = this.target
      this.measure()
      this.place(s)
    }
    window.addEventListener('resize', resize)
    const interrupt = (e: Event) => {
      // The tour button and the shortcut keys say for themselves what happens next.
      if (e.type !== 'wheel' && (e.target as Element | null)?.closest?.('[data-control="tour"]')) return
      if (e instanceof KeyboardEvent && SHORTCUT.test(e.key)) return
      this.endTour()
      this.drop()
    }
    for (const e of HANDS) window.addEventListener(e, interrupt, { passive: true })
    return () => {
      window.removeEventListener('resize', resize)
      for (const e of HANDS) window.removeEventListener(e, interrupt)
      this.trigger?.kill()
      this.trigger = null
      this.track = null
    }
  }

  /** Sets the page height for the path that is currently unlocked. */
  measure() {
    if (!this.track) return
    this.unit = Math.max(520, window.innerHeight) * 0.92
    const live = get().phase === 'live'
    // Sections of the readable page sit at the scroll position of their chapter.
    this.track.style.setProperty('--unit', `${this.unit}px`)
    this.track.style.height = live ? `${Math.ceil(scrollFor(this.maxS) * this.unit + window.innerHeight)}px` : '100%'
    ScrollTrigger.refresh()
  }

  private place(s: number) {
    window.scrollTo(0, scrollFor(s) * this.unit)
    this.target = s
    ScrollTrigger.update()
  }

  /** Flight out of the loading core. Resolves when the visitor has control. */
  launch(): Promise<void> {
    const begin = get().stop
    const reduced = get().reduced
    this.launched = true
    return new Promise((done) => {
      const land = () => {
        if (!this.flying) return
        this.flying = false
        for (const e of HANDS) window.removeEventListener(e, early)
        window.removeEventListener('keydown', escape)
        window.removeEventListener('dblclick', skip)
        set({ phase: 'live' })
        this.measure()
        this.place(stop(begin).s)
        // The spring takes over exactly where the flight is, at the speed it has.
        this.spring.snap(this.s)
        this.spring.v = clamp(this.speed, -3, 3)
        done()
      }
      let flight: gsap.core.Timeline | null = null
      const pace = (speed: number, duration: number) => flight && gsap.to(flight, { timeScale: speed, duration, ease: 'power1.out', overwrite: true })
      const calm = gsap.delayedCall(0.5, () => pace(1, 0.8)).pause()
      /**
       * Nobody has to sit through the flight. Turning the wheel makes it faster for as long as the wheel turns,
       * and near the end the first scroll or key takes over.
       */
      const early = () => {
        if (!flight) return
        if (this.s < -0.8) {
          pace(2.6, 0.35)
          calm.restart(true)
          return
        }
        flight.kill()
        gsap.to(this, { ignite: 1, duration: 0.8, ease: 'power1.out' })
        land()
      }
      /** Escape, or a double click or tap, cuts straight to the end of the flight. */
      const skip = () => {
        if (!flight || !this.flying) return
        flight.kill()
        flight = null
        calm.kill()
        gsap
          .timeline()
          .to(this, { dip: 1, duration: 0.25, ease: 'power1.in' })
          .add(() => {
            this.ignite = 1
            this.s = this.rest = this.last = stop(begin).s
            this.speed = 0
            land()
          })
          .to(this, { dip: 0, duration: 0.6, ease: 'power1.out' })
      }
      const escape = (e: KeyboardEvent) => e.key === 'Escape' && skip()
      window.addEventListener('keydown', escape)
      window.addEventListener('dblclick', skip)
      for (const e of HANDS) window.addEventListener(e, early, { passive: true })
      if (reduced || begin !== 'arrival') {
        gsap
          .timeline({ onComplete: land })
          .to(this, { ignite: 1, duration: 0.9, ease: 'power1.inOut' })
          .to(this, { dip: 1, duration: 0.45, ease: 'power1.in' }, '-=0.1')
          .add(() => {
            this.s = this.rest = this.last = stop(begin).s
          })
          .to(this, { dip: 0, duration: 0.7, ease: 'power1.out' })
        return
      }
      flight = gsap
        .timeline({ onComplete: land })
        .to(this, { ignite: 1, duration: 2.4, ease: 'power2.inOut' }, 0)
        .to(this, { s: 0, duration: 6.6, ease: 'sine.inOut' }, 0)
    })
  }

  /** Puts the camera at a scroll position at once. */
  hold(s: number) {
    this.drop()
    this.place(s)
    this.spring.snap(s)
    this.s = this.rest = this.last = s
  }

  /** Moves to a chapter without travelling through the machine. The caller hides the change. */
  cut(id: StopId) {
    set({ open: null })
    this.hold(stop(id).s)
  }

  /**
   * Goes to a chapter. A neighbour is reached by moving through the machine.
   * Anything further away is reached behind the closed iris, so the camera never crosses a wall.
   */
  travel(id: StopId, then?: () => void) {
    const { phase, reduced } = get()
    if (phase !== 'live') return
    this.endTour()
    const s = stop(id).s
    const far = Math.abs(this.s - s)
    if (!then && !this.trip && far < 0.05) return
    // An open iris means nothing is hidden yet, so a near chapter can simply be travelled to.
    if (!then && !reduced && far < 2.4 && this.shut === 0) {
      this.trip?.kill()
      this.trip = null
      this.carryTo(s, 1.6 + far * 0.7)
      this.bound = id
      return
    }
    // Only the latest request counts. The iris carries on from where it is.
    this.trip?.kill()
    this.drop()
    this.bound = id
    const veil = reduced ? 'dip' : 'shut'
    if (!reduced) sound.slide(0.5)
    this.trip = gsap
      .timeline({ onComplete: () => void (this.trip = null) })
      .to(this, { [veil]: 1, duration: reduced ? 0.18 : 0.55, ease: 'power2.inOut' })
      .add(() => {
        then?.()
        this.cut(id)
        this.bound = null
      })
      .add(() => void (reduced || sound.slide(0.6)), '+=0.12')
      .to(this, { [veil]: 0, duration: reduced ? 0.3 : 0.75, ease: 'power2.inOut' })
  }

  /** The lever has been pulled: the machine starts, the last screens unlock, and the page scrolls out by itself. */
  start() {
    if (get().running) return
    this.endTour()
    set({ running: true })
    sound.clunk(1)
    sound.toll()
    gsap.to(this, { lever: 1, duration: 0.3, ease: 'power2.in', overwrite: 'auto' })
    gsap.timeline().to(this, { flare: 1, duration: 0.22, ease: 'power2.out' }).to(this, { flare: 0, duration: 3.4, ease: 'power2.inOut' })
    gsap.delayedCall(get().reduced ? 0.6 : 1.5, () => {
      if (get().running && this.s < HEART_S + 0.4 && this.s > HEART_S - 1) this.carryTo(END_S, 15)
    })
  }

  /** Lets go of a lever that was not pulled far enough. */
  release() {
    gsap.to(this, { lever: 0, duration: 0.5, ease: 'back.out(1.6)', overwrite: 'auto' })
  }

  halt() {
    if (!get().running) return
    this.travel('heart', () => {
      this.lever = 0
      set({ running: false })
    })
  }

  /** Brings the last view into the picture, for a visitor who reaches its buttons by keyboard. */
  toEnd() {
    if (get().running && this.s < END_S - 0.5) this.carryTo(END_S, 3)
  }

  /** Scrolls the page over time. Any input from the visitor takes over at once. */
  carryTo(s: number, seconds: number) {
    this.drop()
    if (get().reduced) {
      this.place(s)
      return
    }
    const y = { v: window.scrollY }
    this.carry = gsap.to(y, {
      v: scrollFor(s) * this.unit,
      duration: seconds,
      ease: 'power1.inOut',
      onUpdate: () => window.scrollTo(0, y.v),
      onComplete: () => {
        this.carry = this.bound = null
      },
    })
  }

  private drop() {
    this.carry?.kill()
    if (this.carry) this.carry = this.bound = null
  }

  private next: gsap.core.Tween | null = null

  /** Carries the visitor from chapter to chapter, waiting at each. Any scroll or key takes back control. */
  tour() {
    if (get().tour) return this.endTour()
    if (get().phase !== 'live' || get().running) return
    set({ help: false, atlas: false, open: null })
    let wait = 0.1
    if (this.target > HEART_S - 0.3) {
      this.travel('arrival')
      wait = 2.5
    }
    set({ tour: true })
    const step = () => {
      const to = STOPS.find((s) => s.s > this.target + 0.3 && s.s <= HEART_S)
      if (!to) return void this.endTour()
      const seconds = Math.min(7, 2.5 + (to.s - this.target))
      this.carryTo(to.s, seconds)
      this.next = gsap.delayedCall(seconds + 3.5, step)
    }
    this.next = gsap.delayedCall(wait, step)
  }

  endTour() {
    if (!get().tour) return
    this.next?.kill()
    this.next = null
    set({ tour: false })
    this.drop()
  }

  /** Sets the wheels turning by hand. Friction stops them again. */
  push(by: number) {
    if (get().reduced) return
    this.flick = clamp(this.flick + by, -7, 7)
  }

  /** How far each planet has been turned by hand, in radians. */
  readonly turned: Record<PlanetId, number> = { cinder: 0, rime: 0, fathom: 0, carillon: 0, remnant: 0 }
  private readonly whirl: Record<PlanetId, number> = { cinder: 0, rime: 0, fathom: 0, carillon: 0, remnant: 0 }

  /** Turns a planet and leaves it spinning at the speed of the hand. */
  turn(id: PlanetId, by: number) {
    this.turned[id] += by
    this.whirl[id] = get().reduced ? 0 : clamp(by * 30, -6, 6)
  }

  toggle(id: PlanetId) {
    this.endTour()
    if (get().open === id) this.close()
    else {
      this.open.id = id
      set({ open: id })
      const [a, b] = stay(id)
      const s = clamp(this.target, a + 0.35, b - 0.35)
      if (Math.abs(s - this.target) > 0.01) this.carryTo(s, 0.6)
    }
  }

  close() {
    if (get().open) set({ open: null })
  }

  update(dt: number, camera: PerspectiveCamera, width: number, height: number) {
    dt = Math.min(dt, 0.05)
    const { reduced, open, running, phase, stop: current } = get()
    this.aspect = width / height
    this.height = height
    this.camera = camera

    if (!this.launched) this.s = damp(this.s, mix(LOAD_START, LOAD_END, get().progress), 1.6, dt)
    else if (!this.flying) {
      if (reduced) this.settle()
      else this.s = this.spring.step(this.target, dt)
    }
    this.speed = dt > 0 ? (this.s - this.last) / dt : 0
    this.last = this.s
    this.master.time(this.time(clamp(this.s, LOAD_START, END_S)), false)

    // The wheelwork is heavy: scrolling pushes it, friction stops it.
    const push = clamp(this.speed, -4, 4)
    this.coast = reduced ? 0 : damp(this.coast, push * 0.55, Math.abs(push) > Math.abs(this.coast) ? 5 : 0.9, dt)
    this.since = running ? Math.max(0, this.since) + dt : -1
    this.runSpeed = damp(this.runSpeed, running ? (reduced ? 0.12 : 1) : 0, running ? 0.45 : 0.9, dt)
    this.run += this.runSpeed * dt
    this.flick = damp(this.flick, 0, 1.1, dt)
    this.crank += this.flick * dt
    for (const id of Object.keys(this.turned) as PlanetId[]) {
      if (open === id) {
        // An open planet swings back to face the visitor, where its labels were laid out.
        this.turned[id] = damp(this.turned[id], Math.round(this.turned[id] / (Math.PI * 2)) * Math.PI * 2, 4, dt)
        this.whirl[id] = 0
      } else {
        this.turned[id] += this.whirl[id] * dt
        this.whirl[id] = damp(this.whirl[id], 0, 1.6, dt)
      }
    }
    this.crank += (reduced ? this.speed * 0.35 : this.coast) * dt * 1.6 + this.runSpeed * dt * 1.15

    if (phase === 'live') {
      const now = stopAt(this.s)
      if (now !== current) set({ stop: now })
      if (open) {
        const [a, b] = stay(open)
        if (this.s < a || this.s > b) this.close()
      }
    }

    path.at(this.s, this.pose)
    this.aim(dt, camera)
  }

  /** Reduced motion: hold the nearest station, and change station under a short dip of the light. */
  private settle() {
    let best = RESTS[0]
    for (const r of RESTS) if (Math.abs(r - this.target) < Math.abs(best - this.target)) best = r
    if (best === this.rest) return
    this.rest = best
    gsap
      .timeline()
      .to(this, { dip: 1, duration: 0.16, ease: 'none', overwrite: 'auto' })
      .add(() => {
        this.s = this.rest
        this.spring.snap(this.rest)
      })
      .to(this, { dip: 0, duration: 0.26, ease: 'none' })
  }

  private aim(dt: number, camera: PerspectiveCamera) {
    const v = this.pose
    const { open, reduced, pointing } = get()
    const { below, lens } = shape(this.aspect, this.height)

    this.eye.set(v[0], v[1], v[2])
    this.look.set(v[3], v[4], v[5])
    let fov = v[POSE.fov]
    let [sx, sy] = slide(v, this.aspect, this.height)

    // An open planet pulls the camera back and to the middle, so labels fit on both sides.
    const o = this.open
    o.t = reduced ? (open ? 1 : 0) : damp(o.t, open ? 1 : 0, open ? 2.6 : 4, dt)
    if (o.t < 0.001 && !open) o.id = null
    if (o.id) {
      const k = o.t * o.t * (3 - 2 * o.t)
      const pl = place(o.id)
      const c = centre(pl)
      const d = this.eye.distanceTo(c)
      this.eye.sub(c).multiplyScalar(mix(1, this.spread(o.id, d, below), k)).add(c)
      sx = mix(sx, 0, k)
      sy = mix(sy, mix(0.02, 0.2, below), k)
      v[POSE.focus] = this.eye.distanceTo(c)
      v[POSE.sharp] = mix(v[POSE.sharp], pl.radius * 5, k)
    }

    fov = MathUtils.RAD2DEG * 2 * Math.atan(Math.tan((fov * MathUtils.DEG2RAD) / 2) * lens)
    fov = Math.min(fov, 84)

    // The visitor leans slightly with the pointer.
    const lean = reduced || pointing === 'touch' || get().phase !== 'live' ? 0 : 1
    this.lean.x = damp(this.lean.x, this.pointer.x * lean, 1.9, dt)
    this.lean.y = damp(this.lean.y, this.pointer.y * lean, 1.9, dt)
    const reach = Math.min(12, this.eye.distanceTo(this.look)) * 0.036
    camera.position.copy(this.eye)
    camera.up.copy(this.up)
    camera.lookAt(this.look)
    // A drag walks the view round what it is looking at.
    this.view.yaw = damp(this.view.yaw, this.peek.yaw, 7, dt)
    this.view.pitch = damp(this.view.pitch, this.peek.pitch, 7, dt)
    this.q.copy(camera.quaternion)
    camera.position.sub(this.look).applyAxisAngle(this.up, this.view.yaw)
    camera.position.applyAxisAngle(this.eye.set(1, 0, 0).applyQuaternion(this.q).applyAxisAngle(this.up, this.view.yaw), this.view.pitch).add(this.look)
    camera.lookAt(this.look)
    this.q.copy(camera.quaternion)
    camera.position.add(this.eye.set(this.lean.x * reach, this.lean.y * reach * 0.6, 0).applyQuaternion(this.q))
    camera.lookAt(this.look)
    if (v[POSE.roll]) camera.rotateZ(v[POSE.roll])

    camera.fov = this.fov = fov
    camera.aspect = this.aspect
    this.shift.x = sx
    this.shift.y = sy
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[8] = -sx
    camera.projectionMatrix.elements[9] = -sy
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    camera.updateMatrixWorld()
  }

  private spread(id: PlanetId, distance: number, below: number) {
    const want = { cinder: 15.5, rime: 16.5, fathom: 21, carillon: 23.5, remnant: 21.5 }[id]
    return (want / distance) * mix(1, 1.12, below)
  }

  /** The camera a caption is laid out for: its own station, ignoring lean and open planets. */
  still(s: number, aspect: number) {
    const v = path.at(s, [])
    const { tall, lens } = shape(aspect, this.height)
    const half = Math.min(Math.tan(MathUtils.DEG2RAD * 42), Math.tan((v[POSE.fov] * MathUtils.DEG2RAD) / 2) * lens)
    const eye = new Vector3(v[0], v[1], v[2])
    const cam = new PerspectiveCamera()
    cam.position.copy(eye)
    cam.lookAt(v[3], v[4], v[5])
    return {
      eye,
      quaternion: cam.quaternion.clone(),
      half,
      shift: slide(v, aspect, this.height),
      focus: v[POSE.focus],
      tall,
    }
  }
}

export const director = new Director()

useOrrery.subscribe((now, was) => {
  if (now.running !== was.running) director.measure()
})
