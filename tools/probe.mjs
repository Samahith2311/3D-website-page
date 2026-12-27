/**
 * Measures loading time and frame rate in the installed Chrome.
 *
 *   npm run build && npm run preview             in one terminal
 *   npm run probe -- --url http://localhost:4173
 *
 * The frame rate is limited by the screen, as it is for a visitor. Run nothing else that uses the graphics card.
 *
 * Options
 *   --url     address of the site               http://localhost:5173
 *   --size    window size                       1920x1080
 *   --tier    quality tier 0 to 3               3
 *   --at      scroll positions to stand at      one for every chapter
 *   --sweep   seconds for one trip through the whole machine. 0 skips it.      18
 *   --load    measure loading only
 *   --free    switch the frame rate limit off, to see what the machine could draw. Frames then pile up in the
 *             queue now and then, which shows as long pauses that a visitor never gets.
 */
import { openChrome } from './chrome.mjs'

const opt = {}
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i]
  if (!a.startsWith('--')) continue
  const next = process.argv[i + 1]
  opt[a.slice(2)] = next === undefined || next.startsWith('--') ? true : process.argv[++i]
}
const url = new URL(opt.url ?? 'http://localhost:5173')
url.searchParams.set('probe', '')
url.searchParams.set('tier', String(opt.tier ?? 3))
const [width, height] = (opt.size ?? '1920x1080').split('x').map(Number)
const at = String(opt.at ?? '0,1.35,3,3.75,5.1,6.1,7.95,9.55,11.15,12.75,14.35,16.4,17.1').split(',').map(Number)
const sweep = Number(opt.sweep ?? 18)

const { browser, close } = await openChrome(opt.free ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])
// Gives Windows a moment to switch the new processes to normal speed.
await new Promise((r) => setTimeout(r, 1500))
const page = await browser.newPage({ viewport: { width, height } })
page.on('pageerror', (e) => console.log(`exception: ${e.message}`))
// Every frame from the first moment on, to find pauses while the core assembles and the camera flies in.
await page.addInitScript(() => {
  const beats = (window.__beats = [])
  const tick = (now) => {
    beats.push(now)
    if (beats.length < 6000) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})

// Loading. A black picture compresses to almost nothing, so the first larger frame is the first thing anyone sees.
const cdp = await page.context().newCDPSession(page)
const t0 = Date.now()
let first = 0
cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
  if (!first && data.length > 9000) first = Date.now() - t0
  void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 960, everyNthFrame: 1 })
await page.goto(url.href, { waitUntil: 'commit' })
let full = 0
let fullAt = 0
const seen = []
for (;;) {
  const s = await page
    .evaluate(() => {
      const o = window.__orrery
      return o ? { phase: o.get().phase, progress: o.get().progress, job: o.get().job, now: performance.now() } : null
    })
    .catch(() => null)
  if (s && s.job !== seen.at(-1)?.[1]) seen.push([Date.now() - t0, s.job])
  if (s?.progress === 1 && !full) [full, fullAt] = [Date.now() - t0, s.now]
  if (s?.phase === 'live') break
  if (Date.now() - t0 > 60000) throw new Error(`Never went live: ${JSON.stringify(s)}`)
  await page.waitForTimeout(50)
}
await cdp.send('Page.stopScreencast')
console.log(await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2')
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return `${gl.getParameter(info.UNMASKED_RENDERER_WEBGL)}, ${innerWidth}x${innerHeight} at ratio ${devicePixelRatio}`
}))
console.log(`first picture ${first} ms, everything ready ${full} ms, visitor in control ${Date.now() - t0} ms`)
console.log(seen.map(([ms, job]) => `${ms} ${job}`).join(' | '))
console.log('jobs', JSON.stringify(await page.evaluate(() => window.__orrery.timings)))
const beats = await page.evaluate(() => window.__beats)
const pauses = (from, to) => {
  const gaps = beats.map((t, i) => t - beats[i - 1]).filter((g, i) => g > 0 && beats[i] > from && beats[i] <= to)
  const long = gaps.filter((g) => g > 50).sort((a, b) => b - a)
  return `${gaps.length} frames, pauses longer than 50 ms: ${long.length ? long.slice(0, 8).map((g) => `${g.toFixed(0)} ms`).join(', ') : 'none'}`
}
const shown = fullAt - (full - first)
console.log(`assembling: ${pauses(shown, fullAt)}`)
console.log(`unlocking and flight: ${pauses(fullAt, Infinity)}`)

if (!opt.load) {
  const row = (name, times) => {
    const sorted = [...times].sort((a, b) => a - b)
    const mean = times.reduce((a, b) => a + b, 0) / times.length
    const p = (f) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * f))]
    console.log(`${name.padEnd(9)} ${(1000 / mean).toFixed(0).padStart(4)} fps   median ${p(0.5).toFixed(1)} ms   slowest 1% ${p(0.99).toFixed(1)} ms   worst ${sorted.at(-1).toFixed(1)} ms`)
  }
  const sample = (ms) =>
    page.evaluate(
      (ms) =>
        new Promise((done) => {
          const times = []
          const start = performance.now()
          let last = start
          const tick = (now) => {
            if (now > last) times.push(now - last)
            last = now
            if (now - start < ms) requestAnimationFrame(tick)
            else done(times)
          }
          requestAnimationFrame(tick)
        }),
      ms,
    )
  for (const s of at) {
    await page.evaluate((v) => void window.__orrery.director.hold(v), s)
    await page.waitForTimeout(500)
    row(`s ${s}`, await sample(1100))
  }
  if (sweep) {
    await page.evaluate(() => void window.__orrery.director.hold(0))
    await page.waitForTimeout(500)
    const { list: trip, busy, heap } = await page.evaluate(
      (seconds) =>
        new Promise((done) => {
          const { director } = window.__orrery
          director.carryTo(17.1, seconds)
          const list = []
          // Script that holds the page up for more than 50 ms.
          const busy = []
          new PerformanceObserver((l) => l.getEntries().forEach((e) => busy.push([Math.round(e.duration), director.s]))).observe({ entryTypes: ['longtask'] })
          const start = performance.now()
          let last = start
          const tick = (now) => {
            if (now > last) list.push([now - last, director.s])
            last = now
            if (now - start < seconds * 1000 + 600) requestAnimationFrame(tick)
            else done({ list, busy, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) })
          }
          requestAnimationFrame(tick)
        }),
      sweep,
    )
    row('journey', trip.map(([ms]) => ms))
    const slow = [...trip].sort((a, b) => b[0] - a[0]).slice(0, 8)
    console.log(`          slowest at ${slow.map(([ms, s]) => `s ${s.toFixed(2)} (${ms.toFixed(0)} ms)`).join(', ')}`)
    console.log(`          script longer than 50 ms: ${busy.length ? busy.map(([ms, s]) => `s ${s.toFixed(2)} (${ms} ms)`).join(', ') : 'none'}; heap ${heap} MB`)
  }
}
await close()
