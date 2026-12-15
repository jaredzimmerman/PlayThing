// Smoke test for PlayThing-Portal demo mode (100x-judge F16 regression net).
//
// Serves the production build with vite preview, drives it headless, and
// asserts the must-not-break behaviors:
//   1. Demo mode renders Now Playing with zero live services.
//   2. Progress bar advances past 0% on first load (F9).
//   3. Tap in Near tier bumps to Close and shows controls (F1).
//   4. Presence tiers switch via demo keys 1/2/3.
//   5. Speaker picker + library render.
//
// Usage: npm run build && node scripts/smoke.mjs
// Chromium: set CHROMIUM_PATH, else defaults to the ms-playwright build.

import { spawn } from 'node:child_process'
import puppeteer from 'puppeteer-core'

const CHROMIUM =
  process.env.CHROMIUM_PATH ??
  '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome'
const BASE = 'http://127.0.0.1:4173'

const failures = []
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures.push(name)
}

const server = spawn('npx', ['vite', 'preview', '--port', '4173', '--host', '127.0.0.1'], {
  stdio: 'ignore'
})
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

try {
  // Wait for the preview server.
  for (let i = 0; i < 30; i++) {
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
  const page = await browser.newPage()
  await page.setViewport({ width: 1600, height: 1067 })
  const pageErrors = []
  page.on('pageerror', (err) => pageErrors.push(String(err)))

  // 1+2: demo renders, progress advances
  await page.goto(`${BASE}/?tier=close`, { waitUntil: 'networkidle0' })
  await wait(3000)
  const title = await page.$eval('.now-playing__track', (el) => el.textContent.trim())
  check('demo now-playing renders a track', title.length > 0, title)
  const width1 = await page.$eval('.progress-fill', (el) => el.style.width)
  await wait(2000)
  const width2 = await page.$eval('.progress-fill', (el) => el.style.width)
  check('progress bar not stuck at 0%', width1 !== '0%' && width2 !== '0%', `${width1} -> ${width2}`)

  // 3: Near-tier tap bumps to Close (F1)
  await page.goto(`${BASE}/?tier=near`, { waitUntil: 'networkidle0' })
  await wait(2500)
  await page.mouse.click(800, 533)
  await wait(1200)
  const controlsVisible = await page.evaluate(() => {
    const el = document.querySelector('.now-playing__controls')
    return el && getComputedStyle(el).display !== 'none'
  })
  check('Near-tier tap shows controls (F1)', controlsVisible === true)

  // 4: demo keys switch tiers
  await page.keyboard.press('1')
  await wait(900)
  const awayNoText = await page.evaluate(
    () => !document.querySelector('.now-playing__track')?.offsetParent
  )
  check('key 1 -> away (no title)', awayNoText === true)
  await page.keyboard.press('3')
  await wait(900)
  const closeTitle = await page.$eval('.now-playing__track', (el) => el.textContent.trim())
  check('key 3 -> close (title back)', closeTitle.length > 0, closeTitle)

  // 5: picker + library render
  await page.goto(`${BASE}/?view=picker&tier=close`, { waitUntil: 'networkidle0' })
  await wait(2000)
  const pickerText = await page.evaluate(() => document.body.innerText)
  check('speaker picker lists Sonos rooms', pickerText.includes('Dining Room'))
  await page.goto(`${BASE}/?view=library&tier=close`, { waitUntil: 'networkidle0' })
  await wait(2000)
  const libraryText = await page.evaluate(() => document.body.innerText)
  check('library renders albums', libraryText.includes('ALBUMS'))

  // 6: pause/resume keeps progress position (F23)
  await page.goto(`${BASE}/?tier=close`, { waitUntil: 'networkidle0' })
  await wait(3000)
  const pct = async () =>
    parseFloat(await page.$eval('.progress-fill', (el) => el.style.width))
  const beforePause = await pct()
  await page.keyboard.press(' ')
  await wait(1500)
  await page.keyboard.press(' ')
  await wait(1500)
  const afterResume = await pct()
  check(
    'pause/resume does not reset progress (F23)',
    afterResume >= beforePause - 1,
    `${beforePause.toFixed(2)}% -> ${afterResume.toFixed(2)}%`
  )

  // 7: typing a space in library search keeps the space (F21)
  await page.goto(`${BASE}/?view=library&tier=close`, { waitUntil: 'networkidle0' })
  await wait(2000)
  const searchInput = await page.$('input[type="search"], input[type="text"]')
  if (searchInput) {
    await searchInput.click()
    await page.keyboard.type('Sunday Sauce')
    const typed = await page.evaluate(() => document.activeElement?.value ?? '')
    check('search input keeps spaces (F21)', typed === 'Sunday Sauce', typed)
  } else {
    check('search input keeps spaces (F21)', false, 'no search input found')
  }

  // 8: settings persist across reload + tier disable restores manual size (F20/F27)
  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle0' })
  await wait(2000)
  await page.evaluate(() => {
    const items = [...document.querySelectorAll('li')]
    const large = items.find((li) => li.textContent.trim() === 'Large')
    large?.click()
  })
  await wait(500)
  await page.reload({ waitUntil: 'networkidle0' })
  await wait(2000)
  const persistedLarge = await page.evaluate(() =>
    localStorage.getItem('settings')?.includes('"textOption":"large"')
  )
  check('text size persists across reload', persistedLarge === true)
  await page.goto(`${BASE}/?tier=close`, { waitUntil: 'networkidle0' })
  await wait(2500)
  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle0' })
  await wait(2000)
  await page.evaluate(() => {
    const items = [...document.querySelectorAll('li')]
    const tiers = items.find((li) => li.textContent.trim() === 'Presence tiers')
    tiers?.click()
  })
  await wait(500)
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' })
  await wait(2500)
  const trackSize = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--track-text-size').trim()
  )
  check(
    'disabling tiers restores manual Large size (F20)',
    trackSize.includes('6.8vw'),
    trackSize
  )

  // 9: Tiled layout renders both panes; tiers act inside the music pane.
  // Check 8 left presence tiers off — turn them back on first.
  await page.goto(`${BASE}/settings`, { waitUntil: 'networkidle0' })
  await wait(2000)
  await page.evaluate(() => {
    const items = [...document.querySelectorAll('li')]
    const tiers = items.find((li) => li.textContent.trim() === 'Presence tiers')
    tiers?.click()
  })
  await wait(500)
  await page.goto(`${BASE}/?layout=tiled&tier=close`, { waitUntil: 'networkidle0' })
  await wait(2500)
  const tiled = await page.evaluate(() => ({
    grid: !!document.querySelector('.tiled'),
    track: document.querySelector('.tiled .now-playing__track')?.textContent.trim() ?? '',
    meetings: document.querySelectorAll('.ambient__meeting').length,
    clock: document.querySelector('.ambient__time')?.textContent.trim() ?? ''
  }))
  check(
    'tiled layout: music + ambient panes render',
    tiled.grid && tiled.track.length > 0 && tiled.meetings > 0 && tiled.clock.length > 0,
    JSON.stringify(tiled)
  )
  await page.keyboard.press('1')
  await wait(900)
  const tiledAway = await page.evaluate(() => {
    const details = document.querySelector('.tiled .now-playing__details')
    const ambient = document.querySelector('.ambient')
    return {
      detailsHidden: !details || getComputedStyle(details).display === 'none',
      ambientVisible: !!ambient && ambient.getBoundingClientRect().width > 0
    }
  })
  check(
    'tiled away tier: details hidden, ambient pane stays',
    tiledAway.detailsHidden && tiledAway.ambientVisible,
    JSON.stringify(tiledAway)
  )
  await page.goto(`${BASE}/?layout=standard&tier=close`, { waitUntil: 'networkidle0' })
  await wait(1500)

  check('no page errors', pageErrors.length === 0, pageErrors.join(' | '))
  await browser.close()
} finally {
  server.kill()
}

if (failures.length > 0) {
  console.error(`\nSmoke FAILED: ${failures.join(', ')}`)
  process.exit(1)
}
console.log('\nSmoke passed.')
