// Screenshots every screens/overlays state at Portal CSS 1920x1280 and
// records geometry. Setup clicks go through evaluate; pressed states use
// real CDP touch (touchStart held during the shot) so the WebView tap
// highlight and :active rules are what a finger gets.
// Usage: node verify/qa2-screens/check.mjs [name-substring]
import { spawn } from 'node:child_process'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const CHROMIUM = process.env.CHROMIUM_PATH ??
  '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome'
const PORT = 4231, BASE = `http://127.0.0.1:${PORT}`
const HERE = path.dirname(fileURLToPath(import.meta.url))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const FILTER = process.argv[2] ?? ''

const SHOTS = []
const add = (name, q, o = {}) => SHOTS.push([name, q, o])
const P = { wait: 1300 } // player behind: colour extraction + transition

// Auth / splash / shortcuts
add('splash', 's=splash', { wait: 350 })
add('splash-fading', 's=splash', { wait: 1500 })
add('authorise', 's=authorise')
add('shortcuts-spotlight', 's=shortcuts', P)
add('shortcuts-match-light', 's=shortcuts&bg=match&cover=light', P)

// Idle clocks
add('idle-blank', 's=idle&opt=blank')
add('idle-blank-settings-btn', 's=idle&opt=blank&btn=1')
for (const [n, t] of [['0105','1:05'],['1259','12:59'],['1059','10:59'],['1200','12:00'],['2359','23:59']])
  add(`idle-12h-${n}`, `s=idle&opt=regular-clock-12&t=${t}`)
for (const [n, t] of [['0005','0:05'],['0959','9:59'],['2359','23:59'],['2000','20:00']])
  add(`idle-24h-${n}`, `s=idle&opt=regular-clock-24&t=${t}`)
for (const [n, t] of [['one-oclock','1:00'],['short','1:01'],['midnight','0:00'],
  ['long-afternoon','12:38'],['long-evening','23:38'],['long-morning','11:38'],
  ['noon','12:00'],['five-fifty-nine','17:59'],['evening-start','18:00'],['three-am','3:17']])
  add(`idle-word-${n}`, `s=idle&opt=word-clock&t=${t}`)
add('idle-word-settings-btn', 's=idle&opt=word-clock&t=12:38&btn=1')
add('idle-word-banner-ma', 's=idle&opt=word-clock&t=16:42&banner=ma')
add('idle-word-banner-offline', 's=idle&opt=word-clock&t=16:42', { offline: true })
add('idle-blank-banner-ma', 's=idle&opt=blank&banner=ma')

// Recents as idle face
for (const v of ['recents-empty','recents-1','recents-3','recents-many','recents-missing'])
  add(`idle-${v}`, `s=idle&opt=recents&v=${v}`, { wait: 900 })
add('idle-recents-settings-btn', 's=idle&opt=recents&v=recents-many&btn=1', { wait: 900 })
add('idle-recents-banner', 's=idle&opt=recents&banner=ma', { wait: 900 })

// Recents overlay over every background
for (const [n, q] of [
  ['match-light','bg=match&cover=light'], ['match','bg=match'], ['blur','bg=blur'],
  ['blur-light','bg=blur&cover=light'], ['spotlight','bg=spotlight'],
  ['black','bg=black-oled'], ['contrast','bg=contrast'], ['match-dark','bg=match-dark']])
  add(`recents-over-${n}`, `s=player&overlay=recents&${q}`, P)
add('recents-over-spotlight-long', 's=player&overlay=recents&v=long', P)
add('recents-over-match-light-empty', 's=player&overlay=recents&v=empty&bg=match&cover=light', P)
add('recents-banner', 's=player&overlay=recents&banner=ma', P)
add('recents-settings-btn', 's=player&overlay=recents&btn=1', P)
add('recents-art-only', 's=player&overlay=recents&layout=none&controls=0', P)

