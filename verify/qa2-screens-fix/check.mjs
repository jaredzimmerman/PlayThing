// Regression shots for the QA Dec 15, 2026 screens fixes, Portal CSS
// 1920x1280, real views and stores, stubbed services only. Curated
// from verify/qa2-screens: every fixed defect family, pressed states
// with a held CDP touch, scroll ends, and the states that did not
// exist before (auth error, library loading, presence readout).
// Usage: node verify/qa2-screens-fix/check.mjs [name-substring]
import { spawn } from 'node:child_process'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const CHROMIUM = process.env.CHROMIUM_PATH ??
  '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome'
const PORT = 4237, BASE = `http://127.0.0.1:${PORT}`
const HERE = path.dirname(fileURLToPath(import.meta.url))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const FILTER = process.argv[2] ?? ''


const SHOTS = []
const add = (name, q, o = {}) => SHOTS.push([name, q, o])
const P = { wait: 1300 }
const PICKER_SCROLL = '.picker .scroll-region__scroller'
const LIBRARY_SCROLL = '.library .scroll-region__scroller'
const SETTINGS_SCROLL = '.settings-scroll .scroll-region__scroller'

add('authorise', 's=authorise')
add('authorise-error', 's=authorise&v=error')
add('authorise-connecting', 's=authorise&v=connecting')
add('splash', 's=splash', { wait: 200 })
add('splash-fading', 's=splash', { wait: 1250 })
add('shortcuts-spotlight', 's=shortcuts', P)
add('shortcuts-match-light', 's=shortcuts&bg=match&cover=light', P)

add('idle-12h-0105', 's=idle&opt=regular-clock-12&t=1:05')
add('idle-12h-1259', 's=idle&opt=regular-clock-12&t=12:59')
add('idle-24h-2359', 's=idle&opt=regular-clock-24&t=23:59')
add('idle-24h-0005', 's=idle&opt=regular-clock-24&t=0:05')
add('idle-word-short', 's=idle&opt=word-clock&t=1:01')
add('idle-word-midnight', 's=idle&opt=word-clock&t=0:00')
add('idle-word-three-am', 's=idle&opt=word-clock&t=3:17')
add('idle-word-long-afternoon', 's=idle&opt=word-clock&t=12:38')
add('idle-word-long-morning', 's=idle&opt=word-clock&t=11:59')
add('idle-word-noon', 's=idle&opt=word-clock&t=12:00')

add('idle-recents-empty', 's=idle&opt=recents&v=recents-empty', { wait: 900 })
add('idle-recents-3', 's=idle&opt=recents&v=recents-3', { wait: 900 })
add('idle-recents-many', 's=idle&opt=recents&v=recents-many', { wait: 900 })
add('idle-recents-missing', 's=idle&opt=recents&v=recents-missing', { wait: 900 })
add('recents-over-match-light', 's=player&overlay=recents&bg=match&cover=light', P)
add('recents-over-blur', 's=player&overlay=recents&bg=blur', P)
add('recents-banner', 's=player&overlay=recents&banner=ma', P)

add('picker-typical', 's=picker', P)
add('picker-over-match-light', 's=picker&bg=match&cover=light', P)
add('picker-spotify-open', 's=picker', { ...P, click: '.picker__section-toggle' })
add('picker-many-mid', 's=picker&v=many', { ...P, click: '.picker__section-toggle', scroll: [PICKER_SCROLL,'mid'] })
add('picker-many-end', 's=picker&v=many', { ...P, click: '.picker__section-toggle', scroll: [PICKER_SCROLL,'end'] })
add('picker-grouped-vol100', 's=picker&v=grouped', P)
add('picker-states-nullvol', 's=picker&v=states', P)
add('picker-disconnected', 's=picker&v=disconnected', P)
add('picker-empty', 's=picker&v=empty', { ...P, click: '.picker__section-toggle' })
add('picker-long-names', 's=picker&v=long', P)
add('picker-settings-btn', 's=picker&btn=1', P)
add('picker-banner', 's=picker&banner=ma', P)

