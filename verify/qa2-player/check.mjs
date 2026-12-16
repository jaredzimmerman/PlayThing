// qa2-player matrix runner. Screenshots + measurements only; the verdicts
// come from looking at the sheets (sheets.py), not from thresholds here.
//   node verify/qa2-player/check.mjs [core|variants|sequences|all]
import { spawn } from 'node:child_process'
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const CHROMIUM = process.env.CHROMIUM_PATH ??
  '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome'
const PORT = 4207, BASE = `http://127.0.0.1:${PORT}`
const HERE = path.dirname(fileURLToPath(import.meta.url))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const mode = process.argv[2] ?? 'all'
const enc = encodeURIComponent
const reportPath = path.join(HERE, 'report.json')
const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, 'utf8')) : { cells: {} }

const BGS = ['black-oled', 'match', 'match-dark', 'contrast', 'blur', 'spotlight']
const LAYOUTS = ['none', 'small', 'medium', 'large', 'extra-large', 'text-only']
const core = []
for (const bg of BGS) for (const l of LAYOUTS) for (const c of ['shown', 'hidden'])
  core.push({ id: `core-${bg}-${l}-${c}`, q: `bg=${bg}&layout=${l}&cover=circus&controls=${c}` })

const LONG = 'A much longer title that wraps onto a second line here'          // 55
const VLONG = 'The extraordinarily long song title (feat. Someone Else) [Remastered 2026] - Extended Kitchen Mix' // 101
const ARTISTS = 'Sandhouse, The Long List Of Featured Artists, Another Name, And One More'
const variants = []
const V = (id, q) => variants.push({ id, q })
// cover sweep: every adversarial cover on Spotlight and Match
for (const c of ['dark','black','white','grey','paper','saturated','split','green','bw','flat','mono','light','midHues','fiveStar']) {
  V(`cover-${c}-spotlight`, `bg=spotlight&layout=medium&cover=${c}`)
  V(`cover-${c}-match`, `bg=match&layout=medium&cover=${c}`)
}
for (const [c, bg] of [['dark','contrast'],['dark','blur'],['dark','black-oled'],['dark','match-dark'],
  ['white','contrast'],['white','blur'],['grey','contrast'],['grey','blur'],['bw','contrast'],
  ['bw','black-oled'],['split','blur'],['light','blur'],['paper','blur'],['saturated','contrast'],
  ['green','contrast'],['dark','spotlight'],['white','spotlight']])
  V(`cover2-${c}-${bg}${bg==='spotlight'?'-none':''}`, `bg=${bg}&layout=${bg==='spotlight'?'none':'medium'}&cover=${c}`)