// Speaker picker
add('picker-typical', 's=picker', P)
add('picker-typical-end', 's=picker', { ...P, scroll: ['.picker','end'] })
add('picker-spotify-open', 's=picker', { ...P, click: '.picker__section-toggle' })
add('picker-spotify-open-end', 's=picker', { ...P, click: '.picker__section-toggle', scroll: ['.picker','end'] })
add('picker-many-top', 's=picker&v=many', { ...P, click: '.picker__section-toggle' })
add('picker-many-mid', 's=picker&v=many', { ...P, click: '.picker__section-toggle', scroll: ['.picker','mid'] })
add('picker-many-end', 's=picker&v=many', { ...P, click: '.picker__section-toggle', scroll: ['.picker','end'] })
add('picker-grouped-vol100', 's=picker&v=grouped', P)
add('picker-vol0', 's=picker&v=vol0', P)
add('picker-states-nullvol', 's=picker&v=states', P)
add('picker-disconnected', 's=picker&v=disconnected', P)
add('picker-empty', 's=picker&v=empty', { ...P, click: '.picker__section-toggle' })
add('picker-long-names', 's=picker&v=long', P)
add('picker-spotify-empty', 's=picker&v=spotify-empty', { ...P, click: '.picker__section-toggle', scroll: ['.picker','end'] })
for (const [n, q] of [['match-light','bg=match&cover=light'],['blur-light','bg=blur&cover=light'],
  ['black','bg=black-oled'],['contrast','bg=contrast']])
  add(`picker-over-${n}`, `s=picker&${q}`, P)
add('picker-banner', 's=picker&banner=ma', P)
add('picker-settings-btn', 's=picker&btn=1', P)
add('picker-offline', 's=picker', { ...P, offline: true })

// Library
add('library-albums-top', 's=library', P)
add('library-albums-mid', 's=library', { ...P, scroll: ['.library','mid'] })
add('library-albums-end', 's=library', { ...P, scroll: ['.library','end'] })
add('library-artists', 's=library&v=artists', { ...P, clickN: ['.library__tabs button', 0] })
add('library-tracks', 's=library&v=tracks', { ...P, clickN: ['.library__tabs button', 2] })
add('library-detail-album', 's=library&v=detail-album', P)
add('library-detail-artist', 's=library&v=detail-artist', P)
add('library-search-mixed', 's=library&v=search-mixed', { ...P, type: 'five' })
add('library-search-empty', 's=library&v=search-empty', { ...P, type: 'zzzz no such thing anywhere at all' })
add('library-empty', 's=library&v=empty', P)
add('library-few', 's=library&v=few', P)
add('library-error-items', 's=library&v=error-items', P)
add('library-error-empty', 's=library&v=error-empty', P)
add('library-loading-searching', 's=library&v=loading', { ...P, type: 'five' })
add('library-missing-broken-long', 's=library&v=missing', P)
add('library-no-speaker', 's=library&v=nospeaker', P)
add('library-long-speaker', 's=library&v=longspeaker', P)
add('library-search-focused', 's=library', { ...P, focus: '.library__search input' })
for (const [n, q] of [['match-light','bg=match&cover=light'],['blur-light','bg=blur&cover=light'],['black','bg=black-oled']])
  add(`library-over-${n}`, `s=library&${q}`, P)
add('library-banner', 's=library&banner=ma', P)
add('library-settings-btn', 's=library&btn=1', P)

// Settings: every section and both scroll ends
add('settings-top', 's=settings')
for (const h of ['Background','Text Size & Album Art','Miscellaneous','Speakers & Library',
  'Music Assistant','Presence','Account','Credits'])
  add(`settings-${h.toLowerCase().replace(/[^a-z]+/g,'-').replace(/^-|-$/g,'')}`,
    's=settings', { scrollTo: h })
