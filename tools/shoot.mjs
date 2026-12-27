/**
 * Takes screenshots of the running site in the installed Chrome and fails on any console error.
 *
 *   npm run dev                                  in one terminal
 *   npm run shoot -- --at 0,1.35,3.85            stations, in screens of scroll
 *
 * Options
 *   --url     address of the site               http://localhost:5173
 *   --out     file name prefix                  shots/shot
 *   --size    window size                       1920x1080
 *   --tier    quality tier 0 to 3               3
 *   --at      scroll positions                  none
 *             add :id to open a planet there, as in 9.55:rime
 *   --open    planet to open at every position
 *   --run     pull the lever first
 *   --film    also record loading, and save one frame every N milliseconds
 *   --reduce  prefers-reduced-motion
 *   --touch   phone emulation: touch pointer, pixel ratio 2
 *   --hover   control to hold the pointer over
 *   --focus   control to give keyboard focus
 *   --atlas   open the astrolabe
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { chromium } from 'playwright-core'

const opt = {}
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]
  if (!a.startsWith('--')) continue
  const next = process.argv[i + 1]
  opt[a.slice(2)] = next === undefined || next.startsWith('--') ? true : process.argv[++i]
}
const url = new URL(opt.url ?? 'http://localhost:5173')
url.searchParams.set('probe', '')
if (opt.nowebgl) url.searchParams.set('nowebgl', '')
else url.searchParams.set('tier', String(opt.tier ?? 3))
const [width, height] = (opt.size ?? '1920x1080').split('x').map(Number)
const out = opt.out ?? 'shots/shot'
const at = opt.at ? String(opt.at).split(',').map((x) => { const [s, id] = x.split(':'); return { s: Number(s), open: id ?? opt.open } }) : []
mkdirSync(dirname(out), { recursive: true })

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--force_high_performance_gpu', '--hide-scrollbars'],
})
const page = await browser.newPage({
  viewport: { width, height },
  deviceScaleFactor: opt.touch ? 2 : 1,
  isMobile: Boolean(opt.touch),
  hasTouch: Boolean(opt.touch),
  reducedMotion: opt.reduce ? 'reduce' : 'no-preference',
})
const errors = []
// Known noise from libraries: React Three Fiber still uses THREE.Clock, and the Direct3D compiler
// comments on a loop in the ambient occlusion library. Neither can be fixed from here.
const known = /THREE\.Clock: This module|X3595/
page.on('console', (m) => {
  if ((m.type() === 'error' || m.type() === 'warning') && !known.test(m.text())) errors.push(`${m.type()}: ${m.text().slice(0, 900)}`)
})
page.on('pageerror', (e) => errors.push(`exception: ${e.stack ?? e.message}`))
page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`))

const t0 = Date.now()
const shot = async (name) => {
  const path = `${out}-${name}.png`
  await page.screenshot({ path, timeout: 12000 })
  return path
}
const state = () =>
  page.evaluate(() => {
    const o = window.__orrery
    return o ? { phase: o.get().phase, progress: o.get().progress, job: o.get().job, s: o.director.s } : null
  })

try {
  await page.goto(url.href, { waitUntil: 'commit' })
  if (opt.nowebgl) {
    await page.waitForSelector('.reader')
    await page.evaluate(() => document.fonts.ready)
    console.log(await shot('reader'))
  } else {
    // Loading is recorded as a screencast, because stopping for screenshots would slow it down.
    const film = []
    const log = []
    if (opt.film) {
      const cdp = await page.context().newCDPSession(page)
      cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
        film.push([Date.now() - t0, data])
        void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
      })
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, everyNthFrame: 1 })
    }
    for (;;) {
      const s = await state().catch(() => null)
      log.push([Date.now() - t0, s])
      if (s?.phase === 'live') break
      if (Date.now() - t0 > 50000) throw new Error(`Never went live: ${JSON.stringify(s)}`)
      // Shorten the flight in unless it is being filmed.
      if (!opt.film) await page.evaluate(() => void window.__orrery?.gsap.globalTimeline.timeScale(12)).catch(() => {})
      await page.waitForTimeout(100)
    }
    if (opt.film) {
      const step = Number(opt.film) || 400
      let next = 0
      let n = 0
      for (const [ms, data] of film) {
        const s = log.findLast(([t]) => t <= ms)?.[1]
        if (ms < next || !s) continue
        next = ms + step
        const path = `${out}-load-${String(n++).padStart(2, '0')}.jpg`
        writeFileSync(path, Buffer.from(data, 'base64'))
        console.log(path, `${ms} ms ${s.phase} ${(s.progress * 100).toFixed(1)}% s=${s.s.toFixed(2)} "${s.job}"`)
      }
      console.log(`${film.length} frames recorded`)
    }
    console.log(`live after ${Date.now() - t0} ms`, JSON.stringify(await page.evaluate(() => window.__orrery.timings)))
    await page.evaluate(() => void window.__orrery.gsap.globalTimeline.timeScale(1))
    if (opt.run) await page.evaluate(() => void (window.__orrery.set({ running: true }), (window.__orrery.director.lever = 1)))
    if (opt.atlas) await page.evaluate(() => void window.__orrery.set({ atlas: true }))
    for (const { s, open } of at) {
      await page.evaluate((v) => void window.__orrery.director.hold(v), s)
      await page.evaluate((id) => {
        const { get, director } = window.__orrery
        if (!id) director.close()
        else if (get().open !== id) director.toggle(id)
      }, open)
      await page.waitForTimeout(Number(opt.wait) || (open ? 1900 : 1100))
      if (opt.hover) {
        const r = await page.evaluate((id) => window.__orrery.controls.where(id)?.toJSON() ?? null, opt.hover)
        if (r) await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2, { steps: 4 })
        await page.waitForTimeout(500)
      }
      if (opt.focus) {
        await page.keyboard.press('Tab')
        await page.focus(`[data-control="${opt.focus}"]`)
        await page.waitForTimeout(600)
      }
      console.log(await shot(`${s.toFixed(2)}${open ? `-${open}` : ''}`))
    }
  }
} catch (e) {
  errors.push(String(e))
  await shot('failed').catch(() => {})
}
const unique = [...new Set(errors)]
console.log(unique.length ? `\n${unique.length} problem(s):\n${unique.join('\n')}` : 'console clean')
await browser.close()
process.exit(unique.length ? 1 : 0)