V('cover-wide-none', 'bg=spotlight&layout=none&cover=wide')
V('cover-wide-medium', 'bg=spotlight&layout=medium&cover=wide')
V('cover-512-none', 'bg=black-oled&layout=none&cover=small512&controls=hidden')
// text extremes
V('text-long-medium', `layout=medium&title=${enc(LONG)}&artist=${enc(ARTISTS)}`)
V('text-vlong-medium', `layout=medium&title=${enc(VLONG)}&artist=${enc(ARTISTS)}`)
V('text-vlong-xl', `layout=extra-large&title=${enc(VLONG)}&artist=${enc(ARTISTS)}`)
V('text-vlong-small', `layout=small&title=${enc(VLONG)}&artist=${enc(ARTISTS)}`)
V('text-vlong-textonly', `layout=text-only&title=${enc(VLONG)}&artist=${enc(ARTISTS)}`)
V('text-long-textonly', `layout=text-only&title=${enc(LONG)}`)
V('text-42ch', `layout=medium&title=${enc('Forty two characters exactly in this title!'.slice(0,42))}`)
V('text-43ch', `layout=medium&title=${enc('Forty two characters exactly in this title!x'.slice(0,43))}`)
V('text-oneword', `layout=medium&title=${enc('Supercalifragilisticexpialidociousnesses')}`)
V('text-cjk', `layout=medium&title=${enc('夜のドライブと長い長い長いタイトルですこれはテストです')}&artist=${enc('東京スカパラダイスオーケストラ')}`)
V('text-rtl', `layout=medium&title=${enc('أغنية طويلة جدا في الليل مع الأصدقاء')}&artist=${enc('فيروز')}`)
V('text-emoji', `layout=medium&title=${enc('Party 🎉🔥 Night ✨ (Remix)')}&artist=${enc('DJ 🎧')}`)
V('text-descenders', `layout=extra-large&title=${enc('Gypsy Geography, Young & Jumpy')}&artist=${enc('Pygmy Pony')}`)
V('text-caps', `layout=large&title=${enc('SHOUTING THE WHOLE LONG TITLE AT YOU')}`)
V('text-noartist', 'layout=medium&artist=')
V('text-single', 'layout=text-only&title=I&artist=X')
V('text-numerals', `layout=medium&title=${enc('1979')}&artist=${enc('The Smashing Pumpkins')}`)
// states
V('state-paused-medium', 'layout=medium&playing=0')
V('state-paused-none', 'layout=none&playing=0')
V('state-paused-fade', 'layout=medium&playing=0&fade=1')
V('state-boot-paused', 'layout=medium&playing=0&bootPaused=1')
V('state-shuffle-on', 'layout=medium&shuffle=1')
V('state-repeat-context', 'layout=medium&repeat=context')
V('state-repeat-track', 'layout=medium&repeat=track')
V('state-all-on-none', 'layout=none&shuffle=1&repeat=track')
V('state-progress-0', 'layout=medium&progress=0&playing=0')
V('state-progress-100', 'layout=medium&progress=1&playing=0')
V('state-progress-2pct', 'layout=none&progress=0.02&playing=0')
V('state-noprogress-none', 'layout=none&progressBar=0')
V('state-noprogress-none-hidden', 'layout=none&progressBar=0&controls=hidden')
V('state-noprogress-textonly', 'layout=text-only&progressBar=0')
V('state-noprogress-medium', 'layout=medium&progressBar=0')
V('state-missing-art-medium', 'layout=medium&art=none')
V('state-missing-art-none', 'bg=black-oled&layout=none&art=none')
V('state-missing-art-spotlight-none', 'bg=spotlight&layout=none&art=none')
V('state-broken-art', 'layout=medium&art=broken')
V('state-episode', 'layout=medium&episode=1')
V('state-disconnect-medium', 'layout=medium&disconnect=1')
V('state-disconnect-none', 'layout=none&disconnect=1&controls=hidden')
V('state-disconnect-textonly', 'layout=text-only&disconnect=1')
V('state-settings-textonly-long', `layout=text-only&settings=1&title=${enc(LONG)}`)
V('state-settings-medium', 'layout=medium&settings=1')
V('state-settings-none-shown', 'layout=none&settings=1')
V('state-animate-blur', 'bg=blur&layout=medium&animate=1')
V('state-animate-spotlight', 'bg=spotlight&layout=none&animate=1&controls=hidden')
// pill / source
V('pill-short', 'layout=medium&device=Loft')
V('pill-grouped', `layout=medium&device=${enc('Bedroom Bookshelf')}&group=6`)
V('pill-grouped-none', `layout=none&device=${enc('Bedroom Bookshelf')}&group=6`)
V('pill-verylong-medium', `layout=medium&device=${enc('A very long Spotify device name that keeps going and going')}`)
V('pill-verylong-textonly', `layout=text-only&device=${enc('A very long Spotify device name that keeps going')}`)
V('pill-spotify-iphone', `layout=medium&source=spotify&device=${enc("Jared's iPhone")}`)
V('pill-choose', 'layout=medium&device=')
// font scale approximation (rem zoom only, see main.ts)
V('font15-medium', 'layout=medium&fontscale=1.5')
V('font15-none', 'layout=none&fontscale=1.5')
V('font15-textonly', 'layout=text-only&fontscale=1.5')
V('font15-xl-long', `layout=extra-large&fontscale=1.5&title=${enc(VLONG)}`)

