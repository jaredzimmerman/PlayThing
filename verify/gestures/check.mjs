// Gesture matrix verification for PlayThing on the Portal.
//
// Real HomeView / SettingsView / stores at the Portal CSS viewport,
// genuine touch input through CDP, so Chromium does the hit testing.
// A synthetic event dispatched at a chosen element would have passed
// while the idle touch layer sat a full screen below the Word Clock,
// which is the bug this harness exists to catch.
//
// Coordinates are CSS px. Portal: CSS 1920x1280, physical 2160x1440,
// scale 1.125, so physical = CSS x 1.125. Live insets measured on the
// device Dec 15, 2026: top stable/gesture inset 68 physical (60 CSS),
// StatusBar invisible; bottom Control Center gesture window physical
// [526,1407][1633,1440], the center 33 physical px only. Tests therefore
// start Recents at y=96 CSS (108 physical, below the top inset) and
// Settings at y=1156 CSS (1300 physical, above Control Center), never
// at an edge the system owns. No test needs an edge start.
//
// Usage: node verify/gestures/check.mjs
import { spawn } from 'node:child_process'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const CHROMIUM =
  process.env.CHROMIUM_PATH ??
  '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome'
const PORT = 4217
const BASE = `http://127.0.0.1:${PORT}`
const HERE = path.dirname(fileURLToPath(import.meta.url))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const failures = []
let passed = 0
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`)
  if (ok) passed++
  else failures.push(name)
}

const server = spawn(
  // Vite directly, not npx: killing npx leaves the server holding the
  // port, and the next run silently tests the old code.
  process.execPath,
  [
    path.join(HERE, '..', '..', 'node_modules', 'vite', 'bin', 'vite.js'),
    '--config',
    'verify/gestures/vite.config.ts',
    '--port',
    String(PORT),
    '--host',
    '127.0.0.1',
    '--strictPort'
  ],
  { stdio: 'ignore', cwd: path.join(HERE, '..', '..') }
)

try {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(BASE)).ok) break
    } catch {
      /* not up yet */
    }
    await wait(500)
  }
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM,
    headless: true,
    // Desktop Chromium turns a horizontal overscroll into history
    // navigation; the Portal WebView has no such gesture, and leaving it
    // on navigates the harness away mid-matrix.
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--mute-audio',
      '--overscroll-history-navigation=0',
      '--disable-features=OverscrollHistoryNavigation'
    ]
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1920, height: 1280, hasTouch: true })
  page.on('pageerror', (err) => check('no page errors', false, String(err)))
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) console.log('navigated', frame.url())
  })
  await page.goto(`${BASE}/verify/gestures/`, { waitUntil: 'networkidle0' })
  await wait(800)

  const cdp = await page.createCDPSession()
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y, id: 1 }]
    })
  async function swipe(x1, y1, x2, y2, steps = 10) {
    await touch('touchStart', x1, y1)
    for (let i = 1; i <= steps; i++) {
      await touch('touchMove', x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps)
      await wait(14)
    }
    await touch('touchEnd', x2, y2)
    await wait(180)
  }
  async function tap(x, y) {
    await touch('touchStart', x, y)
    await wait(60)
    await touch('touchEnd', x, y)
    await wait(220)
  }
  const state = () => page.evaluate(() => window.__gestures.state())
  const geometry = () => page.evaluate(() => window.__gestures.geometry())
  const center = (s) => page.evaluate((sel) => window.__gestures.center(sel), s)
  const shot = (name) => page.screenshot({ path: path.join(HERE, name) })
  async function settle(ms = 650) {
    await wait(ms)
  }

  // ── Idle Word Clock ────────────────────────────────────────────────────
  let g = await geometry()
  console.log('idle geometry', JSON.stringify(g))
  check(
    'idle: touch layer covers the clock, not below it',
    g.clockTouch && g.clockTouch.y === 0 && g.clockTouch.height === 1280,
    JSON.stringify(g.clockTouch)
  )
  check(
    'idle: touch layer claims the gesture (touch-action none)',
    g.touchLayers[0]?.touchAction === 'none',
    g.touchLayers[0]?.touchAction
  )
  await shot('idle-word-clock.png')

  await tap(960, 640)
  let s = await state()
  check('idle tap: presence close, nothing opens', s.tier === 'close' && !s.recents && !s.settingsButton && s.actions.length === 0, JSON.stringify(s))

  await swipe(960, 640, 960, 360)
  s = await state()
  check('idle swipe up from middle: no Settings', !s.settingsButton && !s.recents)

  await swipe(960, 1050, 960, 770)
  s = await state()
  check('idle swipe up above bottom strip (y1050 < 1088): no Settings', !s.settingsButton)

  await swipe(960, 640, 680, 640)
  await swipe(960, 640, 1240, 640)
  s = await state()
  check('idle swipe left/right: no track skip', s.actions.length === 0, s.actions.join(','))

  await swipe(960, 400, 1060, 520)
  s = await state()
  check('idle ambiguous diagonal (120 down, 100 side): nothing', !s.recents && s.actions.length === 0)

  await swipe(960, 400, 960, 440)
  s = await state()
  check('idle short drag (40px): nothing', !s.recents && s.actions.length === 0)

  // The live failure: swipe down on the idle clock. Start below the
  // 68 physical top inset, not at the edge.
  await swipe(960, 96, 960, 380)
  await settle()
  s = await state()
  check('idle swipe down from y96 CSS / 108 physical: Recents opens', s.recents && s.recentsOpacity === 1, JSON.stringify(s))
  await shot('idle-recents.png')

  // Recents: horizontal belongs to the carousel, vertical dismisses,
  // and a vertical swipe that starts on a cover must not play it.
  let item = await center('.carousel-item')
  await swipe(item.x, item.y, item.x - 300, item.y)
  s = await state()
  check('Recents horizontal on carousel: no skip, stays open', s.recents && s.actions.length === 0, s.actions.join(','))

  item = await center('.carousel-item')
  await swipe(item.x, item.y, item.x, item.y - 220)
  await settle()
  s = await state()
  check('Recents swipe up starting on a cover: closes, does not play it', !s.recents && s.actions.length === 0, JSON.stringify(s.actions))

  await swipe(960, 640, 960, 920)
  await settle()
  s = await state()
  check('idle swipe down from the middle: Recents opens', s.recents)

  await swipe(960, 760, 960, 1020)
  await settle()
  s = await state()
  check('Recents swipe down again: closes', !s.recents && s.actions.length === 0)

  await swipe(960, 640, 960, 920)
  await settle()
  await swipe(960, 1156, 960, 876)
  await settle()
  s = await state()
  check('Recents swipe up from bottom strip: closes first, no Settings yet', !s.recents && !s.settingsButton)

  // Settings from a start a real finger can use: 1300 physical, above
  // the Control Center window that starts at 1407 physical.
  await swipe(960, 1156, 960, 876)
  s = await state()
  check('idle swipe up from y1156 CSS / 1300 physical: Settings button', s.settingsButton)
  await settle(400)
  await shot('idle-settings-button.png')

  // A swipe that starts on the Settings button is not a tap on it.
  let btn = await center('.settings-container')
  await swipe(btn.x, btn.y, btn.x, btn.y - 260)
  s = await state()
  check('swipe starting on Settings button: does not open Settings', s.route === '/' && s.settingsButton, JSON.stringify(s))

  btn = await center('.settings-container')
  await tap(btn.x, btn.y)
  await settle(400)
  s = await state()
  check('tap Settings button: Settings route', s.route === '/settings' && s.settingsRoute)
  await shot('settings.png')

  // Settings is a scrolling page with no TouchScreen: swipes scroll it
  // and must never skip a track or open Recents underneath.
  await swipe(960, 1000, 960, 450, 16)
  await settle(400)
  s = await state()
  check('Settings swipe up: page scrolls', s.settingsScroll > 0, `scrollTop ${s.settingsScroll}`)
  await swipe(960, 640, 640, 640)
  await swipe(960, 640, 1280, 640)
  s = await state()
  check('Settings horizontal: no track skip, no Recents', s.actions.length === 0 && !s.recents, s.actions.join(','))
  let close = await center('#setting-screen .close-button')
  await tap(close.x, close.y)
  await settle(500)
  s = await state()
  check('Settings close: back home', s.route === '/')

  // Other idle faces get the same gestures.
  for (const option of ['regular-clock-12', 'blank']) {
    await page.evaluate((o) => window.__gestures.idle(o), option)
    await settle(400)
    await swipe(960, 96, 960, 380)
    await settle()
    s = await state()
    check(`${option} swipe down below top inset: Recents`, s.recents)
    await swipe(960, 900, 960, 620)
    await settle()
    s = await state()
    check(`${option} Recents swipe up: closes`, !s.recents)
  }

  // Recents as the idle face itself: it is the screen, not an overlay,
  // so vertical swipes do not dismiss it into nothing, horizontal does
  // not skip, and the bottom strip still reaches Settings.
  await page.evaluate(() => window.__gestures.idle('recents'))
  await settle(700)
  await swipe(960, 640, 960, 920)
  await swipe(960, 640, 680, 640)
  s = await state()
  check('idle Recents face: swipe down/left change nothing', !s.recents && s.recentsOpacity === 1 && s.actions.length === 0, JSON.stringify(s))
  await swipe(960, 1156, 960, 876)
  s = await state()
  check('idle Recents face: bottom swipe up still reaches Settings', s.settingsButton)

  // ── Playing, text layout, controls shown ───────────────────────────────
  await page.evaluate(() => window.__gestures.playing('medium', true))
  await settle(1400)
  g = await geometry()
  console.log('text geometry', JSON.stringify(g))
  await shot('playing-text.png')

  await swipe(960, 300, 680, 300)
  s = await state()
  check('text swipe left: previous track (existing mapping)', s.actions.join(',') === 'previous', s.actions.join(','))
  await page.evaluate(() => window.__gestures.clearActions())
  await swipe(960, 300, 1240, 300)
  s = await state()
  check('text swipe right: next track (existing mapping)', s.actions.join(',') === 'next', s.actions.join(','))
  await page.evaluate(() => window.__gestures.clearActions())

  await swipe(960, 640, 960, 380)
  s = await state()
  check('text swipe up from middle: no Settings', !s.settingsButton)

  // Controls are buttons, not gesture surface: a swipe starting on
  // Pause neither skips, opens Recents, nor presses Pause.
  let pause = await center("button[aria-label='Pause']")
  await swipe(pause.x, pause.y, pause.x - 300, pause.y)
  await swipe(pause.x, pause.y, pause.x, pause.y + 260)
  s = await state()
  check('swipe starting on Pause: no skip, no Recents, no press', s.actions.length === 0 && !s.recents, s.actions.join(','))
  await tap(pause.x, pause.y)
  s = await state()
  check('tap Pause still presses Pause', s.actions.join(',') === 'pause', s.actions.join(','))
  await page.evaluate(() => window.__gestures.clearActions())

  await swipe(960, 96, 960, 380)
  await settle()
  s = await state()
  check('text swipe down below top inset: Recents', s.recents)
  await shot('playing-recents.png')
  await swipe(960, 640, 680, 640)
  s = await state()
  check('Recents over playing: horizontal does not skip', s.actions.length === 0 && s.recents)
  await swipe(960, 900, 960, 620)
  await settle()
  s = await state()
  check('Recents over playing: swipe up closes', !s.recents)

  await swipe(960, 1156, 960, 876)
  s = await state()
  check('text bottom swipe up: Settings button', s.settingsButton)
  await swipe(960, 300, 960, 580)
  await settle()
  s = await state()
  check('swipe down with Settings button up: Recents, button put away', s.recents && !s.settingsButton)
  await swipe(960, 900, 960, 620)
  await settle()

  // Speaker pill is a button too.
  let pill = await center('.device-pill')
  await swipe(pill.x, pill.y, pill.x + 300, pill.y)
  s = await state()
  check('swipe starting on speaker pill: no skip, picker stays shut', s.actions.length === 0 && !s.picker, s.actions.join(','))
  await tap(pill.x, pill.y)
  await settle(400)
  s = await state()
  check('tap speaker pill: picker opens', s.picker)
  await shot('picker.png')

  // ── Picker and library: scrolling overlays ─────────────────────────────
  await swipe(960, 1000, 960, 450, 16)
  await settle(400)
  s = await state()
  check('picker swipe up: list scrolls, no Settings', s.pickerScroll > 0 && !s.settingsButton, `scrollTop ${s.pickerScroll}`)
  await swipe(960, 640, 640, 640)
  await swipe(960, 640, 1280, 640)
  await swipe(960, 300, 960, 620)
  s = await state()
  check('picker horizontal/down: no skip, no Recents, stays open', s.actions.length === 0 && !s.recents && s.picker, s.actions.join(','))
  close = await center('.picker .close-button')
  // Header sits outside the ScrollRegion now; fallback keeps the check honest if that regresses.
  if (!close || close.y < 0) {
    await page.evaluate(() => document.querySelector('.picker__scroll .scroll-region__scroller').scrollTo(0, 0))
    await wait(200)
    close = await center('.picker .close-button')
  }
  await tap(close.x, close.y)
  s = await state()
  check('picker close button: closes', !s.picker)

  await page.evaluate(() => {
    window.__gestures.stores.app.showLibrary = true
  })
  await settle(400)
  await shot('library.png')
  await swipe(960, 1050, 960, 450, 16)
  await settle(400)
  s = await state()
  check('library swipe up: grid scrolls, no Settings', s.libraryScroll > 0 && !s.settingsButton, `scrollTop ${s.libraryScroll}`)
  await swipe(960, 640, 640, 640)
  await swipe(960, 300, 960, 620)
  s = await state()
  check('library horizontal/down: no skip, no Recents, stays open', s.actions.length === 0 && !s.recents && s.library, s.actions.join(','))
  await page.evaluate(() => document.querySelector('.library__scroll .scroll-region__scroller').scrollTo(0, 0))
  await wait(200)
  close = await center('.library .close-button')
  await tap(close.x, close.y)
  s = await state()
  check('library close button: closes', !s.library)

  // ── Playing, controls hidden, art only, text only ──────────────────────
  await page.evaluate(() => window.__gestures.playing('medium', false))
  await settle(500)
  await swipe(960, 96, 960, 380)
  await settle()
  s = await state()
  check('text controls hidden swipe down: Recents', s.recents)
  await swipe(960, 900, 960, 620)
  await settle()

  await page.evaluate(() => window.__gestures.playing('none', false))
  await settle(600)
  await shot('art-only.png')
  await swipe(960, 640, 680, 640)
  s = await state()
  check('art-only swipe left: previous', s.actions.join(',') === 'previous', s.actions.join(','))
  await page.evaluate(() => window.__gestures.clearActions())
  await swipe(960, 1156, 960, 876)
  s = await state()
  check('art-only bottom swipe up above Control Center: Settings button', s.settingsButton)
  await page.evaluate(() => {
    window.__gestures.stores.app.showSettingButton = false
  })

  await page.evaluate(() => window.__gestures.playing('none', true))
  await settle(600)
  pause = await center("button[aria-label='Pause']")
  await swipe(pause.x, pause.y, pause.x, pause.y - 280)
  s = await state()
  check('art-only swipe up starting on Pause: no Settings, no press', !s.settingsButton && s.actions.length === 0, s.actions.join(','))
  await swipe(960, 96, 960, 380)
  await settle()
  s = await state()
  check('art-only controls shown swipe down: Recents', s.recents)
  await swipe(960, 900, 960, 620)
  await settle()

  await page.evaluate(() => window.__gestures.playing('text-only', true))
  await settle(600)
  await swipe(960, 640, 1240, 640)
  s = await state()
  check('text-only swipe right: next', s.actions.join(',') === 'next', s.actions.join(','))
  await page.evaluate(() => window.__gestures.clearActions())

  // The wrapper reports touch as close presence on ACTION_DOWN, so the
  // layout can change under a finger that is already moving. The gesture
  // that started in art-only must still land.
  await page.evaluate(() => window.__gestures.playing('none', false))
  await settle(600)
  await touch('touchStart', 960, 300)
  await page.evaluate(() => window.__gestures.stores.presence.reportTier('close'))
  await wait(250)
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', 960, 300 + (320 * i) / 8)
    await wait(14)
  }
  await touch('touchEnd', 960, 620)
  await settle()
  s = await state()
  check('layout changes mid-swipe (wrapper close on touch down): Recents still opens', s.recents && s.layout === 'medium', JSON.stringify(s))
  await swipe(960, 900, 960, 620)
  await settle()

  // Same hold, other way round: a layout change arriving while a finger
  // is on Pause must not remove the button before its tap lands.
  await page.evaluate(() => window.__gestures.playing('medium', true))
  await settle(600)
  pause = await center("button[aria-label='Pause']")
  await touch('touchStart', pause.x, pause.y)
  await page.evaluate(() => {
    window.__gestures.stores.settings.presenceTextOverride = 'none'
    window.__gestures.stores.app.hideControls = true
  })
  await wait(150)
  await touch('touchEnd', pause.x, pause.y)
  await settle(500)
  s = await state()
  check('layout changes mid-tap on Pause: press lands, layout follows', s.actions.join(',') === 'pause' && s.layout === 'none', JSON.stringify(s))

  // Tap from away shows controls through presence, no overlay.
  await page.evaluate(() => window.__gestures.playing('none', false))
  await settle(500)
  await tap(960, 640)
  await settle(400)
  s = await state()
  check('art-only tap: close tier, controls shown', s.tier === 'close' && !s.hideControls && !s.recents && !s.settingsButton, JSON.stringify(s))

  // A cancelled touch (the system taking the gesture) does nothing and
  // leaves no stale session for the next finger.
  await touch('touchStart', 960, 300)
  await touch('touchMove', 960, 560)
  await touch('touchCancel', 960, 560)
  await wait(200)
  s = await state()
  check('touchcancel: nothing happens', !s.recents && s.actions.length === 0)
  await swipe(960, 300, 960, 580)
  await settle()
  s = await state()
  check('swipe after touchcancel still works', s.recents)
  await swipe(960, 900, 960, 620)
  await settle()

  // Paused with a current track on screen: skips are still meaningful.
  await page.evaluate(() => {
    window.__gestures.playing('medium', true)
    window.__gestures.setTrack(false)
    window.__gestures.stores.app.showPlayer = true
  })
  await settle(600)
  await swipe(960, 300, 1240, 300)
  s = await state()
  check('paused current track swipe right: next', s.actions.join(',') === 'next', s.actions.join(','))

  // Settings button over a light Match cover takes the player ink, icon
  // included, and goes back to white on the clock even though the ink
  // variable still holds the light cover's black.
  await page.evaluate(() => window.__gestures.lightMatch('medium', true))
  await settle(2200)
  g = await geometry()
  check(
    'light Match: Settings label and icon in player ink',
    g.playerInk === 'rgb(0,0,0)' &&
      g.settingsColor === 'rgb(0, 0, 0)' &&
      g.settingsIconFill === 'rgb(0, 0, 0)',
    JSON.stringify({ ink: g.playerInk, color: g.settingsColor, icon: g.settingsIconFill })
  )
  await page.evaluate(() => {
    // No new track: the ink variable must still hold the light cover.
    window.__gestures.stores.app.showPlayer = false
    window.__gestures.stores.app.showSettingButton = true
  })
  await settle(700)
  g = await geometry()
  check(
    'idle after light Match: Settings back to white',
    g.settingsColor === 'rgb(255, 255, 255)' && g.settingsIconFill === 'rgb(255, 255, 255)',
    JSON.stringify({ ink: g.playerInk, color: g.settingsColor, icon: g.settingsIconFill })
  )

  // Art-only: the revealed button clears the progress bar and the
  // controls row, and the bottom swipe that reveals it still works
  // from the center of the strip.
  await page.evaluate(() => {
    window.__gestures.stores.settings.backgroundOption = 'spotlight'
    window.__gestures.playing('none', true)
  })
  await settle(1600)
  // Controls now center in the stack at y1125 to 1221, so x960 y1156
  // is Pause, and buttons are deliberately not gesture surface.
  // The bottom strip beside the controls is the real swipe area.
  await swipe(1500, 1156, 1500, 876)
  await settle(700)
  s = await state()
  g = await geometry()
  const overlaps = (a, b) =>
    a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  check(
    'art-only bottom swipe: Settings clear of progress and controls',
    s.settingsButton && !overlaps(g.settingsButton, g.progress) && !overlaps(g.settingsButton, g.controls),
    JSON.stringify({ settings: g.settingsButton, progress: g.progress, controls: g.controls })
  )
  btn = await center('.settings-container')
  await tap(btn.x, btn.y)
  await settle(400)
  s = await state()
  check('art-only tap Settings in its new corner: Settings route', s.route === '/settings')

  await browser.close()
} finally {
  server.kill()
}

console.log(`\n${passed} passed, ${failures.length} failed`)
if (failures.length) {
  console.error(`FAILED: ${failures.join('; ')}`)
  process.exit(1)
}
console.log('All gesture checks passed.')
