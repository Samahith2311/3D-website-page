import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { controls } from '../core/controls'
import { director } from '../core/director'
import { listen } from '../core/input'
import { scrollFor } from '../core/pace'
import { stop } from '../core/stations'
import { get, set, useOrrery, type PlanetId, type StopId } from '../core/store'
import { sound } from '../sound/engine'
import { COPY, NAMES, PLANETS } from './copy'

/**
 * The readable page behind the scene: every word in reading order, and a real button for every 3D control.
 * Each section sits at the scroll position of its chapter, so moving through the text moves the camera.
 */

interface PartProps {
  id: string
  children: ReactNode
  press: () => void
  /** Chapter to visit when this control takes keyboard focus. */
  home?: StopId
  /** Anything else that must happen before a focused control can be seen. */
  reach?: () => void
  /** A second, larger target for something that already has a named button. */
  echo?: boolean
  round?: boolean
  pressed?: boolean
  expanded?: boolean
  current?: boolean
  drag?: (e: PointerEvent<HTMLButtonElement>) => void
  /** Like drag, but a finger can still scroll the page from here. */
  turn?: (e: PointerEvent<HTMLButtonElement>) => void
}

function Part({ id, children, press, home, reach, echo, round, pressed, expanded, current, drag, turn }: PartProps) {
  const ref = useCallback((el: HTMLButtonElement | null) => controls.button(id, el), [id])
  return (
    <button
      ref={ref}
      type="button"
      className={`part${round ? ' round' : ''}${drag ? ' drag' : ''}`}
      data-control={id}
      data-live="false"
      aria-hidden={echo}
      tabIndex={echo ? -1 : undefined}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-current={current ? 'step' : undefined}
      onPointerEnter={(e) => e.pointerType !== 'touch' && set({ hot: id })}
      onPointerLeave={() => get().hot === id && set({ hot: null })}
      onPointerDown={drag ?? turn}
      onPointerMove={drag ?? turn}
      onPointerUp={drag ?? turn}
      onPointerCancel={drag ?? turn}
      onFocus={(e) => {
        if (!e.currentTarget.matches(':focus-visible')) return
        set({ focus: id })
        if (home && (director.bound ?? get().stop) !== home) director.travel(home)
        reach?.()
      }}
      onBlur={() => get().focus === id && set({ focus: null })}
      onClick={press}
    >
      {children}
    </button>
  )
}