async function newPage(browser, q) {
  const page = await browser.newPage()
  await page.setViewport({ width: 1920, height: 1280, hasTouch: true })
  page.on('pageerror', (e) => console.log('  pageerror', String(e).slice(0, 160)))
  await page.goto(`${BASE}/verify/qa2-player/?${q}`, { waitUntil: 'load' })
  await page.waitForFunction(() => window.__transitionCount >= 1, { timeout: 15000 }).catch(() => {})
  // Settle: no enter/leave classes left, art decoded. Parallel headless
  // pages starved the compositor and shot mid-fade grey placeholders.
  await page.waitForFunction(() => !document.querySelector(
    '.fade-enter-active,.fade-leave-active,.track-fade-enter-active,.track-fade-leave-active,.background-fade-enter-active,.blur-fade-enter-active')
    && [...document.querySelectorAll('.now-playing__image img')].every(i => i.complete),
    { timeout: 20000, polling: 200 }).catch(() => console.log('  settle timeout'))
  await wait(350)
  return page
}
async function shot(page, id, note = '') {
  await page.screenshot({ path: path.join(HERE, 'shots', `${id}.png`) })
  report.cells[id] = { ...(await page.evaluate(() => window.__qa.measure())), note }
  console.log(id)
}
async function runStatic(browser, cells) {
  const queue = [...cells]
  await Promise.all([0].map(async () => {
    while (queue.length) { const c = queue.shift()
      try { const p = await newPage(browser, c.q); await shot(p, c.id, c.q); await p.close() }
      catch (e) { console.log('FAILCELL', c.id, String(e).slice(0,140)) } }
  }))
}
// trigger a track change and shoot start/mid/end against the real event
async function transition(browser, id, q, next, frames = ['start', 'mid', 'end']) {
  const page = await newPage(browser, q)
  const before = await page.evaluate(() => window.__transitionCount)
  await page.evaluate((n) => window.__qa.setTrack(n), next)
  await page.waitForFunction((b) => window.__transitionCount > b, { timeout: 8000 }, before).catch(() => {})
  if (frames.includes('start')) await shot(page, `${id}-start`)
  await wait(360); if (frames.includes('mid')) await shot(page, `${id}-mid`)
  await wait(700); if (frames.includes('end')) await shot(page, `${id}-end`)
  await page.close()
}

