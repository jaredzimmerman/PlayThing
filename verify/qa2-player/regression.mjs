// qa2-player fix regressions (Dec 15, 2026). Real thresholds for the
// defects the matrix in check.mjs found, on the same real HomeView
// harness. Screenshots for the key before/after stitches land in
// fix-shots/. Usage: node verify/qa2-player/regression.mjs
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const CHROMIUM =
  process.env.CHROMIUM_PATH ??
  '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome'
const PORT = 4223
const BASE = `http://127.0.0.1:${PORT}`
const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(HERE, '..', '..')
mkdirSync(path.join(HERE, 'fix-shots'), { recursive: true })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const enc = encodeURIComponent

let passed = 0
const failures = []
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`)
  if (ok) passed++
  else failures.push(name)
}

// WCAG maths, same definitions as colors.ts
const lum = (c) => {
  const ch = (v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2])
}
const cr = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const rendered = (fg, bg, o) => cr(fg.map((v, i) => v * o + bg[i] * (1 - o)), bg)
const rgb = (s) => (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
const darken = (c, a) => c.map((v) => Math.round(v * (1 - a)))
const overlaps = (a, b) =>
  a && b && a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom

const LONG = 'The extraordinarily long song title (feat. Someone Else) [Remastered 2026] - Extended Kitchen Mix'
const ARTISTS = 'Sandhouse, The Long List Of Featured Artists, Another Name, And One More'

const server = spawn(
  process.execPath,
  [
    path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'),
    '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'
  ],
  { stdio: 'ignore', cwd: ROOT }
)

try {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(BASE)).ok) break
    } catch { /* not up yet */ }
    await wait(500)
  }
  const browser = await puppeteer.launch({
    executablePath: CHROMIUM,
    headless: true,
    protocolTimeout: 600000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--force-color-profile=srgb']
  })

  async function newPage(q) {
    const page = await browser.newPage()
    await page.setViewport({ width: 1920, height: 1280, hasTouch: true })
    page.on('pageerror', (e) => console.log('  pageerror', String(e).slice(0, 160)))
    await page.goto(`${BASE}/verify/qa2-player/?${q}`, { waitUntil: 'load' })
    await page.waitForFunction(() => window.__qa, { timeout: 90000 })
    await page.waitForFunction(() => window.__transitionCount >= 1, { timeout: 60000 }).catch(() => {})
    await page
      .waitForFunction(
        () =>
          !document.querySelector(
            '.fade-enter-active,.fade-leave-active,.track-fade-enter-active,.track-fade-leave-active,.background-fade-enter-active,.blur-fade-enter-active'
          ) && [...document.querySelectorAll('.now-playing__image img')].every((i) => i.complete),
        { timeout: 90000, polling: 200 }
      )
      .catch(() => console.log('  settle timeout'))
    await wait(400)
    return page
  }
  const measure = (page) => page.evaluate(() => window.__qa.measure())
  const shot = (page, id) => page.screenshot({ path: path.join(HERE, 'fix-shots', `${id}.png`) })
  async function pixels(page, points) {
    const data = await page.screenshot({ encoding: 'base64' })
    return page.evaluate(
      async (b64, pts) => {
        const img = new Image()
        await new Promise((r) => { img.onload = r; img.src = `data:image/png;base64,${b64}` })
        const c = document.createElement('canvas')
        c.width = img.width; c.height = img.height
        const ctx = c.getContext('2d')
        ctx.drawImage(img, 0, 0)
        return pts.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3))
      },
      data, points
    )
  }
  async function press(page, selector) {
    const box = await page.evaluate((s) => {
      const r = document.querySelector(s).getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }, selector)
    await page.mouse.move(box.x, box.y)
    await page.mouse.down()
    await wait(400)
    const state = await page.evaluate((s) => {
      const e = document.querySelector(s)
      const st = getComputedStyle(e)
      return {
        active: e.matches(':active'), opacity: Number(st.opacity), transform: st.transform,
        background: st.backgroundColor,
        tap: st.getPropertyValue('-webkit-tap-highlight-color')
      }
    }, selector)
    return state
  }
  const release = async (page) => { await page.mouse.move(10, 10); await page.mouse.up(); await wait(80) }
  const scaleOf = (t) => Number(t.match(/matrix\(([\d.]+)/)?.[1] ?? 1)
  // Headless Chromium starts animation clocks late and unevenly, so
  // wall-clock sampling caught morphs at frame zero. Seek the real
  // CSS and WAAPI animations to a named point on their own clocks
  // instead; the thresholds still measure rendered geometry.
  async function seekAnimations(page, ms, pre = 180) {
    await wait(pre)
    await page.waitForFunction(() => document.getAnimations().length > 0, { timeout: 5000 })
    await page.evaluate((t) => {
      for (const a of document.getAnimations()) {
        try { a.pause(); a.currentTime = t } catch { /* infinite or finished */ }
      }
    }, ms)
    await wait(60)
  }
  async function finishAnimations(page) {
    await page.evaluate(() => {
      for (const a of document.getAnimations()) {
        try { if (a.effect?.getTiming().iterations !== Infinity) a.finish() } catch { /* already done */ }
      }
    })
    await wait(120)
  }

  // 1. Tap highlight off, themed pressed state on every button and pill
  {
    const page = await newPage('layout=medium&cover=circus')
    const labels = await page.evaluate(() =>
      [...document.querySelectorAll('.controls button')]
        .filter((e) => getComputedStyle(e).display !== 'none')
        .map((e) => e.getAttribute('aria-label'))
    )
    for (const label of labels) {
      const s = await press(page, `.controls button[aria-label="${label}"]`)
      check(
        `pressed ${label}`,
        s.active && s.opacity === 1 && Math.abs(scaleOf(s.transform) - 0.94) < 0.005 &&
          s.background !== 'rgba(0, 0, 0, 0)' && s.tap === 'rgba(0, 0, 0, 0)',
        `${s.transform} ${s.background} tap=${s.tap}`
      )
      if (label === 'Pause') await shot(page, 'pressed-pause')
      await release(page)
    }
    const pill = await press(page, '.device-pill')
    check('pressed pill', pill.active && Math.abs(scaleOf(pill.transform) - 0.94) < 0.005 &&
      pill.tap === 'rgba(0, 0, 0, 0)', `${pill.transform} ${pill.background}`)
    await shot(page, 'pressed-pill')
    await release(page)
    const off = await measure(page)
    const byLabel = Object.fromEntries(off.buttons.map((b) => [b.label, b.opacity]))
    check('off glyph opacity 0.8, back/next 0.88',
      byLabel['Enable shuffle'] === 0.8 && byLabel['Enable repeat mode'] === 0.8 &&
        byLabel['Previous track'] === 0.88, JSON.stringify(byLabel))
    await page.close()
  }
  {
    const page = await newPage('layout=medium&cover=light&bg=match')
    let focus = null
    for (let i = 0; i < 14 && !focus; i++) {
      await page.keyboard.press('Tab')
      await wait(60)
      focus = await page.evaluate(() => {
        const e = document.activeElement
        if (!e?.closest('.controls')) return null
        const s = getComputedStyle(e)
        return { label: e.getAttribute('aria-label'), outline: `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}`,
          ink: getComputedStyle(document.documentElement).getPropertyValue('--player-text-color').trim() }
      })
    }
    check('focus ring in page ink on light Match',
      !!focus && focus.outline.startsWith('3px solid') && rgb(focus.outline.match(/rgb\([^)]+\)/)[0]).join() === rgb(focus.ink).join(),
      JSON.stringify(focus))
    await page.close()
  }

  // 2. Missing and broken art: neutral palette, glyph tile
  for (const [id, q] of [
    ['missing spotlight', 'layout=medium&art=none'],
    ['missing match', 'layout=medium&bg=match&art=none'],
    ['broken', 'layout=medium&art=broken']
  ]) {
    const page = await newPage(q)
    const m = await measure(page)
    const glyph = await page.evaluate(() => !!document.querySelector('.now-playing__image-placeholder svg'))
    check(`${id} neutral with glyph`,
      glyph && m.colors.controls === 'rgb(214,214,214)' && m.colors.primary === 'rgb(23,23,23)' &&
        m.colors.text === 'rgb(255,255,255)' && m.artImgs.length === 0,
      JSON.stringify(m.colors))
    if (id === 'missing spotlight') await shot(page, 'missing-art')
    await page.close()
  }
  {
    const page = await newPage('bg=match&layout=medium&cover=fiveStar')
    const before = await page.evaluate(() => window.__transitionCount)
    await page.evaluate(() => window.__qa.setTrack({ id: 't2', title: 'No Art Track', art: 'none' }))
    await page.waitForFunction((b) => window.__transitionCount > b, { timeout: 8000 }, before)
    await wait(1200)
    const m = await measure(page)
    check('transition to missing drops old colours',
      m.colors.primary === 'rgb(23,23,23)' && m.colors.controls === 'rgb(214,214,214)',
      JSON.stringify(m.colors))
    await page.close()
  }

  // 3. Measured fitting
  for (const [id, q, shotId] of [
    ['vlong medium', `layout=medium&title=${enc(LONG)}&artist=${enc(ARTISTS)}`, null],
    ['vlong xl', `layout=extra-large&title=${enc(LONG)}&artist=${enc(ARTISTS)}`, 'long-text'],
    ['vlong textonly', `layout=text-only&title=${enc(LONG)}&artist=${enc(ARTISTS)}`, 'long-textonly'],
    ['42ch', `layout=medium&title=${enc('Forty two characters exactly in this title!'.slice(0, 42))}`, null],
    ['caps', `layout=large&title=${enc('SHOUTING THE WHOLE LONG TITLE AT YOU')}`, null],
    ['cjk', `layout=medium&title=${enc('夜のドライブと長い長い長いタイトルですこれはテストです')}&artist=${enc('東京スカパラダイスオーケストラ')}`, null],
    ['oneword', `layout=medium&title=${enc('Supercalifragilisticexpialidociousnesses')}`, null]
  ]) {
    const page = await newPage(q)
    const m = await measure(page)
    const t = parseFloat(m.track.fontSize)
    const a = parseFloat(m.artists.fontSize)
    check(`${id} fits, artist subordinate`,
      m.trackClipped.scrollH <= m.trackClipped.clientH + 4 &&
        m.artistClipped.scrollH <= m.artistClipped.clientH + 4 && a <= t * 0.73,
      `title ${t}px ${m.trackClipped.scrollH}/${m.trackClipped.clientH} artist ${a}px ${m.artistClipped.scrollH}/${m.artistClipped.clientH}`)
    if (id === 'vlong textonly')
      check('text-only long title stays large', t >= 88, `${t}px`)
    if (shotId) await shot(page, shotId)
    await page.close()
  }

  // 4/5. Rendered contrast, ink system, proportion guard, adaptive scrim
  const coverCells = [
    ['match green', 'bg=match&layout=medium&cover=green', 'match'],
    ['match flat', 'bg=match&layout=medium&cover=flat', 'match'],
    ['match light', 'bg=match&layout=medium&cover=light', 'match'],
    ['match paper', 'bg=match&layout=medium&cover=paper', 'match'],
    ['match fiveStar', 'bg=match&layout=medium&cover=fiveStar', 'match'],
    ['match saturated', 'bg=match&layout=medium&cover=saturated', 'match'],
    ['match-dark white', 'bg=match-dark&layout=medium&cover=white', 'match-dark'],
    ['contrast circus', 'bg=contrast&layout=medium&cover=circus', 'contrast'],
    ['contrast fiveStar', 'bg=contrast&layout=medium&cover=fiveStar', 'contrast'],
    ['spotlight dark', 'bg=spotlight&layout=medium&cover=dark', 'black'],
    ['black dark', 'bg=black-oled&layout=medium&cover=dark', 'black']
  ]
  for (const [id, q, kind] of coverCells) {
    const page = await newPage(q)
    const m = await measure(page)
    const bg = rgb(m.colors.primary)
    const ink = rgb(m.colors.text)
    const ctl = rgb(m.colors.controls)
    const grounds =
      kind === 'match' ? [bg, darken(bg, 0.2)]
      : kind === 'match-dark' ? [darken(bg, 0.4), darken(bg, 0.6)]
      : kind === 'contrast' ? [bg] : [[0, 0, 0]]
    const worst = (fn) => Math.min(...grounds.map(fn))
    const artist = worst((g) => rendered(ink, g, 0.88))
    const off = worst((g) => rendered(ctl, g, 0.8))
    const full = worst((g) => cr(ctl, g))
    const inkSide = grounds.every((g) => (lum(ink) > 0.5 ? lum(ctl) > lum(g) : lum(ctl) < lum(g)))
    check(`${id} rendered contrast and ink`,
      artist >= 2.95 && off >= 2.85 && full >= 3.1 && inkSide,
      `bg=${bg} ink=${ink} ctl=${ctl} artist=${artist.toFixed(2)} off=${off.toFixed(2)} full=${full.toFixed(2)}`)
    if (id === 'match paper')
      check('tiny red accent is not the Match page', bg.every((v) => v > 200), `primary=${bg}`)
    if (id === 'match green') await shot(page, 'match-green')
    await page.close()
  }
  for (const [id, cover, bright, shotId] of [
    ['blur white', 'white', [255, 255, 255], 'blur-white'],
    ['blur split', 'split', [255, 248, 210], 'blur-split'],
    ['blur light', 'light', [245, 230, 150], null]
  ]) {
    const page = await newPage(`bg=blur&layout=medium&cover=${cover}`)
    const m = await measure(page)
    const scrim = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement)
      return [parseFloat(s.getPropertyValue('--blur-scrim-top')), parseFloat(s.getPropertyValue('--blur-scrim-bottom'))]
    })
    const ground = darken(bright, scrim[0])
    const ctl = rgb(m.colors.controls)
    check(`${id} adaptive scrim legible`,
      scrim[0] > 0.4 && cr([255, 255, 255], ground) >= 4.0 &&
        rendered([255, 255, 255], ground, 0.88) >= 3.3 && rendered(ctl, ground, 0.8) >= 2.8,
      `scrim=${scrim} ground=${ground} white=${cr([255, 255, 255], ground).toFixed(2)} ctl=${ctl} off=${rendered(ctl, ground, 0.8).toFixed(2)}`)
    if (shotId) await shot(page, shotId)
    await page.close()
  }

  // 6/7/13/15. Episode art, non-square, pill cap, progress zero
  {
    const page = await newPage('layout=medium&episode=1')
    const m = await measure(page)
    const src = await page.evaluate(() => document.querySelector('.now-playing__image img')?.getAttribute('src') ?? '')
    check('podcast episode art', m.artImgs.length === 1 && src.includes('cover-circus'), src)
    await page.close()
  }
  {
    const page = await newPage('layout=medium&cover=wide')
    const fit = await page.evaluate(() => {
      const e = document.querySelector('.now-playing__image img')
      const r = e.getBoundingClientRect()
      return { fit: getComputedStyle(e).objectFit, w: r.width, h: r.height }
    })
    check('non-square crops, never stretches', fit.fit === 'cover' && Math.abs(fit.w - fit.h) < 1, JSON.stringify(fit))
    await page.close()
  }
  {
    const page = await newPage(`layout=medium&settings=1&device=${enc('A very long Spotify device name that keeps going and going')}`)
    const m = await measure(page)
    check('regular pill ends at art edge, baseline with Settings',
      m.pill.right <= m.art.right + 2 && Math.abs(m.pill.bottom - m.settingsBtn.bottom) < 1.5,
      `pill right=${m.pill.right} art=${m.art.right} bottoms=${m.pill.bottom}/${m.settingsBtn.bottom}`)
    await page.close()
  }
  {
    const page = await newPage('layout=medium&progress=0&playing=0')
    await page.evaluate(() => { window.__qa.setTrack({ progress: 0, playing: false }); window.__qa.stores.spotify.resetProgress() })
    await wait(300)
    const m = await measure(page)
    check('progress 0 paints no fill', m.progressFill.w === 0, `${m.progressFill.w}px`)
    await page.close()
  }

  // 9. Spotlight spill and text-only glow, in pixels
  {
    const page = await newPage('bg=spotlight&layout=medium&cover=circus&controls=hidden')
    const [gutter, textSide, edge] = await pixels(page, [[908, 640], [1000, 640], [1915, 640]])
    check('regular glow spills to the side gutter, not the text',
      Math.max(...gutter) >= 8 && Math.max(...edge) <= 4,
      `gutter=${gutter} text=${textSide} edge=${edge}`)
    await shot(page, 'spotlight-regular')
    await page.close()
  }
  {
    const page = await newPage('bg=spotlight&layout=text-only&cover=white&controls=hidden')
    const pts = await pixels(page, [[730, 665], [1150, 665], [1915, 665], [5, 665]])
    check('text-only glow wider, bounded, black margins',
      Math.max(...pts[1]) >= 6 && Math.max(...pts[0]) <= 130 &&
        Math.max(...pts[2]) <= 4 && Math.max(...pts[3]) <= 4,
      JSON.stringify(pts))
    await shot(page, 'spotlight-textonly')
    await page.close()
  }

  // 10. Disconnect banner never covers art or title
  for (const layout of ['medium', 'none', 'text-only']) {
    const page = await newPage(`layout=${layout}&disconnect=1`)
    const m = await measure(page)
    check(`banner clear in ${layout}`,
      !!m.banner && !overlaps(m.banner, m.art) && !overlaps(m.banner, m.track),
      `banner=${JSON.stringify(m.banner && [m.banner.x, m.banner.y, m.banner.right, m.banner.bottom])}`)
    await shot(page, `banner-${layout}`)
    await page.close()
  }

  // 14. Settings in text-only shifts nothing
  {
    const page = await newPage('layout=text-only')
    const a = await measure(page)
    await page.evaluate(() => { window.__qa.stores.app.showSettingButton = true })
    await wait(650)
    const b = await measure(page)
    check('settings text-only no legacy shift',
      a.controls.y === b.controls.y && a.progress.y === b.progress.y && b.progress.opacity === 1,
      `controls ${a.controls.y}->${b.controls.y} progress ${a.progress.y}->${b.progress.y}`)
    await page.close()
  }

  // 8/11. Motion: presence, controls hide, text-only cycle, track text, paused fade
  {
    const page = await newPage('bg=spotlight&layout=medium&cover=circus&presence=1')
    await page.evaluate(() => window.__qa.stores.presence.reportTier('near'))
    await seekAnimations(page, 180)
    const mid = await page.evaluate(() => ({
      progressW: document.querySelector('.progress-container').getBoundingClientRect().width,
      artW: document.querySelector('.now-playing__image img').getBoundingClientRect().width
    }))
    await finishAnimations(page)
    const near = await measure(page)
    check('progress rides the FLIP',
      mid.progressW > near.progress.w + 8 && mid.progressW < 1030 && mid.artW > near.art.w + 8,
      `mid progress=${mid.progressW.toFixed(0)} final=${near.progress.w} mid art=${mid.artW.toFixed(0)}`)
    await page.evaluate(() => window.__qa.stores.presence.reportTier('close'))
    await seekAnimations(page, 180)
    const close = await page.evaluate(() => ({
      details: Number(getComputedStyle(document.querySelector('.now-playing__details')).opacity),
      titleY: document.querySelector('.now-playing__track').getBoundingClientRect().y,
      controlsH: document.querySelector('.now-playing__controls').getBoundingClientRect().height
    }))
    check('near to close: no text blink, controls easing in',
      close.details >= 0.98 && close.controlsH > 4 && close.controlsH < 124,
      JSON.stringify(close))
    await shot(page, 'presence-close-mid')
    await page.close()
  }
  {
    const page = await newPage('layout=medium')
    const start = await measure(page)
    await page.evaluate(() => { window.__qa.stores.app.hideControls = true })
    await seekAnimations(page, 180)
    const mid = await page.evaluate(() => ({
      h: document.querySelector('.now-playing__controls').getBoundingClientRect().height,
      y: document.querySelector('.now-playing__track').getBoundingClientRect().y
    }))
    await finishAnimations(page)
    const end = await measure(page)
    check('regular controls hide without a snap',
      mid.h > 2 && mid.h < 118 && mid.y > start.track.y + 2 && mid.y < end.track.y - 2,
      `h=${mid.h.toFixed(0)} title ${start.track.y} -> ${mid.y.toFixed(0)} -> ${end.track.y}`)
    await page.close()
  }
  {
    const page = await newPage('bg=spotlight&layout=extra-large&cover=circus')
    await page.evaluate(() => window.__qa.cycleText('text-only'))
    await seekAnimations(page, 220)
    const mid = await page.evaluate(() => {
      const clone = document.querySelector('[data-morph-clone]')
      const player = document.querySelector('.now-playing:not([data-morph-clone])')
      return {
        clone: clone ? Number(getComputedStyle(clone).opacity) : null,
        player: Number(getComputedStyle(player).opacity),
        textOnly: !!document.querySelector('.top-details')
      }
    })
    check('text-only cycle crossfades',
      mid.textOnly && mid.clone !== null && mid.clone < 0.98 && mid.player > 0.05 && mid.player < 0.99,
      JSON.stringify(mid))
    await finishAnimations(page)
    const gone = await page.waitForFunction(() => !document.querySelector('[data-morph-clone]'), { timeout: 5000 }).then(() => true).catch(() => false)
    check('crossfade clone cleaned up', gone)
    await page.close()
  }
  {
    const page = await newPage('bg=spotlight&layout=medium&cover=circus')
    const before = await page.evaluate(() => window.__transitionCount)
    await page.evaluate(() => window.__qa.setTrack({ cover: 'teal', id: 't2' }))
    await page.waitForFunction((b) => window.__transitionCount > b, { timeout: 8000 }, before)
    await page.waitForFunction(() => document.querySelectorAll('.track-text__layer').length > 1, { timeout: 5000 })
    await seekAnimations(page, 330, 0)
    const layers = await page.evaluate(() =>
      [...document.querySelectorAll('.track-text__layer')].map((e) => ({
        text: e.textContent.trim().slice(0, 12), opacity: Number(getComputedStyle(e).opacity)
      }))
    )
    const oldLayer = layers.find((l) => l.text.includes('Circus'))
    const newLayer = layers.find((l) => l.text.includes('Lagoon'))
    check('old track text fades earlier',
      !!newLayer && newLayer.opacity > 0.25 && (!oldLayer || oldLayer.opacity < newLayer.opacity),
      JSON.stringify(layers))
    await page.close()
  }
  {
    const page = await newPage('layout=medium&playing=0')
    await page.evaluate(() => { window.__qa.stores.app.fadePlayer = true })
    await seekAnimations(page, 300)
    const mid = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.player')).opacity))
    await finishAnimations(page)
    const end = await page.evaluate(() => Number(getComputedStyle(document.querySelector('.player')).opacity))
    check('paused fade eases', mid > 0.54 && mid < 0.98 && Math.abs(end - 0.5) < 0.01, `mid=${mid} end=${end}`)
    await page.close()
  }

  // 12 + font scale, in source (no live MA or Portal in this harness)
  const ma = readFileSync(path.join(ROOT, 'src/stores/musicAssistant.ts'), 'utf8')
  check('MA now playing art at 1024',
    ma.includes('imageUrl(item, 1024)') && ma.includes('imageUrl(media, 1024)') && ma.includes('size=${size}'))
  const wrapper = readFileSync(
    path.join(ROOT, '..', 'wrapper/app/src/main/java/com/indigo/playthingportal/MainActivity.java'), 'utf8'
  )
  check('wrapper pins text zoom', wrapper.includes('setTextZoom(100)'))

  await browser.close()
} finally {
  server.kill()
}

console.log(`\n${passed} passed, ${failures.length} failed`)
if (failures.length) {
  console.log('failed:', failures.join('; '))
  process.exit(1)
}
