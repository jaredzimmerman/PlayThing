// Song-to-song transition verification. Serves the app with vite dev,
// drives the harness in headless Chromium, and proves from per-frame
// samples that the mid-transition frame is between the two tracks:
// art stacked and crossfading, text crossfading, colours interpolated,
// blob shape morphing, progress easing. Also covers same-cover track
// change, rapid changes, animate toggle on, Blur, and Match.
//
// Usage: node verify/transition/check.mjs
import { spawn } from 'node:child_process'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const CHROMIUM =
  process.env.CHROMIUM_PATH ??
  '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome'
const PORT = 4199
const BASE = `http://127.0.0.1:${PORT}`
const HERE = path.dirname(fileURLToPath(import.meta.url))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const failures = []
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`)
  if (!ok) failures.push(name)
}

function rgb(value) {
  const m = String(value).match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}
function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}
function isBetween(mid, from, to) {
  const m = rgb(mid)
  const f = rgb(from)
  const t = rgb(to)
  if (!m || !f || !t) return false
  const full = distance(f, t)
  return full > 30 && distance(m, f) > 12 && distance(m, t) > 12 && distance(m, f) < full && distance(m, t) < full
}
function nearest(samples, at) {
  return samples.reduce((best, s) => (Math.abs(s.at - at) < Math.abs(best.at - at) ? s : best))
}
function pathNumbers(d) {
  return (d.match(/-?[\d.]+/g) ?? []).map(Number)
}
function maxPathDelta(a, b) {
  const x = pathNumbers(a)
  const y = pathNumbers(b)
  if (!x.length || x.length !== y.length) return Infinity
  return Math.max(...x.map((v, i) => Math.abs(v - y[i])))
}

const server = spawn('npx', ['vite', '--port', String(PORT), '--host', '127.0.0.1'], {
  stdio: 'ignore',
  cwd: path.join(HERE, '..', '..')
})

async function openPage(browser, query = '') {
  const page = await browser.newPage()
  await page.setViewport({ width: 960, height: 640 })
  page.on('pageerror', (err) => check('no page errors', false, String(err)))
  await page.goto(`${BASE}/verify/transition/${query}`, { waitUntil: 'networkidle0' })
  await page.waitForFunction(() => window.__transitionCount >= 1)
  await wait(1300)
  return page
}

async function changeTrack(page, key) {
  const before = await page.evaluate(() => window.__transitionCount)
  await page.evaluate((k) => window.__setTrack(k), key)
  await page.waitForFunction((n) => window.__transitionCount > n, { polling: 'raf' }, before)
}

try {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(BASE)
      if (res.ok) break
    } catch { /* not up yet */ }
    await wait(500)
  }
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio']
  })

  // ── Spotlight, animate toggle off ──────────────────────────────────────
  const page = await openPage(browser)
  const settledA = await page.evaluate(() => window.__sample())
  check('starts on Five Star', settledA.text[0]?.text.includes('Five Star'), settledA.text[0]?.text)
  check('progress near end of track A', settledA.progressWidth > 90, `${settledA.progressWidth}%`)
  await page.screenshot({ path: path.join(HERE, 'frame-start.png') })

  // Sampled run first, with no screenshot in the middle: a headless
  // capture blocks the renderer long enough to distort the timeline.
  // The mid frame is photographed in a separate change below.
  await changeTrack(page, 'circus')
  await wait(1400)
  await page.screenshot({ path: path.join(HERE, 'frame-end.png') })

  const samples = await page.evaluate(() => window.__samples)
  const settledB = await page.evaluate(() => window.__sample())
  // Headless software blur can delay the CSS transition start by a
  // frame or more, so pick the recorded sample where the incoming
  // cover is actually nearest half faded, not a wall-clock guess.
  const stacked = samples.filter((sample) => sample.art.length === 2)
  const mid = stacked.length
    ? stacked.reduce((best, sample) => {
        const opacity = sample.art.find((a) => a.src.includes('circus'))?.opacity ?? 0
        const bestOpacity = best.art.find((a) => a.src.includes('circus'))?.opacity ?? 0
        return Math.abs(opacity - 0.5) < Math.abs(bestOpacity - 0.5) ? sample : best
      })
    : nearest(samples, 425)
  console.log('mid sample', JSON.stringify({ ...mid, blobPath: mid.blobPath.slice(0, 60) }))
  console.log('A colours', settledA.start, settledA.end, settledA.progressColor)
  console.log('B colours', settledB.start, settledB.end, settledB.progressColor)

  check('samples cover the transition', samples.length > 12 && mid.at > 250 && mid.at < 760, `${samples.length} samples, mid at ${mid.at}ms`)
  check('mid: both covers stacked', mid.art.length === 2, JSON.stringify(mid.art))
  const incoming = mid.art.find((a) => a.src.includes('circus'))
  const outgoing = mid.art.find((a) => a.src.includes('five-star'))
  check('mid: new cover partly faded in', incoming && incoming.opacity > 0.15 && incoming.opacity < 0.85, `opacity ${incoming?.opacity}`)
  check('mid: old cover still underneath', outgoing && outgoing.opacity > 0.95, `opacity ${outgoing?.opacity}`)
  // QA2: old text leaves in 400ms, new arrives after 180ms over
  // 670ms, so they overlap early and the cover midpoint has only
  // the incoming title, still fading. Both facts are checked.
  check('early: both text layers overlap', samples.some((sample) => sample.text.length === 2), JSON.stringify(samples.map((sample) => sample.text.length)))
  check('mid: incoming text still fading, old cleared', mid.text.length === 1 && mid.text[0].text.includes('Circus') && mid.text[0].opacity > 0.08 && mid.text[0].opacity < 0.98, JSON.stringify(mid.text))
  check('mid: primary blob colour between covers', isBetween(mid.start, settledA.start, settledB.start), `${settledA.start} -> ${mid.start} -> ${settledB.start}`)
  check('mid: secondary blob colour between covers', isBetween(mid.end, settledA.end, settledB.end), `${settledA.end} -> ${mid.end} -> ${settledB.end}`)
  check('mid: progress colour between covers', isBetween(mid.progressColor, settledA.progressColor, settledB.progressColor), `${settledA.progressColor} -> ${mid.progressColor} -> ${settledB.progressColor}`)
  const progressWidths = samples.map((sample) => sample.progressWidth)
  check('progress eases through the middle, not reset', progressWidths.some((w) => w > 15 && w < 85) && mid.progressWidth > settledB.progressWidth + 2, `widths ${progressWidths.map((w) => w.toFixed(1)).join(', ')}`)
  check('mid: blob shape between poses', mid.blobPath !== settledA.blobPath && mid.blobPath !== settledB.blobPath && maxPathDelta(mid.blobPath, settledA.blobPath) > 0.5 && maxPathDelta(mid.blobPath, settledB.blobPath) > 0.5, `deltas ${maxPathDelta(mid.blobPath, settledA.blobPath).toFixed(1)} / ${maxPathDelta(mid.blobPath, settledB.blobPath).toFixed(1)}`)
  const early = nearest(samples, 120)
  const late = nearest(samples, 720)
  check('colours move continuously', distance(rgb(early.start), rgb(mid.start)) > 8 && distance(rgb(mid.start), rgb(late.start)) > 8, `${early.start} ${mid.start} ${late.start}`)
  check('end: single Circus cover at full opacity', settledB.art.length === 1 && settledB.art[0].src.includes('circus') && settledB.art[0].opacity === 1, JSON.stringify(settledB.art))
  check('end: single text layer', settledB.text.length === 1 && settledB.text[0].text.includes('Circus'), JSON.stringify(settledB.text))
  check('end: progress on new track', settledB.progressWidth < 6, `${settledB.progressWidth.toFixed(2)}%`)

  // Toggle off: static during the track.
  const still1 = await page.evaluate(() => window.__sample())
  await wait(700)
  const still2 = await page.evaluate(() => window.__sample())
  check('toggle off: blobs static during track', still1.blobPath === still2.blobPath && still1.blobTransform === still2.blobTransform)

  // Same cover, long title.
  await changeTrack(page, 'circusLong')
  await wait(1300)
  const longSamples = await page.evaluate(() => window.__samples)
  const settledLong = await page.evaluate(() => window.__sample())
  const heights = longSamples.map((s) => s.textHeight).filter((h) => h > 0)
  check('same cover: art does not crossfade', longSamples.every((s) => s.art.length === 1))
  check('same cover: colours unchanged', settledLong.start === settledB.start && settledLong.end === settledB.end, `${settledLong.start} ${settledLong.end}`)
  check('same cover: text still crossfades', longSamples.some((sample) => sample.text.length === 2), JSON.stringify(longSamples.map((sample) => sample.text.length)))
  check('long title: height grows gradually', Math.max(...heights) > Math.min(...heights) + 20 && new Set(heights).size > 5, `${Math.min(...heights)} -> ${Math.max(...heights)}, ${new Set(heights).size} steps`)
  check('long title: settled single layer', settledLong.text.length === 1 && settledLong.text[0].text.includes('second line'))

  // Rapid changes: B to A, then back to B mid-transition. Latest wins.
  await changeTrack(page, 'fiveStar')
  await wait(220)
  await changeTrack(page, 'circus')
  await wait(1400)
  const rapid = await page.evaluate(() => window.__sample())
  check('rapid: latest track wins', rapid.text.length === 1 && rapid.text[0].text.startsWith('CircusSandhouse'), JSON.stringify(rapid.text))
  check('rapid: no stuck opacity', rapid.art.length === 1 && rapid.art[0].opacity === 1 && rapid.text[0].opacity === 1, JSON.stringify(rapid.art))
  check('rapid: colours land on Circus', rapid.start === settledB.start && rapid.end === settledB.end, `${rapid.start} ${rapid.end}`)
  await page.screenshot({ path: path.join(HERE, 'frame-rapid-end.png') })

  // Visual run: back to Five Star, then photograph the middle of the
  // change to Circus.
  await changeTrack(page, 'fiveStar')
  await wait(1300)
  await changeTrack(page, 'circus')
  const elapsed = await page.evaluate(() => performance.now() - window.__transitionStartedAt)
  await wait(Math.max(0, 400 - elapsed))
  await page.screenshot({ path: path.join(HERE, 'frame-mid.png') })
  await wait(1200)
  await page.close()

  // ── Animate toggle on ──────────────────────────────────────────────────
  const animated = await openPage(browser, '?animate=1')
  await changeTrack(animated, 'circus')
  await wait(1000)
  const afterMorph = await animated.evaluate(() => window.__sample())
  await wait(800)
  const wandered = await animated.evaluate(() => window.__sample())
  check('toggle on: blobs keep wandering after morph', afterMorph.blobPath !== wandered.blobPath)
  check('toggle on: no outline snap after morph', maxPathDelta(afterMorph.blobPath, wandered.blobPath) < 25, `max delta ${maxPathDelta(afterMorph.blobPath, wandered.blobPath).toFixed(1)}`)
  await animated.close()

  // ── Blur and Match ─────────────────────────────────────────────────────
  for (const bg of ['blur', 'match', 'contrast', 'black-oled']) {
    const p = await openPage(browser, `?bg=${bg}`)
    const a = await p.evaluate(() => window.__sample())
    await changeTrack(p, 'circus')
    await wait(1250)
    const s = await p.evaluate(() => window.__samples)
    const b = await p.evaluate(() => window.__sample())
    const m = nearest(s, 425)
    if (bg === 'black-oled') {
      check('black-oled: progress colour between covers', isBetween(m.progressColor, a.progressColor, b.progressColor), `${a.progressColor} -> ${m.progressColor} -> ${b.progressColor}`)
    } else {
      check(`${bg}: background colour between covers`, isBetween(m.primary, a.primary, b.primary), `${a.primary} -> ${m.primary} -> ${b.primary}`)
    }
    if (bg === 'blur') {
      const layersMid = await p.evaluate(() => window.__samples.length)
      check('blur: samples recorded', layersMid > 20)
      // Layer count is checked live in a second change, mid-flight.
      await changeTrack(p, 'fiveStar')
      await wait(380)
      const layers = await p.evaluate(() =>
        [...document.querySelectorAll('.album-art')].map((el) => ({
          bg: el.style.backgroundImage.slice(0, 80),
          opacity: Number(getComputedStyle(el).opacity)
        }))
      )
      check('blur: two cover layers mid-transition', layers.length === 2 && layers.some((l) => l.opacity > 0.1 && l.opacity < 0.9), JSON.stringify(layers))
      await p.screenshot({ path: path.join(HERE, 'frame-blur-mid.png') })
      await wait(1000)
    }
    await p.close()
  }


  // ── Idle chrome: no audio target, Settings only from the bottom ─────
  const home = await browser.newPage()
  await home.setViewport({ width: 960, height: 640 })
  home.on('pageerror', (err) => check('home: no page errors', false, String(err)))
  await home.goto(`${BASE}/verify/transition/?home=1`, { waitUntil: 'networkidle0' })
  await wait(900)
  let chrome = await home.evaluate(() => window.__chrome())
  check('idle: Word Clock, no audio target, no Settings', chrome.clock && chrome.pillOpacity === 0 && !chrome.settingsVisible, JSON.stringify(chrome))
  await home.screenshot({ path: path.join(HERE, 'frame-idle.png') })

  await home.evaluate(() => window.__stores.presence.reportTier('close'))
  await wait(700)
  chrome = await home.evaluate(() => window.__chrome())
  check('idle close tier: Settings still hidden', chrome.tier === 'close' && !chrome.settingsVisible && chrome.pillOpacity === 0, JSON.stringify(chrome))

  await home.evaluate(() => window.__swipe(480, 300, 480, 300))
  await wait(400)
  chrome = await home.evaluate(() => window.__chrome())
  check('tap: Settings hidden', !chrome.settingsVisible, JSON.stringify(chrome))

  await home.evaluate(() => window.__swipe(480, 360, 480, 200))
  await wait(400)
  chrome = await home.evaluate(() => window.__chrome())
  check('swipe up from middle: Settings hidden', !chrome.settingsVisible, JSON.stringify(chrome))

  await home.evaluate(() => window.__swipe(480, 500, 480, 340))
  await wait(400)
  chrome = await home.evaluate(() => window.__chrome())
  check('swipe up above bottom strip: Settings hidden', !chrome.settingsVisible, JSON.stringify(chrome))

  await home.evaluate(() => window.__swipe(480, 620, 480, 460))
  await wait(700)
  chrome = await home.evaluate(() => window.__chrome())
  check('swipe up from bottom: Settings shows, pill still hidden', chrome.settingsVisible && chrome.pillOpacity === 0, JSON.stringify(chrome))
  await home.screenshot({ path: path.join(HERE, 'frame-idle-settings.png') })

  await home.evaluate(() => {
    window.__stores.app.showSettingButton = false
    window.__setTrack('fiveStar')
  })
  await wait(1600)
  chrome = await home.evaluate(() => window.__chrome())
  check('playing: audio target back', chrome.showPlayer && chrome.pillOpacity > 0.9, JSON.stringify(chrome))

  await home.evaluate(() => window.__setPaused())
  await wait(600)
  chrome = await home.evaluate(() => window.__chrome())
  check('paused with current track: pill stays', chrome.showPlayer && chrome.pillOpacity > 0.9, JSON.stringify(chrome))

  // A pause aged into the Word Clock is nothing playing again.
  await home.evaluate(() => {
    window.__stores.app.showPlayer = false
  })
  await wait(700)
  chrome = await home.evaluate(() => window.__chrome())
  check('aged pause on Word Clock: pill hidden', chrome.clock && chrome.pillOpacity === 0 && !chrome.settingsVisible, JSON.stringify(chrome))
  await home.close()

  await browser.close()
} finally {
  server.kill()
}

if (failures.length) {
  console.error(`\nFAILED: ${failures.join(', ')}`)
  process.exit(1)
}
console.log('\nAll transition checks passed.')
