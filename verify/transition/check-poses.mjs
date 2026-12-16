// Blob pose and art-only controls verification, companion to check.mjs.
// Proves per-track arrangements vary (positions, rotations, top blob),
// animate mode orbits, rotates, and exchanges layering, art-only blobs
// spill past the art, and controls fade without moving the art.
import { spawn } from 'node:child_process'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const CHROMIUM =
  process.env.CHROMIUM_PATH ??
  '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome'
const PORT = 4198
const BASE = `http://127.0.0.1:${PORT}`
const HERE = path.dirname(fileURLToPath(import.meta.url))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const failures = []
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`)
  if (!ok) failures.push(name)
}
function parseTransform(t) {
  const m = t.match(/translate\((-?[\d.]+)vw, (-?[\d.]+)vh\) rotate\((-?[\d.]+)deg\) scale\(([\d.]+)\)/)
  return m ? { ox: Number(m[1]), oy: Number(m[2]), rot: Number(m[3]), sc: Number(m[4]) } : null
}

const server = spawn('npx', ['vite', '--port', String(PORT), '--host', '127.0.0.1'], {
  stdio: 'ignore',
  cwd: path.join(HERE, '..', '..')
})

async function open(browser, query = '', viewport = { width: 960, height: 640 }) {
  const page = await browser.newPage()
  await page.setViewport(viewport)
  page.on('pageerror', (err) => check('no page errors', false, String(err)))
  await page.goto(`${BASE}/verify/transition/${query}`, { waitUntil: 'networkidle0' })
  await wait(1400)
  return page
}
async function change(page, key) {
  const before = await page.evaluate(() => window.__transitionCount)
  await page.evaluate((k) => window.__setTrack(k), key)
  await page.waitForFunction((n) => window.__transitionCount > n, { polling: 'raf' }, before)
  await wait(1150)
}

try {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(BASE)
      if (res.ok) break
    } catch { /* not up */ }
    await wait(500)
  }
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio']
  })

  // Per-track poses, toggle off.
  const page = await open(browser)
  const poses = []
  for (let i = 0; i < 10; i++) {
    await change(page, i % 2 ? 'fiveStar' : 'circus')
    const sample = await page.evaluate(() => window.__sample())
    poses.push(sample.blobs)
    if (i < 3) await page.screenshot({ path: path.join(HERE, `pose-${i + 1}.png`) })
  }
  const primaries = poses.map((p) => parseTransform(p[0].transform))
  const positions = new Set(primaries.map((p) => `${p.ox.toFixed(1)},${p.oy.toFixed(1)}`))
  const quadrants = new Set(primaries.map((p) => `${p.ox >= 0 ? 'R' : 'L'}${p.oy >= 0 ? 'B' : 'T'}`))
  const tops = new Set(poses.map((p) => (p[0].z === '2' ? 'primary' : 'secondary')))
  console.log('poses', JSON.stringify(poses.map((p) => p.map((b) => `${b.transform} z${b.z} ${b.blend} o${b.opacity}`)), null, 1))
  check('per-track positions vary', positions.size >= 8, `${positions.size} distinct of 10`)
  check('positions cover multiple quadrants', quadrants.size >= 3, [...quadrants].join(' '))
  check('rotations vary widely', Math.max(...primaries.map((p) => ((p.rot % 360) + 360) % 360)) - Math.min(...primaries.map((p) => ((p.rot % 360) + 360) % 360)) > 120, primaries.map((p) => Math.round(p.rot)).join(', '))
  check('top blob varies', tops.size === 2, [...tops].join(', '))
  check('layering reads: top screens at 1, bottom dimmer', poses.every((p) => {
    const top = p.find((b) => b.z === '2')
    const bottom = p.find((b) => b.z === '1')
    return top.blend === 'screen' && top.opacity === 1 && bottom.blend === 'normal' && Math.abs(bottom.opacity - 0.82) < 0.01
  }))
  check('centers stay behind cover', primaries.every((p) => Math.abs(p.ox) <= 10 && Math.abs(p.oy) <= 12.5))
  await page.close()

  // Animate mode: orbit, rotation, layering exchange.
  const animated = await open(browser, '?animate=1')
  await change(animated, 'circus')
  const t0 = await animated.evaluate(() => window.__sample())
  await animated.screenshot({ path: path.join(HERE, 'animate-0s.png') })
  await wait(6000)
  const t6 = await animated.evaluate(() => window.__sample())
  await animated.screenshot({ path: path.join(HERE, 'animate-6s.png') })
  const a = parseTransform(t0.blobs[0].transform)
  const b = parseTransform(t6.blobs[0].transform)
  check('animate: real rotation in 6s', Math.abs(b.rot - a.rot) > 25, `${a.rot.toFixed(1)} -> ${b.rot.toFixed(1)} deg`)
  check('animate: orbit position moves in 6s', Math.hypot(b.ox - a.ox, b.oy - a.oy) > 2, `(${a.ox},${a.oy}) -> (${b.ox},${b.oy})`)
  let swapped = false
  const topBefore = t0.blobs[0].z
  for (let i = 0; i < 30 && !swapped; i++) {
    await wait(1000)
    const now = await animated.evaluate(() => window.__sample())
    if (now.blobs[0].z !== topBefore) {
      swapped = true
      console.log(`z exchange observed after about ${6 + i + 1}s`, JSON.stringify(now.blobs))
      await animated.screenshot({ path: path.join(HERE, 'animate-z-swap.png') })
    }
  }
  check('animate: layering exchanges', swapped)
  await animated.close()

  // Art-only at the Portal CSS viewport (2160x1440 at density 180):
  // exact centering, contained spill, controls, rapid toggles.
  const home = await open(browser, '?home=1', { width: 1920, height: 1280 })
  await home.evaluate(() => window.__setTrack('circus'))
  await wait(1600)
  // Away tier is art only with controls hidden.
  let state = await home.evaluate(() => {
    const art = document.querySelector('.now-playing__image').getBoundingClientRect()
    const blobs = [...document.querySelectorAll('.blob')].map((el) => el.getBoundingClientRect())
    const controls = document.querySelector('.art-controls')
    return {
      art: { x: art.x, y: art.y, w: art.width, h: art.height },
      blobCssWidth: document.querySelector('.blob').offsetWidth,
      blobUnion: {
        left: Math.min(...blobs.map((r) => r.left)),
        right: Math.max(...blobs.map((r) => r.right)),
        top: Math.min(...blobs.map((r) => r.top)),
        bottom: Math.max(...blobs.map((r) => r.bottom))
      },
      controlsOpacity: controls ? Number(getComputedStyle(controls).opacity) : -1,
      controlsRect: controls ? controls.getBoundingClientRect().toJSON() : null,
      progressRect: document.querySelector('.progress-container')?.getBoundingClientRect().toJSON(),
      viewport: { w: innerWidth, h: innerHeight },
      chrome: window.__chrome()
    }
  })
  console.log('art only', JSON.stringify(state))
  check('art-only: cover exact screen center', Math.abs(state.art.x + state.art.w / 2 - state.viewport.w / 2) < 0.6 && Math.abs(state.art.y + state.art.h / 2 - state.viewport.h / 2) < 0.6, `art center ${state.art.x + state.art.w / 2},${state.art.y + state.art.h / 2} screen ${state.viewport.w / 2},${state.viewport.h / 2}`)
  check('art-only: blob box 36% wider than art', Math.abs(state.blobCssWidth - state.art.w * 1.36) < 3, `blob ${state.blobCssWidth}px, art ${Math.round(state.art.w)}px`)
  check('art-only: blob boxes extend past art edges', state.blobUnion.left < state.art.x - 40 && state.blobUnion.right > state.art.x + state.art.w + 40 && state.blobUnion.top < state.art.y - 20, JSON.stringify(state.blobUnion))
  check('art-only: progress below art on screen, hidden controls below it', state.progressRect.top > state.art.y + state.art.h && state.progressRect.bottom <= state.viewport.h && state.controlsRect.top > state.progressRect.bottom, JSON.stringify({ progress: state.progressRect, controls: state.controlsRect }))
  check('progress bar half height, half gap, 2px wider', Math.abs(state.progressRect.height - 10.24) < 0.2 && Math.abs(state.progressRect.top - (state.art.y + state.art.h) - 8) < 0.2 && Math.abs(state.art.w - state.progressRect.width - 2) < 0.2 && Math.abs(state.progressRect.left - state.art.x - 1) < 0.2, JSON.stringify({ height: state.progressRect.height, gap: state.progressRect.top - (state.art.y + state.art.h), artWidth: state.art.w, barWidth: state.progressRect.width, inset: state.progressRect.left - state.art.x }))
  check('art-only: controls hidden at rest', state.controlsOpacity === 0)
  await home.screenshot({ path: path.join(HERE, 'art-only.png') })
  const artBefore = state.art

  await home.evaluate(() => {
    window.__stores.app.hideControls = false
  })
  await wait(240)
  const mid = await home.evaluate(() => {
    const art = document.querySelector('.now-playing__image').getBoundingClientRect()
    const controls = document.querySelector('.art-controls')
    return { art: { x: art.x, y: art.y, w: art.width }, opacity: Number(getComputedStyle(controls).opacity), transform: getComputedStyle(controls).transform }
  })
  await home.screenshot({ path: path.join(HERE, 'art-only-controls-mid.png') })
  await wait(700)
  const shown = await home.evaluate(() => {
    const art = document.querySelector('.now-playing__image').getBoundingClientRect()
    const controls = document.querySelector('.art-controls')
    return { art: { x: art.x, y: art.y, w: art.width, h: art.height }, opacity: Number(getComputedStyle(controls).opacity), rect: controls.getBoundingClientRect().toJSON(), progress: document.querySelector('.progress-container').getBoundingClientRect().toJSON() }
  })
  await home.screenshot({ path: path.join(HERE, 'art-only-controls.png') })
  check('shown controls fully on screen below shown progress', shown.rect.bottom <= 1280 && shown.rect.top > shown.progress.bottom, JSON.stringify({ controls: shown.rect, progress: shown.progress }))
  check('controls fade through the middle', mid.opacity > 0.1 && mid.opacity < 0.98, `mid opacity ${mid.opacity}, ${mid.transform}`)
  check('controls end shown', shown.opacity === 1)
  // Intentional stack centering: controls up eases the cover up by
  // half the chrome, size unchanged, equal top and bottom margins.
  check('art eases up, never resizes, stack centered', Math.abs(mid.art.x - artBefore.x) < 0.6 && mid.art.y < artBefore.y && mid.art.y > shown.art.y && Math.abs(shown.art.x - artBefore.x) < 0.6 && Math.abs(shown.art.w - artBefore.w) < 0.6 && Math.abs(shown.art.y - (1280 - shown.rect.bottom)) < 1, JSON.stringify({ artBefore, mid: mid.art, shown: shown.art, controls: shown.rect }))

  // Rapid toggles reverse from current value and settle clean.
  await home.evaluate(() => { window.__stores.app.hideControls = true })
  await wait(160)
  await home.evaluate(() => { window.__stores.app.hideControls = false })
  await wait(160)
  await home.evaluate(() => { window.__stores.app.hideControls = true })
  await wait(900)
  const rapid = await home.evaluate(() => {
    const art = document.querySelector('.now-playing__image').getBoundingClientRect()
    return { y: art.y, opacity: Number(getComputedStyle(document.querySelector('.art-controls')).opacity) }
  })
  check('rapid control toggles settle hidden, art stable', rapid.opacity === 0 && Math.abs(rapid.y - artBefore.y) < 0.6, JSON.stringify(rapid))

  // Leaving art-only: blobs morph back to text size.
  await home.evaluate(() => window.__stores.presence.reportTier('close'))
  const morphWidths = []
  for (let i = 0; i < 18; i++) {
    await wait(60)
    morphWidths.push(await home.evaluate(() => document.querySelector('.blob').offsetWidth))
  }
  const morphMid = morphWidths.find((w) => w < state.blobCssWidth - 2 && w > 1280 * 0.64 * 1.32 + 2) ?? morphWidths[4]
  await wait(400)
  const textWidth = await home.evaluate(() => document.querySelector('.blob').offsetWidth)
  check('mode change: blob width morphs, not snaps', morphMid < state.blobCssWidth && morphMid > textWidth, `${state.blobCssWidth} -> ${morphWidths.join(',')} -> ${textWidth}`)
  check('text layout: blob box 1.32x regular art', Math.abs(textWidth - 1280 * 0.64 * 1.32) < 3, `${textWidth}px`)
  const radii = await home.evaluate(() => {
    const art = document.querySelector('.now-playing__image img')
    const bar = document.querySelector('.progress-container')
    const fill = document.querySelector('.progress-fill')
    return {
      art: getComputedStyle(art).borderRadius,
      bar: getComputedStyle(bar).borderRadius,
      fill: getComputedStyle(fill).borderRadius,
      artWidth: art.getBoundingClientRect().width,
      barWidth: bar.getBoundingClientRect().width
    }
  })
  check('progress radius matches album art', radii.art === '10px' && radii.bar === radii.art && radii.fill === radii.art, JSON.stringify(radii))
  check('progress bar 2px narrower than art', Math.abs(radii.artWidth - radii.barWidth - 2) < 1.5, JSON.stringify(radii))
  await home.screenshot({ path: path.join(HERE, 'text-layout.png') })
  await home.close()
  await browser.close()
} finally {
  server.kill()
}
if (failures.length) {
  console.error(`\nFAILED: ${failures.join(', ')}`)
  process.exit(1)
}
console.log('\nAll pose and controls checks passed.')
