import { director, SHORTCUT } from './director'
import { STOPS } from './stations'
import { get, set, useOrrery, type StopId } from './store'
import { sound } from '../sound/engine'

/** A five-note scale, so that any run of knocks sounds well. */
const NOTES = [523.25, 587.33, 659.25, 783.99, 880]

/** Pointer, keyboard, address bar and motion preference. Scrolling itself is left to the browser. */
export function listen(): () => void {
  const off: (() => void)[] = []
  const on = <E extends Event>(target: EventTarget, type: string, fn: (e: E) => void) => {
    target.addEventListener(type, fn as EventListener, { passive: true })
    off.push(() => target.removeEventListener(type, fn as EventListener))
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  set({ reduced: calm.matches, pointing: matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse' })
  on<MediaQueryListEvent>(calm, 'change', (e) => set({ reduced: e.matches }))

  on<PointerEvent>(window, 'pointermove', (e) => {
    const { pointer } = director
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1
    pointer.y = 1 - (e.clientY / window.innerHeight) * 2
    pointer.seen = e.pointerType !== 'touch'
    const pointing = e.pointerType === 'touch' ? 'touch' : 'mouse'
    if (pointing !== get().pointing) set({ pointing })
  })
  // A drag that starts on nothing in particular turns the view. Controls keep their own drags.
  let grab: { id: number; x: number; y: number; last: number; far: number } | null = null
  const letGo = () => {
    grab = null
    director.peek.yaw = director.peek.pitch = 0
  }
  const limit = (v: number, most: number) => Math.max(-most, Math.min(most, v))
  on<PointerEvent>(window, 'pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) return
    // Sweeping sideways also winds the machine.
    director.push(((e.clientX - grab.last) / window.innerWidth) * 7)
    grab.last = e.clientX
    grab.far = Math.max(grab.far, Math.hypot(e.clientX - grab.x, e.clientY - grab.y))
    director.peek.yaw = limit((-(e.clientX - grab.x) / window.innerWidth) * 1.1, 0.3)
    // A finger moving up or down is scrolling, so only a mouse tips the view.
    if (e.pointerType !== 'touch') director.peek.pitch = limit((-(e.clientY - grab.y) / window.innerHeight) * 0.6, 0.16)
  })
  on<PointerEvent>(window, 'pointerup', (e) => {
    // A press that never moved is a knock on the machine: the wheels jump and something rings.
    if (grab && e.pointerId === grab.id && grab.far < 6) {
      director.push(2.6)
      sound.chime(NOTES[Math.floor(Math.random() * NOTES.length)], 0.5)
    }
    letGo()
  })
  on(window, 'pointercancel', letGo)
  on(window, 'blur', letGo)

  on<PointerEvent>(window, 'pointerdown', (e) => {
    director.pointer.down = true
    const bare = !(e.target as Element | null)?.closest?.('[data-control]')
    if (bare && e.button === 0 && get().phase === 'live') grab = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, far: 0 }
    if (get().atlas && !(e.target as Element | null)?.closest?.('[data-control]')) set({ atlas: false })
  })
  // Scrolling is travelling, so the astrolabe folds away.
  for (const e of ['wheel', 'touchmove']) on(window, e, () => (get().atlas || get().help) && set({ atlas: false, help: false }))
  on(window, 'pointerup', () => (director.pointer.down = false))
  on(window, 'pointercancel', () => (director.pointer.down = false))
  on(document.documentElement, 'pointerleave', () => (director.pointer.seen = false))

  on<KeyboardEvent>(window, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') {
      if (get().help) set({ help: false })
      else if (get().atlas) set({ atlas: false })
      else director.close()
      return
    }
    if (get().phase !== 'live' || !SHORTCUT.test(e.key)) return
    const here = STOPS.findIndex((s) => s.id === (director.bound ?? get().stop))
    const go = (n: number) => STOPS[n] && director.travel(STOPS[n].id)
    if (e.key === 'ArrowRight') go(here + 1)
    else if (e.key === 'ArrowLeft') go(here - 1)
    else if (/^[1-8]$/.test(e.key)) go(Number(e.key) - 1)
    else if (e.key.toLowerCase() === 't') director.tour()
    else set({ help: !get().help, atlas: false })
  })

  const named = (): StopId | null => STOPS.find((s) => s.id === location.hash.slice(1))?.id ?? null
  set({ stop: named() ?? 'arrival' })
  on(window, 'hashchange', () => {
    const id = named()
    if (id && id !== get().stop) director.travel(id)
  })
  // The address follows the visitor, so a link always leads back to the same chapter.
  off.push(
    useOrrery.subscribe((now, was) => {
      if (now.phase !== 'live' || (now.stop === was.stop && now.phase === was.phase)) return
      const hash = now.stop === 'arrival' ? '' : `#${now.stop}`
      if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search)
    }),
  )
  return () => off.forEach((f) => f())
}
