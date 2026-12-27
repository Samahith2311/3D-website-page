import { Group, Vector3 } from 'three'
import { damp, mix, clamp } from '../core/path'
import { get } from '../core/store'
import { COPY } from '../page/copy'
import { cutLetters, lettering, veil } from './lettering'
import { hang, onHud, page, perPixel } from './lens'
import { cutPlaque, PLAQUE, plaque } from './plaque'

/**
 * Three plaques, for the guided tour, for calm motion and for help, and the card that help opens.
 * The card hangs nearer the lens than any caption, so its shade falls over them.
 */

const TOUR = [COPY.tour.off, COPY.tour.on]
const HELP = [COPY.help.off, COPY.help.on]
const CALM = [COPY.calm.off, COPY.calm.on]
const CARD = 6
const LINE = 1.75
/** The first lines of the card work with a finger. The rest are about keys. */
const BY_TOUCH = 4
const GAP = 0.7
/** Page pixels the horn and the astrolabe take from each bottom corner. */
const CORNER = 92

export const dockSteps = [() => void cutPlaque(TOUR), () => void cutPlaque(HELP), () => void cutPlaque(CALM), ...COPY.help.lines.map((text) => () => void cutLetters({ text, face: 'router', wrap: Infinity }))]

export function dock() {
  const root = new Group()
  const tour = plaque('tour', TOUR)
  const help = plaque('help', HELP)
  const calm = plaque('calm', CALM)
  const row = [tour, calm, help]
  root.add(...row.map((p) => p.root))

  const card = new Group()
  const lines = COPY.help.lines.map((text) => lettering({ text, face: 'router', wrap: Infinity }))
  const widest = Math.max(...lines.map((l) => l.width))
  const shade = veil(0.94)
  shade.mesh.position.z = -0.4
  card.add(shade.mesh, ...lines.map((l) => l.mesh))
  let rows = 0
  const lay = (count: number) => {
    if (count === rows) return
    rows = count
    shade.mesh.scale.set(widest * 1.15, count * LINE * 1.2, 1)
    lines.forEach((l, i) => {
      l.mesh.visible = i < count
      l.mesh.position.set(-l.width / 2, ((count - 1) / 2 - i) * LINE, 0)
    })
  }
  root.add(card)
  onHud(root)

  let shown = 0
  let open = 0
  const at = new Vector3()

  return {
    root,
    update(dt: number) {
      const { phase, atlas, running, open: planet, help: asked, tour: touring, reduced } = get()
      const { visible, tall, left, right, bottom, width } = page
      // Out of the way of the astrolabe, of the labels of an open planet, and of the finale.
      shown = damp(shown, phase === 'live' && !atlas && !running && !planet ? 1 : 0, 6, dt)
      const em = mix(clamp(visible * 0.019, 15, 20), 12.5, tall)
      const u = perPixel() * em
      const all = (row.reduce((sum, p) => sum + p.width, 0) + GAP * (row.length - 1)) * em
      let x = left + (width - left - right - all) / 2
      // A narrow page has no room between the horn and the astrolabe, so the row moves to the top.
      const half = (PLAQUE.tall / 2) * em
      const y = all > width - left - right - 2 * CORNER ? page.top + half + 12 : visible - bottom - half - 14
      tour.say(touring ? 1 : 0)
      calm.say(reduced ? 1 : 0)
      help.say(asked ? 1 : 0)
      for (const p of row) {
        hang(p.root.position, x, y)
        p.root.scale.setScalar(u)
        p.update(dt, shown)
        x += (p.width + GAP) * em
      }

      open = damp(open, asked && phase === 'live' ? 1 : 0, 9, dt)
      card.visible = open > 0.01
      shade.raise(open)
      if (!card.visible) return
      lay(get().pointing === 'touch' ? BY_TOUCH : lines.length)
      const size = Math.min(mix(20, 17, tall), (width * 0.9) / widest)
      hang(at, width / 2, visible / 2, CARD)
      card.position.copy(at)
      card.scale.setScalar(size * perPixel(CARD))
      for (const l of lines) {
        l.turn.value = open
        l.glow.value = 0.8
      }
    },
  }
}