function Section({ id, children }: { id: StopId; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-name`} style={{ top: `calc(var(--unit, 100vh) * ${scrollFor(stop(id).s)})` }}>
      {children}
    </section>
  )
}

/** A planet can be turned by dragging across it. The click that ends a drag does not open it. */
function useSpin(id: PlanetId) {
  const hand = useRef({ on: false, from: 0, x: 0, moved: false })
  const move = useCallback(
    (e: PointerEvent<HTMLButtonElement>) => {
      const h = hand.current
      if (e.type === 'pointerdown') {
        Object.assign(h, { on: true, from: e.clientX, x: e.clientX, moved: false })
        e.currentTarget.setPointerCapture(e.pointerId)
      } else if (e.type === 'pointermove' && h.on) {
        if (Math.abs(e.clientX - h.from) > 5) h.moved = true
        if (h.moved) director.turn(id, ((e.clientX - h.x) / window.innerWidth) * 6)
        h.x = e.clientX
      } else h.on = false
    },
    [id],
  )
  const tap = useCallback(() => {
    if (hand.current.moved) hand.current.moved = false
    else {
      sound.press()
      director.toggle(id)
    }
  }, [id])
  return { move, tap }
}

function Planet({ id }: { id: PlanetId }) {
  const spin = useSpin(id)
  const open = useOrrery((s) => s.open === id)
  const c = PLANETS[id]
  return (
    <Section id={id}>
      <Part id={`globe:${id}`} echo round press={spin.tap} turn={spin.move}>
        {c.name}
      </Part>
      <h2 className="said" id={`${id}-name`}>
        {c.name}
      </h2>
      <p className="said">{c.line}</p>
      <Part id={`open:${id}`} home={id} press={() => (sound.press(), director.toggle(id))}>
        {open ? `Close ${c.name}` : `Open ${c.name}`}
      </Part>
      <dl className="said" hidden={!open}>
        {c.parts.map((p) => (
          <div key={p.name}>
            <dt>{p.name}</dt>
            <dd>{p.note}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}

/** The lever answers to a drag, a click and the keyboard. A click that ends a drag is ignored. */
function useLever() {
  const drag = useRef({ on: false, y: 0, from: 0, moved: false })
  const move = useCallback((e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (get().running) return
    if (e.type === 'pointerdown') {
      Object.assign(d, { on: true, y: e.clientY, from: director.lever, moved: false })
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if (!d.on) return
    if (e.type === 'pointermove') {
      const travel = Math.max(90, window.innerHeight * 0.2)
      const pull = d.from + (e.clientY - d.y) / travel
      if (Math.abs(e.clientY - d.y) > 5) d.moved = true
      director.lever = Math.max(0, Math.min(1, pull))
      if (director.lever >= 1) {
        d.on = false
        director.start()
      }
      return
    }
    d.on = false
    if (director.lever > 0.55) director.start()
    else director.release()
  }, [])
  const press = useCallback(() => {
    if (drag.current.moved) drag.current.moved = false
    else director.start()
  }, [])
  return { move, press }
}

export function Page() {
  const track = useRef<HTMLElement>(null)
  const { phase, progress, stop: now, running, atlas, sound: on, tour, help, reduced } = useOrrery()
  const lever = useLever()

  useEffect(() => {
    const quiet = listen()
    const detach = director.attach(track.current!)
    return () => {
      detach()
      quiet()
    }
  }, [])

  const live = phase === 'live'
  return (
    <main ref={track} className="track" aria-busy={!live}>
      {!live && (
        <progress className="said" max={100} value={Math.floor(progress * 100)} aria-label="Loading the machine">
          {Math.floor(progress * 100)}%
        </progress>
      )}

      <Section id="arrival">
        <h1 className="said" id="arrival-name">
          {COPY.title}
        </h1>
        <p className="said">{COPY.arrival}</p>
        <p className="said">{COPY.stopped}</p>
      </Section>

      <nav aria-label="Chapters" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && set({ atlas: false })}>
        <Part id="atlas" round expanded={atlas} press={() => (sound.press(), set({ atlas: !atlas }))}>
          {COPY.atlas}
        </Part>
        {(Object.keys(NAMES) as StopId[]).map((id) => (
          <Part key={id} id={`go:${id}`} current={now === id} reach={() => set({ atlas: true })} press={() => (sound.press(), set({ atlas: false }), director.travel(id))}>
            {NAMES[id]}
          </Part>
        ))}
      </nav>
      <Part id="sound" round press={() => (sound.toggle(!on), set({ sound: !on }))}>
        {on ? COPY.sound.on : COPY.sound.off}
      </Part>
      <Part id="tour" pressed={tour} press={() => (sound.press(), director.tour())}>
        {tour ? 'Stop the tour' : 'Start the guided tour'}
      </Part>
      <Part id="calm" pressed={reduced} press={() => (sound.press(), director.endTour(), set({ reduced: !reduced }))}>
        Reduce motion
      </Part>
      <Part id="help" expanded={help} press={() => (sound.press(), set({ help: !help, atlas: false }))}>
        {help ? 'Close the help' : 'Show the controls'}
      </Part>
      <ul className="said" hidden={!help}>
        {COPY.help.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <Section id="cathedral">
        <h2 className="said" id="cathedral-name">
          {COPY.cathedral.name}
        </h2>
        <p className="said">{COPY.cathedral.line}</p>
        <p className="said">{COPY.cathedral.mirror}</p>
      </Section>

      <Planet id="cinder" />
      <Planet id="rime" />
      <Planet id="fathom" />
      <Planet id="carillon" />
      <Planet id="remnant" />

      <Section id="heart">
        <h2 className="said" id="heart-name">
          {COPY.heart.name}
        </h2>
        <p className="said">{COPY.heart.line}</p>
        <Part id="lever" home="heart" pressed={running} press={lever.press} drag={lever.move}>
          Pull the lever
        </Part>
        <div hidden={!running}>
          <p className="said" role="status">
            {running ? `${COPY.finale.name}. ${COPY.finale.line}` : ''}
          </p>
          <Part id="again" reach={() => director.toEnd()} press={() => (sound.press(), director.travel('arrival'))}>
            {COPY.finale.back}
          </Part>
          <Part id="halt" reach={() => director.toEnd()} press={() => (sound.press(), director.halt())}>
            {COPY.finale.stop}
          </Part>
        </div>
      </Section>
    </main>
  )
}
