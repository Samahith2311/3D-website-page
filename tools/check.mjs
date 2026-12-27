/**
 * Plays through the site like a visitor, with mouse, keyboard and touch, and fails when something does not answer.
 *
 *   npm run build && npm run preview             in one terminal
 *   npm run check -- --url http://localhost:4173
 *
 * Options
 *   --url     address of the site               http://localhost:5173
 *   --only    names of visits to play, as in mouse,keyboard
 */
import { openChrome } from './chrome.mjs'

const opt = {}
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) opt[process.argv[i].slice(2)] = process.argv[i + 1]
const base = opt.url ?? 'http://localhost:5173'
const only = opt.only?.split(',')

const { browser, close } = await openChrome()
const lines = []
let failed = 0

/** Known noise from libraries. See tools/shoot.mjs. */
const known = /THREE\.Clock: This module|X3595/

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const state = (page) =>
  page.evaluate(() => {
    const { get, director } = window.__orrery
    const { phase, stop, open, running, sound, atlas, focus, hot } = get()
    return { phase, stop, open, running, sound, atlas, focus, hot, s: director.s, shut: director.shut, lever: director.lever }
  })
/** Waits for something to become true. Returns whether it did. */
const until = (page, fn, arg, timeout = 6000) => page.waitForFunction(fn, arg, { timeout }).then(() => true, () => false)
const at = (page, s, slack = 0.06, timeout) => until(page, ([s, slack]) => Math.abs(window.__orrery.director.s - s) < slack, [s, slack], timeout)
const speed = (page, v) => page.evaluate((v) => void window.__orrery.gsap.globalTimeline.timeScale(v), v)
/** Middle of a control in page pixels, once it stands still. */
async function place(page, id) {
  await until(page, (id) => window.__orrery.controls.shown(id), id)
  let last = null
  for (let i = 0; i < 40; i++) {
    const r = await page.evaluate((id) => window.__orrery.controls.where(id)?.toJSON() ?? null, id)
    if (r && last && Math.hypot(r.x - last.x, r.y - last.y) < 1) return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, height: r.height }
    last = r
    await wait(90)
  }
  return last && { x: last.x + last.width / 2, y: last.y + last.height / 2, width: last.width, height: last.height }
}
/** Writes down where the camera is in every frame. */
const record = (page) =>
  page.evaluate(() => {
    const list = (window.__path = [])
    const tick = (now) => {
      if (window.__path !== list) return
      list.push([now, window.__orrery.director.s, window.__orrery.get().phase])
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
const recorded = (page) =>
  page.evaluate(() => {
    const list = window.__path
    window.__path = null
    return list
  })
/** Fastest camera move between two frames, in screens per second. */
const rush = (path) => Math.max(0, ...path.slice(1).map(([t, s], i) => Math.abs(s - path[i][1]) / Math.max(0.004, (t - path[i][0]) / 1000)))

const visits = []
const visit = (name, options, query, play) => visits.push({ name, options, query, play })

async function run({ name, options, query, play }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...options })
  const page = await context.newPage()
  const problems = []
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !known.test(m.text()) && problems.push(m.text().slice(0, 300)))
  page.on('pageerror', (e) => problems.push(e.message))
  const ok = (what, pass, detail = '') => {
    if (!pass) failed++
    lines.push(`${pass ? '  ok  ' : ' FAIL '} ${name.padEnd(9)} ${what}${pass || detail === '' ? '' : `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`)
  }
  const live = async (fast = true) => {
    for (let i = 0; i < 400; i++) {
      const s = await page.evaluate((fast) => {
        const o = window.__orrery
        if (fast) o?.gsap.globalTimeline.timeScale(12)
        return o?.get().phase
      }, fast).catch(() => null)
      if (s === 'live') return speed(page, 1)
      await wait(80)
    }
    throw new Error('never went live')
  }
  try {
    await page.goto(`${base}/${query}`)
    await play(page, ok, live, problems)
  } catch (e) {
    ok('reached the end', false, String(e.message).split('\n')[0])
  }
  ok('console stays clean', problems.length === 0, problems.join(' | '))
  await context.close()
}

visit('mouse', {}, '?probe&tier=1', async (page, ok, live) => {
  await live()
  await page.mouse.move(640, 300)
  await record(page)
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, 320)
    await wait(120)
  }
  await wait(1200)
  const path = await recorded(page)
  const moved = path.at(-1)[1]
  ok('wheel moves the camera', moved > 2, moved)
  ok('camera has weight and never jumps', rush(path) < 6, `${rush(path).toFixed(1)} screens a second`)
  ok('camera never runs past the scroll', path.every(([, s]) => s < moved + 0.02))

  await page.evaluate(() => window.__orrery.director.hold(7.95))
  const open = await place(page, 'open:cinder')
  await page.mouse.move(open.x, open.y, { steps: 5 })
  ok('pointing at a plaque is noticed', await until(page, () => window.__orrery.get().hot === 'open:cinder'))
  await page.mouse.click(open.x, open.y)
  ok('a click opens the planet', await until(page, () => window.__orrery.get().open === 'cinder' && window.__orrery.director.open.t > 0.95))
  const shut = await place(page, 'open:cinder')
  await page.mouse.click(shut.x, shut.y)
  ok('a second click closes it', await until(page, () => window.__orrery.get().open === null))
  await wait(900)
  const globe = await place(page, 'globe:cinder')
  await page.mouse.click(globe.x, globe.y)
  ok('a click on the planet itself opens it too', await until(page, () => window.__orrery.get().open === 'cinder'))
  await page.mouse.wheel(0, 900)
  ok('scrolling away closes it', await until(page, () => window.__orrery.get().open === null))

  const atlas = await place(page, 'atlas')
  await page.mouse.click(atlas.x, atlas.y)
  ok('the astrolabe opens', await until(page, () => window.__orrery.get().atlas))
  const go = await place(page, 'go:heart')
  await page.mouse.click(go.x, go.y)
  ok('a far chapter is reached behind the iris', await until(page, () => window.__orrery.director.shut > 0.95))
  ok('and the visitor arrives at the Heart', (await at(page, 17.1)) && (await until(page, () => window.__orrery.director.shut < 0.01)))
  ok('the address names the chapter', await until(page, () => location.hash === '#heart'))

  const knob = await place(page, 'lever')
  await page.mouse.move(knob.x, knob.y)
  await page.mouse.down()
  await page.mouse.move(knob.x, knob.y + 40, { steps: 4 })
  await page.mouse.up()
  ok('a lever let go early springs back', await until(page, () => !window.__orrery.get().running && window.__orrery.director.lever < 0.02))
  await page.mouse.move(knob.x, knob.y)
  await page.mouse.down()
  await page.mouse.move(knob.x, knob.y + 260, { steps: 12 })
  await page.mouse.up()
  ok('a full pull starts the machine', await until(page, () => window.__orrery.get().running))
  await wait(1700)
  await speed(page, 8)
  ok('the page carries the visitor to the last view', await at(page, 20.6, 0.05, 12000))
  await speed(page, 1)
  const halt = await place(page, 'halt')
  await page.mouse.click(halt.x, halt.y)
  ok('the machine can be stopped again', (await until(page, () => !window.__orrery.get().running)) && (await at(page, 17.1)))
})

visit('keyboard', {}, '?probe&tier=1', async (page, ok, live) => {
  await live()
  const order = []
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab')
    order.push(await page.evaluate(() => document.activeElement?.dataset?.control ?? null))
  }
  const names = ['arrival', 'cathedral', 'cinder', 'rime', 'fathom', 'carillon', 'remnant', 'heart']
  const want = ['atlas', ...names.map((n) => `go:${n}`), 'sound', 'tour', 'calm', 'help', ...names.slice(2, 7).map((n) => `open:${n}`), 'lever']
  ok('Tab visits every control in reading order', JSON.stringify(order) === JSON.stringify(want), order)
  await page.evaluate(() => document.activeElement.blur())

  await page.focus('[data-control="help"]')
  await page.keyboard.press('Tab')
  ok('focus on a planet brings the camera there', await until(page, () => window.__orrery.get().stop === 'cinder' && window.__orrery.controls.shown('open:cinder')))
  await page.keyboard.press('Enter')
  ok('Enter opens it', await until(page, () => window.__orrery.get().open === 'cinder'))
  await page.keyboard.press('Escape')
  ok('Escape closes it', await until(page, () => window.__orrery.get().open === null))
  ok('focus stays where it was', (await page.evaluate(() => document.activeElement?.dataset?.control)) === 'open:cinder')

  await page.focus('[data-control="atlas"]')
  await page.keyboard.press('Tab')
  ok('focus on a chapter opens the astrolabe', await until(page, () => window.__orrery.get().atlas && window.__orrery.controls.shown('go:arrival')))
  await page.keyboard.press('Enter')
  ok('Enter goes to that chapter', (await until(page, () => window.__orrery.get().stop === 'arrival' && !window.__orrery.get().atlas)) && (await at(page, 0)))
  await page.evaluate(() => document.activeElement.blur())
  await wait(900)
  await page.keyboard.press('PageDown')
  ok('Page Down scrolls through the machine', await until(page, () => window.__orrery.director.s > 0.7))

  await page.focus('[data-control="open:remnant"]')
  await page.keyboard.press('Tab')
  ok('focus on the lever brings the visitor to the Heart', (await at(page, 17.1)) && (await until(page, () => window.__orrery.director.shut < 0.01)))
  await page.keyboard.press('Space')
  ok('Space pulls the lever', await until(page, () => window.__orrery.get().running))
  await page.keyboard.press('Tab')
  ok('the next Tab leads to the last view', (await page.evaluate(() => document.activeElement?.dataset?.control)) === 'again' && (await at(page, 20.6, 0.05, 9000)))
  await page.keyboard.press('Enter')
  ok('Enter returns to the start', await at(page, 0, 0.05))
})

visit('touch', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, '?probe&tier=0', async (page, ok, live) => {
  await live()
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const swipe = async (x, y0, y1) => {
    await touch('touchStart', x, y0)
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', x, y0 + ((y1 - y0) * i) / 10)
      await wait(14)
    }
    await touch('touchEnd')
  }
  await swipe(195, 700, 200)
  await swipe(195, 700, 200)
  ok('a swipe scrolls', await until(page, () => window.__orrery.director.s > 0.8))
  await page.evaluate(() => window.__orrery.director.hold(9.55))
  const open = await place(page, 'open:rime')
  await swipe(open.x, open.y, open.y - 60)
  ok('a swipe that begins on a plaque scrolls and does not press it', (await state(page)).open === null)
  await page.evaluate(() => window.__orrery.director.hold(9.55))
  const again = await place(page, 'open:rime')
  await page.touchscreen.tap(again.x, again.y)
  ok('a tap opens the planet', await until(page, () => window.__orrery.get().open === 'rime' && window.__orrery.director.open.t > 0.95))
  const shut = await place(page, 'open:rime')
  await page.touchscreen.tap(shut.x, shut.y)
  ok('a tap closes it', await until(page, () => window.__orrery.get().open === null))

  const atlas = await place(page, 'atlas')
  await page.touchscreen.tap(atlas.x, atlas.y)
  await until(page, () => window.__orrery.controls.shown('go:heart'))
  await wait(900)
  const boxes = await page.evaluate(() => [...document.querySelectorAll('[data-live="true"]')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.control, x: r.x, y: r.y, w: r.width, h: r.height } }))
  ok('every control is at least 44 pixels wide and high', boxes.every((b) => b.w >= 43.5 && b.h >= 43.5), boxes.filter((b) => b.w < 43.5 || b.h < 43.5))
  const names = boxes.filter((b) => b.id.startsWith('go:'))
  ok('all eight chapters are inside the window', names.length === 8 && names.every((b) => b.x > -8 && b.x + b.w < 398 && b.y > 0 && b.y + b.h < 844), names)
  const go = await place(page, 'go:heart')
  await page.touchscreen.tap(go.x, go.y)
  ok('a tap on a chapter goes there', (await at(page, 17.1)) && (await until(page, () => window.__orrery.director.shut < 0.01)))
  const knob = await place(page, 'lever')
  await swipe(knob.x, knob.y, Math.min(835, knob.y + 260))
  ok('the lever can be pulled with a finger', await until(page, () => window.__orrery.get().running))
})

visit('calm', { reducedMotion: 'reduce' }, '?probe&tier=1#rime', async (page, ok, live) => {
  await live()
  ok('a link opens its own chapter', Math.abs((await state(page)).s - 9.55) < 0.01, await state(page))
  await page.mouse.move(640, 300)
  await record(page)
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, 500)
    await wait(220)
  }
  await wait(700)
  const path = await recorded(page)
  const stands = [...new Set(path.map(([, s]) => s.toFixed(2)))]
  ok('the camera changes place without travelling', stands.length > 1 && stands.length < 7, stands)
  await page.evaluate(() => (location.hash = '#cathedral'))
  ok('a changed address is followed', await at(page, 3.75))
  ok('the iris stays open', (await state(page)).shut === 0)
})

visit('early', {}, '?probe&tier=1', async (page, ok, live) => {
  await until(page, () => window.__orrery?.get().phase === 'unlocking', null, 30000)
  await page.mouse.move(640, 300)
  await record(page)
  await until(page, () => window.__orrery.director.s > -2.3, null, 20000)
  const start = Date.now()
  while ((await state(page)).s < -1.1) {
    await page.mouse.wheel(0, 100)
    await wait(90)
  }
  const took = Date.now() - start
  ok('scrolling during the flight makes it faster', took < 1900, `${took} ms, and about 2600 ms without scrolling`)
  await until(page, () => window.__orrery.director.s > -0.6, null, 20000)
  const { phase } = await state(page)
  // The first notch takes the controls, the second one moves.
  await page.mouse.wheel(0, 100)
  ok('the first scroll near the end of the flight takes over', phase === 'unlocking' && (await until(page, () => window.__orrery.get().phase === 'live', null, 400)))
  await page.mouse.wheel(0, 300)
  await wait(1800)
  const path = await recorded(page)
  ok('without a jump', rush(path) < 2.5, `${rush(path).toFixed(2)} screens a second`)
  ok('and carries on to where the page is', Math.abs((await state(page)).s - 300 / (720 * 0.92)) < 0.05, await state(page))
  await live()
})

visit('window', {}, '?probe&tier=1', async (page, ok, live) => {
  await live()
  await page.evaluate(() => window.__orrery.director.hold(9.55))
  await page.setViewportSize({ width: 820, height: 1000 })
  await wait(700)
  ok('a new window size keeps the place', Math.abs((await state(page)).s - 9.55) < 0.02, await state(page))
  await page.setViewportSize({ width: 1280, height: 720 })
  await wait(500)

  const horn = await place(page, 'sound')
  ok('sound is off at first', !(await state(page)).sound && (await page.evaluate(() => window.__orrery.sound.ctx === null)))
  await page.mouse.click(horn.x, horn.y)
  ok('the horn turns it on', await until(page, () => window.__orrery.sound.ctx?.state === 'running'))
  await page.evaluate(() => {
    const { ctx, out } = window.__orrery.sound
    const ear = (window.__ear = ctx.createAnalyser())
    ear.fftSize = 2048
    out.connect(ear)
    window.__peak = 0
    const buf = new Float32Array(2048)
    setInterval(() => {
      ear.getFloatTimeDomainData(buf)
      for (const v of buf) window.__peak = Math.max(window.__peak, Math.abs(v))
    }, 25)
  })
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, 200)
    await wait(110)
  }
  const peak = await page.evaluate(() => window.__peak)
  ok('the wheels can be heard, and nothing is too loud', peak > 0.004 && peak < 0.98, peak.toFixed(4))
  await page.mouse.click(horn.x, horn.y)
  ok('the horn turns it off', await until(page, () => window.__orrery.sound.ctx.state === 'suspended'))
})

visit('no webgl', {}, '?nowebgl', async (page, ok) => {
  ok('the page says what is wrong', (await page.getByRole('alert').innerText()).includes('WebGL 2'))
  ok('and can still be read', (await page.locator('.reader h2').count()) === 7)
})

visit('refused', {}, '', async (page, ok, live, problems) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return /webgl/.test(kind) ? null : get.call(this, kind, ...rest)
    }
  })
  await page.goto(`${base}/`)
  await page.waitForSelector('.reader', { timeout: 8000 })
  ok('a refused context leads to the same page', (await page.getByRole('alert').innerText()).includes('WebGL 2'))
  // three.js and React report the refusal, as they should.
  problems.length = 0
})

visit('no card', {}, '', async (page, ok, live, problems) => {
  await page.addInitScript(() => {
    const ask = WebGL2RenderingContext.prototype.getParameter
    WebGL2RenderingContext.prototype.getParameter = function (name) {
      return name === 0x9246 ? 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)' : ask.call(this, name)
    }
  })
  await page.goto(`${base}/`)
  await page.waitForSelector('.reader', { timeout: 8000 })
  ok('without a graphics card the page says why', (await page.getByRole('alert').innerText()).includes('without a graphics card'))
  ok('and offers the slow machine', (await page.getByRole('link', { name: 'open the slow machine' }).getAttribute('href')) === '?tier=0')
})

// Three at a time: enough to be quick, few enough to keep the frame rate honest.
const queue = visits.filter((v) => !only || only.includes(v.name))
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let v = queue.shift(); v; v = queue.shift()) await run(v)
  }),
)
await close()
console.log(lines.sort((a, b) => a.slice(6, 16).localeCompare(b.slice(6, 16))).join('\n'))
console.log(failed ? `\n${failed} of ${lines.length} checks failed` : `\nall ${lines.length} checks passed`)
process.exit(failed ? 1 : 0)