add('settings-end', 's=settings', { scroll: ['#setting-screen','end'] })
add('settings-mid', 's=settings', { scroll: ['#setting-screen','mid'] })
add('settings-presence-off-text', 's=settings&v=off', { scrollTo: 'Text Size & Album Art' })
add('settings-all-off', 's=settings&v=off', { scrollTo: 'Miscellaneous' })
add('settings-all-on', 's=settings&v=allon', { scrollTo: 'Miscellaneous' })
add('settings-clock12', 's=settings&v=clock12')
add('settings-clock24', 's=settings&v=clock24')
add('settings-ma-error', 's=settings&v=ma-error', { scrollTo: 'Music Assistant' })
add('settings-ma-connecting', 's=settings&v=ma-connecting', { scrollTo: 'Music Assistant' })
add('settings-blank-fields', 's=settings&v=blank-fields', { scrollTo: 'Music Assistant' })
add('settings-presence-off-fields', 's=settings&v=off', { scrollTo: 'Presence' })
add('settings-input-focused', 's=settings', { scrollTo: 'Music Assistant', focus: '.portal-field input' })

// Banners over player backgrounds, settings button
add('banner-over-match-light', 's=player&bg=match&cover=light&banner=ma', P)
add('banner-over-spotlight', 's=player&banner=ma', P)
add('banner-offline-player', 's=player', { ...P, offline: true })
add('banner-and-settings-btn', 's=player&banner=ma&btn=1', P)

// Pressed states, finger held. Representative of every control family;
// the full enumeration is in the report.
const H = (name, q, hold, o = {}) => add(`pressed-${name}`, q, { ...o, hold })
H('authorise-primary', 's=authorise', ['.authorise__button', 0])
H('authorise-settings', 's=authorise', ['.authorise__settings', 0])
H('settings-row', 's=settings', ['.setting-container li', 2])
H('settings-close', 's=settings', ['.closeIconContainer img', 0])
H('picker-row', 's=picker', ['.picker__row', 2], P)
H('picker-group-plus', 's=picker', ['.picker__group', 0], P)
H('picker-group-on', 's=picker&v=grouped', ['.picker__group--on', 0], P)
H('picker-close', 's=picker', ['.picker__close', 0], P)
H('picker-section-toggle', 's=picker', ['.picker__section-toggle', 0], { ...P, scroll: ['.picker','end'] })
H('picker-library-link', 's=picker', ['.picker__link', 0], { ...P, scroll: ['.picker','end'] })
H('picker-volume', 's=picker', ['.picker__volume input', 0], P)
H('library-item', 's=library', ['.library__item', 1], P)
H('library-tab', 's=library', ['.library__tabs button', 0], P)
H('library-back', 's=library', ['.library__back', 0], P)
H('library-close', 's=library', ['.library__close', 0], P)
H('library-change', 's=library', ['.library__target button', 0], P)
H('library-clear-search', 's=library&v=search-empty', ['.library__empty button', 0], { ...P, type: 'zzzz' })
H('device-pill', 's=player', ['.device-pill', 0], P)
H('settings-button-player', 's=player&btn=1', ['.settings-container', 0], P)
H('settings-button-idle', 's=idle&opt=word-clock&btn=1', ['.settings-container', 0])
H('carousel-item', 's=player&overlay=recents', ['.carousel-item', 1], P)
H('liked-songs', 's=player&overlay=recents', ['.tracks-container img', 0], P)
H('pause', 's=player', ["button[aria-label='Pause']", 0], P)
H('next', 's=player', ['.nextButton', 0], P)
H('shuffle', 's=player', ["button[aria-label='Enable shuffle']", 0], P)
H('repeat', 's=player', ["button[aria-label='Enable repeat mode']", 0], P)
add('focus-visible-picker', 's=picker', { ...P, tabs: 3 })
add('focus-visible-settings', 's=settings', { tabs: 3 })

