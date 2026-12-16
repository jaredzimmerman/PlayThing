// UI audit matrix (Dec 15, 2026): every background theme in the text and
// art-only layouts at the Portal CSS viewport (1920x1280), plus text-only,
// long text, same-tone and light covers, idle Word Clock, and Recents.
// Screenshots and a JSON measurement file land beside this script.
//
// Usage:
//   node verify/audit-ui/check.mjs --label before --soft
//   node verify/audit-ui/check.mjs --label after
// --soft reports failures without exiting nonzero, for the before pass.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const CHROMIUM =
  process.env.CHROMIUM_PATH ??
  '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome'
const PORT = 4201
const BASE = `http://127.0.0.1:${PORT}`
const HERE = path.dirname(fileURLToPath(import.meta.url))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const label = process.argv.includes('--label')
  ? process.argv[process.argv.indexOf('--label') + 1]
  : 'after'
const soft = process.argv.includes('--soft')

const failures = []
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`)
  if (!ok) failures.push(name)
}

function rgb(value) {
  const m = String(value).match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  const hex = String(value).match(/#([0-9a-f]{6})/i)
  return hex ? [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)) : null
}
function luminance([r, g, b]) {
  const c = (v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b)
}
const contrastVsWhite = (c) => (c ? +(1.05 / (luminance(c) + 0.05)).toFixed(2) : null)
const contrastVsBlack = (c) => (c ? +((luminance(c) + 0.05) / 0.05).toFixed(2) : null)
function overlaps(a, b) {
  if (!a || !b) return false
  return a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom
}
const inside = (r) =>
  !r || (r.x >= -0.5 && r.y >= -0.5 && r.right <= 1920.5 && r.bottom <= 1280.5)
const visible = (r) => r && r.opacity > 0.9 && r.display !== 'none' && r.w > 0

const THEMES = ['spotlight', 'blur', 'match', 'match-dark', 'contrast', 'black-oled']
const cells = []
for (const bg of THEMES) {
  cells.push({ id: `${bg}-text`, q: `bg=${bg}&layout=medium&cover=circus` })
  cells.push({ id: `${bg}-art`, q: `bg=${bg}&layout=none&cover=circus` })
}
cells.push(
  { id: 'spotlight-text-only', q: 'bg=spotlight&layout=text-only&cover=circus' },
  { id: 'spotlight-text-only-long', q: 'bg=spotlight&layout=text-only&cover=circus&long=1' },
  { id: 'spotlight-xl-long', q: 'bg=spotlight&layout=extra-large&cover=circus&long=1' },
  { id: 'spotlight-small', q: 'bg=spotlight&layout=small&cover=circus' },
  { id: 'spotlight-five-star', q: 'bg=spotlight&layout=medium&cover=fiveStar' },
  { id: 'spotlight-mid-hues', q: 'bg=spotlight&layout=medium&cover=midHues' },
  { id: 'spotlight-mono-shades', q: 'bg=spotlight&layout=medium&cover=monoShades' },
  { id: 'spotlight-flat', q: 'bg=spotlight&layout=medium&cover=flat' },
  { id: 'contrast-five-star', q: 'bg=contrast&layout=medium&cover=fiveStar' },
  { id: 'contrast-mid-hues', q: 'bg=contrast&layout=medium&cover=midHues' },
  { id: 'contrast-flat', q: 'bg=contrast&layout=medium&cover=flat' },
  { id: 'match-light', q: 'bg=match&layout=medium&cover=light' },
  { id: 'match-dark-light', q: 'bg=match-dark&layout=medium&cover=light' },
  { id: 'blur-light', q: 'bg=blur&layout=medium&cover=light' },
  { id: 'contrast-light', q: 'bg=contrast&layout=medium&cover=light' },
  { id: 'black-light', q: 'bg=black-oled&layout=medium&cover=light' },
  { id: 'art-hidden', q: 'bg=spotlight&layout=none&cover=circus&controls=hidden' },
  {
    id: 'art-settings',
    q: 'bg=spotlight&layout=none&cover=circus&controls=hidden&settings=1'
  },
  {
    id: 'art-long-device',
    q: `bg=spotlight&layout=none&cover=circus&device=${encodeURIComponent('Bedroom Bookshelf +6')}`
  },
  {
    id: 'art-very-long-device',
    q: `bg=spotlight&layout=none&cover=circus&device=${encodeURIComponent('A very long Spotify device name that keeps going +6')}`
  },
  { id: 'text-hidden', q: 'bg=spotlight&layout=medium&cover=circus&controls=hidden' },
  { id: 'idle-word-clock', q: 'idle=word-clock', idle: true },
  { id: 'idle-word-clock-settings', q: 'idle=word-clock&settings=1', idle: true },
  { id: 'idle-recents', q: 'idle=recents', idle: true },
  { id: 'recents-overlay', q: 'bg=spotlight&layout=medium&cover=circus&recents=1' },
  { id: 'idle-clock-12', q: 'idle=regular-clock-12', idle: true },
  { id: 'idle-clock-24', q: 'idle=regular-clock-24', idle: true },
  { id: 'idle-blank', q: 'idle=blank', idle: true },
  { id: 'spotlight-large', q: 'bg=spotlight&layout=large&cover=circus' },
  { id: 'spotlight-xl', q: 'bg=spotlight&layout=extra-large&cover=circus' },
  { id: 'art-light', q: 'bg=spotlight&layout=none&cover=light' },
  { id: 'art-mono', q: 'bg=spotlight&layout=none&cover=monoShades' },
  { id: 'art-flat', q: 'bg=spotlight&layout=none&cover=flat' },
  { id: 'match-art-light', q: 'bg=match&layout=none&cover=light' },
  { id: 'contrast-art', q: 'bg=contrast&layout=none&cover=fiveStar' }
)

// Border and edge-band brightness from the actual screenshot. Spotlight
// glow must stop inside the frame; Blur is a full-bleed blurred cover by
// design and is reported, not held to the edge rule.
async function edgePixels(page, buffer) {
  return page.evaluate(async (b64) => {
    const img = new Image()
    await new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = reject
      img.src = `data:image/png;base64,${b64}`
    })
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, img.width, img.height).data
    const at = (x, y) => {
      const i = (y * img.width + x) * 4
      return Math.max(data[i], data[i + 1], data[i + 2])
    }
    let border = 0
    let band24 = 0
    for (let x = 0; x < img.width; x++) {
      border = Math.max(border, at(x, 0), at(x, img.height - 1))
      for (let d = 0; d < 24; d++) band24 = Math.max(band24, at(x, d), at(x, img.height - 1 - d))
    }
    for (let y = 0; y < img.height; y++) {
      border = Math.max(border, at(0, y), at(img.width - 1, y))
      for (let d = 0; d < 24; d++) band24 = Math.max(band24, at(d, y), at(img.width - 1 - d, y))
    }
    return { borderMax: border, band24Max: band24 }
  }, buffer.toString('base64'))
}

const server = spawn('npx', ['vite', '--port', String(PORT), '--host', '127.0.0.1'], {
  stdio: 'ignore',
  detached: true,
  cwd: path.join(HERE, '..', '..')
})
const report = { label, cells: {}, palettes: {} }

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

  for (const cell of cells) {
    const page = await browser.newPage()
    await page.setViewport({ width: 1920, height: 1280 })
    const errors = []
    page.on('pageerror', (err) => errors.push(String(err)))
    const logs = []
    page.on('console', (msg) => {
      if (msg.text().startsWith('PlayThing blobs primary')) logs.push(msg.text())
    })
    await page.goto(`${BASE}/verify/audit-ui/?${cell.q}`, { waitUntil: 'networkidle0' })
    if (!cell.idle) await page.waitForFunction(() => window.__transitionCount >= 1)
    await wait(cell.idle ? 700 : 1400)
    const m = await page.evaluate(() => window.__measure())
    const shot = await page.screenshot({ path: path.join(HERE, `${label}-${cell.id}.png`) })
    m.edge = await edgePixels(page, shot)
    m.errors = errors
    m.blobLogs = logs
    m.contrast = {
      primaryVsWhite: contrastVsWhite(rgb(m.colors.primary)),
      controlsVsBlack: contrastVsBlack(rgb(m.colors.controls)),
      progressVsBlack: contrastVsBlack(rgb(m.colors.progress))
    }
    report.cells[cell.id] = m
    if (cell.id === 'spotlight-text') {
      const covers = await page.evaluate(() => window.__covers)
      for (const [key, c] of Object.entries(covers)) {
        report.palettes[key] = await page.evaluate((u) => window.__palette(u), c.art)
      }
    }
    console.log(
      `${cell.id}: colors=${JSON.stringify(m.colors)} edge=${JSON.stringify(m.edge)} ` +
        `art=${JSON.stringify(m.art)} pill=${JSON.stringify(m.pill)}`
    )
    await page.close()
  }
  await browser.close()
} finally {
  // npx is a wrapper; kill the group or vite outlives the check.
  try { process.kill(-server.pid) } catch { server.kill() }
}

const C = report.cells
for (const [id, m] of Object.entries(C)) {
  check(`${id}: no page errors`, m.errors.length === 0, m.errors.join('; '))
  // Hidden art-only controls fade below the stack by design, so only
  // a shown row has to be inside the frame.
  check(`${id}: art, progress, controls inside`, inside(m.art) && inside(m.progress) && (m.hideControls || m.buttons.every(inside)))
  if (!m.hideControls && m.buttons.length && !id.startsWith('recents')) {
    // Inside the frame is not enough: an 8px bottom margin passed the
    // old audit and Jared had to flag the tight row himself.
    const bottom = Math.max(...m.buttons.map((b) => b.bottom))
    check(`${id}: controls at least 40px from bottom`, bottom <= 1240, `bottom ${bottom}`)
    const controls = rgb(m.colors.controls)
    check(
      `${id}: controls cover coloured, never plain white or black`,
      controls && !controls.every((v) => v === 255) && !controls.every((v) => v === 0),
      m.colors.controls
    )
  }
  if (visible(m.pill) && !id.startsWith('recents')) {
    check(
      `${id}: pill clears buttons, progress, art`,
      !m.buttons.some((b) => overlaps(m.pill, b)) &&
        !overlaps(m.pill, m.progress) &&
        !overlaps(m.pill, m.art),
      `pill ${JSON.stringify(m.pill)} progress ${JSON.stringify(m.progress)} buttons ${JSON.stringify(m.buttons)}`
    )
  }
  if (id.startsWith('spotlight') || id.startsWith('art-') || id === 'text-hidden') {
    check(`${id}: Spotlight border black`, m.edge.borderMax <= 8, JSON.stringify(m.edge))
  }
}

// Layout geometry Jared already settled; the audit must not move it.
const art = C['spotlight-art']
check('art-only shown: cover 1024, stack margins balanced', Math.abs(art.art.w - 1024) < 1 && Math.abs(art.art.x + art.art.w / 2 - 960) < 0.6 && Math.abs(art.art.y - (1280 - art.controls.bottom)) <= 4 && art.controls.y - art.progress.bottom >= 20, JSON.stringify({ art: art.art, progress: art.progress, controls: art.controls }))
check('art-only hidden: cover back on screen center, same size', Math.abs(C['art-hidden'].art.w - art.art.w) < 0.6 && Math.abs(C['art-hidden'].art.y + C['art-hidden'].art.h / 2 - 640) < 0.6, JSON.stringify(C['art-hidden'].art))
check('art-only hidden: pill hidden', C['art-hidden'].pill.opacity === 0)
check('text hidden: pill hidden', C['text-hidden'].pill.opacity === 0)
const text = C['spotlight-text']
check('text: cover 819.2', Math.abs(text.art.w - 819.2) < 1, JSON.stringify(text.art))
check('text: green dot left-aligned with art', Math.abs(text.pillDot.x - text.art.x) <= 0.6, `dot ${text.pillDot.x} art ${text.art.x}`)
check('text: controls clear of art and pill', !text.buttons.some((b) => overlaps(b, text.art) || overlaps(b, text.pill)))
check('xl long: text and controls inside, no overlap', inside(C['spotlight-xl-long'].details) && !C['spotlight-xl-long'].buttons.some((b) => overlaps(b, C['spotlight-xl-long'].track)))
check('idle Word Clock: pill hidden, clock inside', C['idle-word-clock'].pill.opacity === 0 && inside(C['idle-word-clock'].clock), C['idle-word-clock'].clockText)
check('idle Recents: pill hidden', C['idle-recents'].pill.opacity === 0)

// Colour: two distinct cover tones, never an invented complement.
for (const id of ['spotlight-five-star', 'spotlight-text', 'spotlight-mid-hues', 'spotlight-mono-shades', 'spotlight-flat']) {
  const { start, end } = C[id].colors
  check(`${id}: blob tones distinct`, start !== end && !!rgb(start) && !!rgb(end), `${start} / ${end}`)
}
const mid = rgb(C['spotlight-mid-hues'].colors.end)
check('mid hues: secondary is the real blue in the cover', mid && mid[2] > mid[0] + 30, C['spotlight-mid-hues'].colors.end)
const flatStart = rgb(C['spotlight-flat'].colors.start)
const flatEnd = rgb(C['spotlight-flat'].colors.end)
check(
  'flat: secondary is a darker shade of the same tone, not a new hue',
  flatEnd[0] > flatEnd[1] && flatEnd[1] >= flatEnd[2] && luminance(flatEnd) < luminance(flatStart) * 0.7,
  `${C['spotlight-flat'].colors.start} / ${C['spotlight-flat'].colors.end}`
)
for (const id of ['contrast-five-star', 'contrast-mid-hues', 'contrast-flat', 'contrast-light']) {
  check(`${id}: white text at least 3.4:1 on the background`, C[id].contrast.primaryVsWhite >= 3.4, `${C[id].colors.primary} ${C[id].contrast.primaryVsWhite}:1`)
}

check('five star: settled red and skin tan unchanged', C['spotlight-five-star'].colors.start === 'rgb(177,55,14)' && C['spotlight-five-star'].colors.end === 'rgb(205,149,103)', JSON.stringify(C['spotlight-five-star'].colors))
check('circus: settled blue and cyan unchanged', C['spotlight-text'].colors.start === 'rgb(0,77,155)' && C['spotlight-text'].colors.end === 'rgb(121,210,208)', JSON.stringify(C['spotlight-text'].colors))
check('mono shades: secondary is the real darker shade in the cover', C['spotlight-mono-shades'].colors.end === 'rgb(146,72,63)', C['spotlight-mono-shades'].colors.end)
check('match light: black player text, global text still white', C['match-light'].colors.text === 'rgb(0,0,0)' && C['match-light'].colors.globalText === '#fff', JSON.stringify(C['match-light'].colors))
check('match circus: white ink kept', C['match-text'].colors.text === 'rgb(255,255,255)')
check('art-only: longest known room fits whole, clear of controls', C['art-long-device'].pill.w < 600 && C['art-long-device'].pill.right < C['art-long-device'].buttons[0].x - 24, JSON.stringify(C['art-long-device'].pill))
check('text-only: pill at the right end of the controls row', C['spotlight-text-only'].pill.x > 1200 && Math.abs(C['spotlight-text-only'].pill.right - 1895.4) < 1, JSON.stringify(C['spotlight-text-only'].pill))

report.failures = failures
writeFileSync(path.join(HERE, `${label}.json`), JSON.stringify(report, null, 2))
console.log(`\nWrote ${label}.json and ${cells.length} screenshots.`)
if (failures.length) {
  console.error(`FAILED (${failures.length}): ${failures.join(', ')}`)
  if (!soft) process.exit(1)
} else {
  console.log('All UI audit checks passed.')
}