async function sequences(browser) {
  await transition(browser, 'trans-spotlight-medium', 'bg=spotlight&layout=medium&cover=circus&progress=0.92',
    { cover: 'fiveStar', id: 't2', progress: 0.02 })
  await transition(browser, 'trans-blur', 'bg=blur&layout=medium&cover=circus', { cover: 'teal', id: 't2' })
  await transition(browser, 'trans-match-inkflip', 'bg=match&layout=medium&cover=light', { cover: 'dark', id: 't2' })
  await transition(browser, 'trans-art-none', 'bg=spotlight&layout=none&cover=circus', { cover: 'fiveStar', id: 't2' })
  await transition(browser, 'trans-textonly', 'bg=contrast&layout=text-only&cover=circus', { cover: 'teal', id: 't2' })
  await transition(browser, 'trans-samecover', 'bg=spotlight&layout=medium&cover=circus',
    { cover: 'circus', id: 't2', title: 'Second Song, Same Album', progress: 0.01 })
  await transition(browser, 'trans-long-to-short', `bg=spotlight&layout=extra-large&cover=circus&title=${enc(VLONG)}`,
    { cover: 'teal', id: 't2', title: 'Hi' })
  await transition(browser, 'trans-to-missing', 'bg=match&layout=medium&cover=fiveStar',
    { cover: 'teal', id: 't2', title: 'No Art Track', art: 'none' }, ['mid', 'end'])
  await transition(browser, 'trans-to-broken', 'bg=spotlight&layout=medium&cover=circus',
    { cover: 'teal', id: 't2', title: 'Broken Art', art: 'broken' }, ['end'])
  await transition(browser, 'trans-contrast', 'bg=contrast&layout=medium&cover=fiveStar', { cover: 'teal', id: 't2' }, ['mid', 'end'])
  await transition(browser, 'trans-black', 'bg=black-oled&layout=medium&cover=circus', { cover: 'saturated', id: 't2' }, ['mid'])

  // two-finger cycle equivalents: same setters handleTwoFingerEnd calls
  for (const [id, q, js] of [
    ['cycle-bg-contrast-to-blur', 'bg=contrast&layout=medium&cover=circus',
      () => window.__qa.stores.settings.setBackgroundOption('blur')],
    ['cycle-bg-blur-to-spotlight', 'bg=blur&layout=medium&cover=circus',
      () => window.__qa.stores.settings.setBackgroundOption('spotlight')],
    ['cycle-bg-spotlight-to-black', 'bg=spotlight&layout=medium&cover=circus',
      () => window.__qa.stores.settings.setBackgroundOption('black-oled')],
    ['cycle-bg-match-light-to-dark', 'bg=match&layout=medium&cover=light',
      () => window.__qa.stores.settings.setBackgroundOption('match-dark')],
    ['cycle-text-xl-to-textonly', 'bg=spotlight&layout=extra-large&cover=circus',
      () => { const s = window.__qa.stores.settings; s.setTextOption('text-only'); s.manualTextOverride = 'text-only' }],
    ['cycle-text-none-to-small', 'bg=spotlight&layout=none&cover=circus',
      () => { const s = window.__qa.stores.settings; s.setTextOption('small'); s.manualTextOverride = 'small' }],
    ['cycle-text-medium-to-large', 'bg=spotlight&layout=medium&cover=circus',
      () => { const s = window.__qa.stores.settings; s.setTextOption('large'); s.manualTextOverride = 'large' }]
  ]) {
    const page = await newPage(browser, q)
    await page.evaluate(js); await wait(200); await shot(page, `${id}-mid200`)
    await wait(260); await shot(page, `${id}-mid460`)
    await wait(700); await shot(page, `${id}-end`); await page.close()
  }

  // presence tiers and morph mids (real reportTier)
  {
    const page = await newPage(browser, 'bg=spotlight&layout=medium&cover=circus&presence=1')
    await shot(page, 'presence-away')
    await page.evaluate(() => window.__qa.stores.presence.reportTier('near'))
    await wait(140); await shot(page, 'presence-away-to-near-mid140')
    await wait(180); await shot(page, 'presence-away-to-near-mid320')
    await wait(700); await shot(page, 'presence-near')
    await page.evaluate(() => window.__qa.stores.presence.reportTier('close'))
    await wait(160); await shot(page, 'presence-near-to-close-mid160')
    await wait(800); await shot(page, 'presence-close')
    await page.evaluate(() => { const s = window.__qa.stores.settings
      s.closeLingerSeconds = 1; s.awayLingerSeconds = 2
      window.__qa.stores.presence.reportTier('away') })
    await wait(1250); await shot(page, 'presence-close-downgrade-mid')
    await wait(1600); await shot(page, 'presence-back-to-away')
    await page.close()
  }
  // controls toggles
  {
    const page = await newPage(browser, 'bg=spotlight&layout=none&cover=circus&controls=hidden')
    await page.evaluate(() => { window.__qa.stores.app.hideControls = false })
    await wait(160); await shot(page, 'controls-none-in-mid160')
    await wait(180); await shot(page, 'controls-none-in-mid340')
    await wait(600)
    await page.evaluate(() => { window.__qa.stores.app.hideControls = true })
    await wait(200); await shot(page, 'controls-none-out-mid200')
    await page.close()
  }
  for (const [id, q] of [['controls-medium-hide', 'layout=medium'], ['controls-textonly-hide', 'layout=text-only']]) {
    const page = await newPage(browser, q)
    await page.evaluate(() => { window.__qa.stores.app.hideControls = true })
    await wait(120); await shot(page, `${id}-120`)
    await wait(600); await shot(page, `${id}-end`); await page.close()
  }
  // animate drift: same page 9s apart
  {
    const page = await newPage(browser, 'bg=spotlight&layout=none&cover=circus&animate=1&controls=hidden')
    await shot(page, 'animate-t0'); await wait(9000); await shot(page, 'animate-t9s'); await page.close()
  }
  // pressed (:active) every playback button, all shuffle/repeat/play states.
  // Desktop Chromium has no WebView tap-highlight square; this proves what
  // the CSS itself does on press. Release off-button so no transport fires.
  const pressSets = [
    ['press', 'layout=medium&cover=circus'],
    ['press2', 'layout=medium&cover=circus&playing=0&shuffle=1&repeat=context'],
    ['press3', 'layout=medium&cover=circus&repeat=track'],
    ['press-none', 'layout=none&cover=circus']
  ]
  for (const [prefix, q] of pressSets) {
    const page = await newPage(browser, q)
    const labels = await page.evaluate(() => [...document.querySelectorAll('.controls button')]
      .filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.getAttribute('aria-label')))
    for (const label of labels) {
      const box = await page.evaluate((l) => {
        const e = document.querySelector(`.controls button[aria-label="${l}"]`)
        const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
      }, label)
      await page.mouse.move(box.x, box.y); await page.mouse.down(); await wait(90)
      const state = await page.evaluate((l) => {
        const e = document.querySelector(`.controls button[aria-label="${l}"]`)
        const s = getComputedStyle(e), svg = getComputedStyle(e.querySelector('svg'))
        return { active: e.matches(':active'), opacity: s.opacity, transform: s.transform,
          background: s.backgroundColor, svgFill: svg.fill, outline: s.outlineStyle + ' ' + s.outlineWidth + ' ' + s.outlineColor,
          tapHighlight: s.getPropertyValue('-webkit-tap-highlight-color') }
      }, label)
      const id = `${prefix}-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`
      await shot(page, id, JSON.stringify(state))
      report.cells[id].pressed = state
      await page.mouse.move(10, 10); await page.mouse.up(); await wait(60)
    }
    await page.close()
  }
  // pill pressed + keyboard focus-visible
  {
    const page = await newPage(browser, 'layout=medium&cover=light&bg=match')
    const box = await page.evaluate(() => { const r = document.querySelector('.device-pill').getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
    await page.mouse.move(box.x, box.y); await page.mouse.down(); await wait(90)
    await shot(page, 'press-pill'); await page.mouse.move(10, 10); await page.mouse.up()
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await wait(120)
    await shot(page, 'focus-visible-light-match', await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.className))
    await page.close()
  }
}

const server = spawn('npx', ['vite', '--port', String(PORT), '--host', '127.0.0.1'],
  { stdio: 'ignore', detached: true, cwd: path.join(HERE, '..', '..') })
try {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE)).ok) break } catch { /* server not up yet */ } await wait(500) }
  const browser = await puppeteer.launch({ executablePath: CHROMIUM, headless: true, protocolTimeout: 180000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--force-color-profile=srgb'] })
  if (mode === 'retry') await runStatic(browser, [...core, ...variants].filter(c => process.argv.slice(3).includes(c.id)))
  if (mode === 'core' || mode === 'all') await runStatic(browser, core)
  if (mode === 'variants' || mode === 'all') await runStatic(browser, variants)
  if (mode === 'sequences' || mode === 'all') await sequences(browser)
  await browser.close()
} finally {
  writeFileSync(reportPath, JSON.stringify(report, null, 1))
  try { process.kill(-server.pid) } catch { /* server already gone */ }
}
console.log('cells in report:', Object.keys(report.cells).length)
