import { director } from './director'
import { STOPS } from './stations'
import { get, set, useOrrery, type StopId } from './store'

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
  let grab: { id: number; x: number; y: number } | null = null
  const letGo = () => {
    grab = null
    director.peek.yaw = director.peek.pitch = 0
  }
  const limit = (v: number, most: number) => Math.max(-most, Math.min(most, v))
  on<PointerEvent>(window, 'pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) return
    director.peek.yaw = limit((-(e.clientX - grab.x) / window.innerWidth) * 1.4, 0.42)
    // A finger moving up or down is scrolling, so only a mouse tips the view.
    if (e.pointerType !== 'touch') director.peek.pitch = limit((-(e.clientY - grab.y) / window.innerHeight) * 0.6, 0.16)
  })
  on(window, 'pointerup', letGo)
  on(window, 'pointercancel', letGo)
  on(window, 'blur', letGo)

  on<PointerEvent>(window, 'pointerdown', (e) => {
    director.pointer.down = true
    const bare = !(e.target as Element | null)?.closest?.('[data-control]')
    if (bare && e.button === 0 && get().phase === 'live') grab = { id: e.pointerId, x: e.clientX, y: e.clientY }
    if (get().atlas && !(e.target as Element | null)?.closest?.('[data-control]')) set({ atlas: false })
  })
  // Scrolling is travelling, so the astrolabe folds away.
  for (const e of ['wheel', 'touchmove']) on(window, e, () => get().atlas && set({ atlas: false }))
  on(window, 'pointerup', () => (director.pointer.down = false))
  on(window, 'pointercancel', () => (director.pointer.down = false))
  on(document.documentElement, 'pointerleave', () => (director.pointer.seen = false))

  on<KeyboardEvent>(window, 'keydown', (e) => {
    if (e.key !== 'Escape') return
    if (get().atlas) set({ atlas: false })
    else director.close()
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