const server = spawn(process.execPath,
  [path.join(HERE,'..','..','node_modules','vite','bin','vite.js'),
   '--config','verify/qa2-screens/vite.config.ts','--port',String(PORT),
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
  let page, cdp
  const errors = []
  let shotCount = 0
  async function freshPage() {
    if (page) await page.close().catch(() => {})
    page = await browser.newPage()
    await page.setViewport({ width: 1920, height: 1280, hasTouch: true })
    cdp = await page.createCDPSession()
    page.on('error', (e) => errors.push('PAGE '+String(e)))
    page.on('pageerror', (e) => errors.push(String(e)))
  }
  await freshPage()

  for (const [name, q, o] of SHOTS) {
    if (FILTER && !name.includes(FILTER)) continue
    if (process.env.RESUME && fs.existsSync(path.join(HERE,'shots',`${name}.png`)) && metrics[name]) continue
    // Renderer died around shot 52 (backdrop blur, many navigations);
    // recycle the page regularly and persist metrics as we go.
    if (shotCount && shotCount % 8 === 0) await freshPage()
    shotCount++
    errors.length = 0
    await page.goto(`${BASE}/verify/qa2-screens/?${q}`, { waitUntil: 'networkidle0' })
    await wait(o.wait ?? 600)
    if (o.click) await page.evaluate((s) => document.querySelector(s)?.click(), o.click)
    if (o.clickN) await page.evaluate(([s,n]) => document.querySelectorAll(s)[n]?.click(), o.clickN)
    if (o.type) { await page.type('.library__search input', o.type); await wait(450) }
    if (o.offline) await page.evaluate(() => window.dispatchEvent(new Event('offline')))
    if (o.scrollTo) await page.evaluate((text) => {
      const c = document.querySelector('#setting-screen')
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
        await cdp.send('Input.dispatchTouchEvent',
          { type: 'touchStart', touchPoints: [{ x: held.x, y: held.y, id: 1 }] })
        await wait(320)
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
        'button, .setting-container li, .picker__link, .closeIconContainer img, .settings-container, .carousel-item, input')]
        .filter(vis).map((e) => { const r = e.getBoundingClientRect()
          return { c: (e.className?.toString() || e.tagName).slice(0,40),
            t: e.textContent.trim().slice(0,28), w: Math.round(r.width), h: Math.round(r.height),
            x: Math.round(r.x), y: Math.round(r.y) } })
      const truncated = [...document.querySelectorAll('*')].filter((e) =>
        e.children.length === 0 && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && vis(e))
        .slice(0, 8).map((e) => ({ c: e.className?.toString().slice(0,40),
          t: e.textContent.trim().slice(0,50), sw: e.scrollWidth, cw: e.clientWidth }))
      return {
        banner: rect('.disconnect-banner'), picker: scroll('.picker'),
        library: scroll('.library'), settings: scroll('#setting-screen'),
        settingsBtn: rect('.settings-container'), pill: rect('.device-pill'),
        clock: rect('.clock-selector-container .container, .clock-selector-container .timestamp'),
        clockText: document.querySelector('.clock-selector-container')?.textContent.trim().replace(/\s+/g,' '),
        header: rect('.picker__header, .library__header'),
        close: rect('.picker__close, .library__close, .closeIconContainer'),
        small: targets.filter((t) => t.h < 72 || t.w < 44),
        targets: targets.length, truncated,
        bodyText: document.body.innerText.slice(0, 300).replace(/\n+/g, ' | ')
      }
    })
    if (held) metrics[name].held = held
    if (errors.length) metrics[name].errors = [...errors]
    await page.screenshot({ path: path.join(HERE, 'shots', `${name}.png`) })
    if (held) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    console.log(name, errors.length ? 'ERRORS ' + errors.join('; ') : '')
    fs.writeFileSync(path.join(HERE, FILTER ? `metrics-${FILTER}.json` : 'metrics.json'),
      JSON.stringify(metrics, null, 1))
  }
  fs.writeFileSync(path.join(HERE, FILTER ? `metrics-${FILTER}.json` : 'metrics.json'),
    JSON.stringify(metrics, null, 1))
  console.log('shots', Object.keys(metrics).length)
  await browser.close()
} finally { server.kill() }