add('library-albums-top', 's=library', P)
add('library-albums-mid', 's=library', { ...P, scroll: [LIBRARY_SCROLL,'mid'] })
add('library-albums-end', 's=library', { ...P, scroll: [LIBRARY_SCROLL,'end'] })
add('library-over-match-light', 's=library&bg=match&cover=light', P)
add('library-artists', 's=library&v=artists', { ...P, clickN: ['.library__tabs button', 0] })
add('library-detail-album', 's=library&v=detail-album', { ...P, click: '.library__item' })
add('library-detail-artist', 's=library&v=detail-artist', { ...P, clickN: ['.library__item', 2] })
add('library-search-mixed', 's=library&v=search-mixed', { ...P, type: 'five' })
add('library-search-empty', 's=library&v=search-empty', { ...P, type: 'zzzz no such thing' })
add('library-error-items', 's=library&v=error-items', P)
add('library-error-empty', 's=library&v=error-empty', P)
add('library-loading-searching', 's=library&v=loading', { ...P, type: 'five' })
add('library-missing-broken-long', 's=library&v=missing', P)
add('library-no-speaker', 's=library&v=nospeaker', P)
add('library-long-speaker', 's=library&v=longspeaker', P)
add('library-settings-btn', 's=library&btn=1', P)
add('library-banner', 's=library&banner=ma', P)

add('settings-top', 's=settings')
add('settings-text-size', 's=settings', { scrollTo: 'Text Size & Album Art' })
add('settings-music-assistant', 's=settings', { scrollTo: 'Music Assistant' })
add('settings-ma-error', 's=settings&v=ma-error', { scrollTo: 'Music Assistant' })
add('settings-ma-connecting', 's=settings&v=ma-connecting', { scrollTo: 'Music Assistant' })
add('settings-presence', 's=settings', { scrollTo: 'Presence' })
add('settings-account', 's=settings', { scrollTo: 'Account' })
add('settings-credits', 's=settings', { scrollTo: 'Credits' })
add('settings-mid', 's=settings', { scroll: [SETTINGS_SCROLL,'mid'] })
add('settings-end', 's=settings', { scroll: [SETTINGS_SCROLL,'end'] })
add('settings-input-focused', 's=settings', { scrollTo: 'Music Assistant', focus: '.portal-field input' })

add('banner-over-spotlight', 's=player&banner=ma', P)
add('banner-over-match-light', 's=player&bg=match&cover=light&banner=ma', P)
add('banner-offline-player', 's=player', { ...P, offline: true })
add('idle-word-banner-ma', 's=idle&opt=word-clock&t=16:42&banner=ma')

const H = (name, q, hold, o = {}) => add(`pressed-${name}`, q, { ...o, hold })
H('authorise-primary', 's=authorise', ['.authorise__button', 0])
H('authorise-settings', 's=authorise', ['.authorise__settings', 0])
H('settings-row', 's=settings', ['.setting-container li', 2])
H('settings-action', 's=settings', ['.setting-container li.action', 1], { scrollTo: 'Speakers & Library' })
H('settings-close', 's=settings', ['.close-button-fixed', 0])
H('settings-rail', 's=settings', ['.rail nav button', 3])
H('settings-stepper', 's=settings', ['.stepper__control button', 0], { scrollTo: 'Presence' })
H('picker-row', 's=picker', ['.picker__row', 2], P)
H('picker-group-plus', 's=picker', ['.picker__group', 0], P)
H('picker-group-on', 's=picker&v=grouped', ['.picker__group--on', 0], P)
H('picker-close', 's=picker', ['.picker .close-button', 0], P)
H('picker-section-toggle', 's=picker', ['.picker__section-toggle', 0], P)
H('picker-library', 's=picker', ['.picker__library', 0], P)
H('library-item', 's=library', ['.library__item', 1], P)
H('library-tab', 's=library', ['.library__tabs button', 0], P)
H('library-close', 's=library', ['.library .close-button', 0], P)
H('library-target', 's=library', ['.library__target', 0], P)
H('library-track', 's=library&v=detail-album', ['.library__track', 2], { ...P, click: '.library__item' })
H('library-retry', 's=library&v=error-empty', ['.library__error button', 0], P)
H('carousel-item', 's=player&overlay=recents', ['.carousel-item', 1], P)
H('liked-songs', 's=player&overlay=recents', ['.recents__liked-cover', 0], P)
H('recents-close', 's=player&overlay=recents', ['.recents__close', 0], P)
H('settings-button-idle', 's=idle&opt=word-clock&btn=1', ['.settings-container', 0])
H('banner-retry', 's=player&banner=ma', ['.disconnect-banner__retry', 0], P)
add('focus-visible-picker', 's=picker', { ...P, tabs: 3 })
add('focus-visible-settings', 's=settings', { tabs: 4 })

const server = spawn(process.execPath,
  [path.join(HERE,'..','..','node_modules','vite','bin','vite.js'),
   '--config','verify/qa2-screens-fix/vite.config.ts','--port',String(PORT),
   '--host','127.0.0.1','--strictPort'],
  { stdio: 'ignore', cwd: path.join(HERE,'..','..') })

const metrics = fs.existsSync(path.join(HERE,'metrics.json')) && !FILTER
  ? JSON.parse(fs.readFileSync(path.join(HERE,'metrics.json'),'utf8')) : {}
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(BASE)).ok) break } catch { /* server not up yet */ }
    await wait(500)
  }
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM, headless: true,
    args: ['--no-sandbox','--disable-dev-shm-usage','--mute-audio',
      '--overscroll-history-navigation=0','--disable-features=OverscrollHistoryNavigation']
  })
  let page
  const errors = []
  let shotCount = 0
  async function freshPage() {
    if (page) await page.close().catch(() => {})
    page = await browser.newPage()
    await page.setViewport({ width: 1920, height: 1280, hasTouch: true })
    page.on('error', (e) => errors.push('PAGE '+String(e)))
    page.on('pageerror', (e) => errors.push(String(e)))
  }
  await freshPage()

  for (const [name, q, o] of SHOTS) {
    if (FILTER && !name.includes(FILTER)) continue
    if (process.env.RESUME && fs.existsSync(path.join(HERE,'shots',`${name}.png`)) && metrics[name]) continue
    // Renderer died around shot 52 (backdrop blur, many navigations);
    // recycle the page regularly and persist metrics as we go.
    if (shotCount && shotCount % 4 === 0) await freshPage()
    shotCount++
    errors.length = 0
    await page.goto(`${BASE}/verify/qa2-screens-fix/?${q}`, { waitUntil: 'networkidle0' })
    await wait(o.wait ?? 600)
    if (o.click) await page.evaluate((s) => document.querySelector(s)?.click(), o.click)
    if (o.clickN) await page.evaluate(([s,n]) => document.querySelectorAll(s)[n]?.click(), o.clickN)
    if (o.type) { await page.type('.library__search input', o.type); await wait(450) }
    if (o.offline) await page.evaluate(() => window.dispatchEvent(new Event('offline')))
    if (o.scrollTo) await page.evaluate((text) => {
      const c = document.querySelector('.settings-scroll .scroll-region__scroller')
      const el = [...document.querySelectorAll('h3')].find((e) => e.textContent.trim() === text)
      if (c && el) c.scrollTop += el.getBoundingClientRect().top - 70
    }, o.scrollTo)
    if (o.scroll) await page.evaluate(([s, v]) => {
      const el = document.querySelector(s); if (!el) return
      const max = el.scrollHeight - el.clientHeight
      el.scrollTop = v === 'end' ? max : v === 'mid' ? max / 2 : v
    }, o.scroll)
    if (o.focus) await page.evaluate((s) => document.querySelector(s)?.focus(), o.focus)
    if (o.tabs) for (let i = 0; i < o.tabs; i++) await page.keyboard.press('Tab')
    await wait(280)

    let held = null
    if (o.hold) {
      held = await page.evaluate(([s, n]) => {
        const el = document.querySelectorAll(s)[n]; if (!el) return null
        const r = el.getBoundingClientRect()
        return { x: r.x + r.width/2, y: r.y + r.height/2,
          rect: [r.x, r.y, r.width, r.height].map(Math.round),
          tap: getComputedStyle(el).webkitTapHighlightColor,
          hit: document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)?.className?.toString().slice(0,80) }
      }, o.hold)
      if (held) {
        // Headless frame throttling can freeze an 80ms transition at its
        // first frame; the state under test is the :active style itself.
        await page.addStyleTag({ content: '* { transition: none !important; }' })
        // CDP touch in headless Chromium paints the tap highlight but does
        // not reliably set :active, so hold with the mouse: same CSS state.
        await page.mouse.move(held.x, held.y)
        await page.mouse.down()
        await wait(350)
        held.active = await page.evaluate(([sel, n]) => {
          const el = document.querySelectorAll(sel)[n]; if (!el) return null
          const c = getComputedStyle(el)
          return { matches: el.matches(':active'), background: c.backgroundColor,
            color: c.color, transform: c.transform, opacity: c.opacity }
        }, o.hold)
      }
    }
    metrics[name] = await page.evaluate(() => {
      const rect = (s) => { const e = document.querySelector(s); if (!e) return null
        const r = e.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height].map((v) => Math.round(v)) }
      const scroll = (s) => { const e = document.querySelector(s); return e ?
        { top: Math.round(e.scrollTop), max: e.scrollHeight - e.clientHeight, h: e.scrollHeight } : null }
      const vis = (e) => { const r = e.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < 1280 }
      const targets = [...document.querySelectorAll(
        'button, .setting-container li, .settings-container, .carousel-item, input')]
        .filter(vis).map((e) => { const r = e.getBoundingClientRect()
          return { c: (e.className?.toString() || e.tagName).slice(0,40),
            t: e.textContent.trim().slice(0,28), w: Math.round(r.width), h: Math.round(r.height),
            x: Math.round(r.x), y: Math.round(r.y) } })
      const truncated = [...document.querySelectorAll('*')].filter((e) =>
        e.children.length === 0 && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && vis(e))
        .slice(0, 8).map((e) => ({ c: e.className?.toString().slice(0,40),
          t: e.textContent.trim().slice(0,50), sw: e.scrollWidth, cw: e.clientWidth }))
      return {
        banner: rect('.disconnect-banner'), picker: scroll('.picker .scroll-region__scroller'),
        library: scroll('.library .scroll-region__scroller'), settings: scroll('.settings-scroll .scroll-region__scroller'),
        settingsBtn: rect('.settings-container'), pill: rect('.device-pill'),
        clock: rect('.clock__face, .clock-selector-container .container'),
        clockText: document.querySelector('.clock-selector-container')?.textContent.trim().replace(/\s+/g,' '),
        header: rect('.picker__header, .library__header'),
        close: rect('.close-button'),
        fade: [...document.querySelectorAll('.scroll-region__fade')].map((e) => e.classList.contains('scroll-region__fade--on') ? '1' : '0'),
        thumbs: document.querySelectorAll('.scroll-region__thumb').length,
        settingsBtnVisible: (() => { const e = document.querySelector('.settings-container')
          return !!e && getComputedStyle(e).display !== 'none' })(),
        small: targets.filter((t) => t.h < 72 || t.w < 44),
        targets: targets.length, truncated,
        bodyText: document.body.innerText.slice(0, 8000).replace(/\n+/g, ' | ')
      }
    })
    if (held) metrics[name].held = held
    if (errors.length) metrics[name].errors = [...errors]
    await page.screenshot({ path: path.join(HERE, 'shots', `${name}.png`) })
    if (held) { await page.mouse.move(2, 2); await page.mouse.up() }
    console.log(name, errors.length ? 'ERRORS ' + errors.join('; ') : '')
    fs.writeFileSync(path.join(HERE, FILTER ? `metrics-${FILTER}.json` : 'metrics.json'),
      JSON.stringify(metrics, null, 1))
  }
  fs.writeFileSync(path.join(HERE, FILTER ? `metrics-${FILTER}.json` : 'metrics.json'),
    JSON.stringify(metrics, null, 1))
  console.log('shots', Object.keys(metrics).length)
  await browser.close()
} finally { server.kill() }
