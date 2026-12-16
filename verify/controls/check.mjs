// Controls breathing room and cover colour check (Dec 15, 2026).
// Usage: node verify/controls/check.mjs before|after
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(HERE, '..', '..')
const PORT = 4223
const BASE = `http://127.0.0.1:${PORT}`
const label = process.argv[2] ?? 'after'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const cells = [
  ['spotlight-art', 'bg=spotlight&layout=none&cover=circus'],
  ['spotlight-text', 'bg=spotlight&layout=medium&cover=fiveStar'],
  ['match-text', 'bg=match&layout=medium&cover=fiveStar'],
  ['match-light', 'bg=match&layout=medium&cover=light'],
  ['match-dark', 'bg=match-dark&layout=medium&cover=circus'],
  ['contrast', 'bg=contrast&layout=medium&cover=fiveStar'],
  ['blur', 'bg=blur&layout=medium&cover=circus'],
  ['black', 'bg=black-oled&layout=medium&cover=circus'],
  ['text-only', 'bg=spotlight&layout=text-only&cover=circus'],
  ['active', 'bg=spotlight&layout=medium&cover=circus']
]
const server = spawn(
  process.execPath,
  [path.join(ROOT, 'node_modules/vite/bin/vite.js'), '--config', 'verify/gestures/vite.config.ts', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
  { stdio: 'ignore', cwd: ROOT }
)
const report = { label, cells: {}, animation: null }
try {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(BASE)).ok) break
    } catch { /* server not up yet */ }
    await wait(500)
  }
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROMIUM_PATH ?? '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio']
  })
  for (const [id, query] of cells) {
    const page = await browser.newPage()
    await page.setViewport({ width: 1920, height: 1280 })
    const errors = []
    page.on('pageerror', (error) => errors.push(String(error)))
    await page.goto(`${BASE}/verify/audit-ui/?${query}`, { waitUntil: 'networkidle0' })
    await page.waitForFunction(() => window.__transitionCount >= 1)
    await wait(1400)
    if (id === 'active') {
      await page.evaluate(() => {
        window.__stores.spotify.playbackState.shuffle_state = true
        window.__stores.spotify.playbackState.repeat_state = 'track'
      })
      await wait(200)
    }
    const measure = await page.evaluate(() => window.__measure())
    measure.controlStyle = await page.evaluate(() => {
      const svg = document.querySelector('.controls button[aria-label="Pause"] svg')
      const buttons = [...document.querySelectorAll('.controls button')]
        .filter((el) => el.getBoundingClientRect().width > 0)
        .map((el) => ({ label: el.getAttribute('aria-label'), opacity: Number(getComputedStyle(el).opacity) }))
      return { fill: svg ? getComputedStyle(svg).fill : '', buttons }
    })
    measure.errors = errors
    report.cells[id] = measure
    await page.screenshot({ path: path.join(HERE, `${label}-${id}.png`) })
    console.log(id, JSON.stringify({ colors: measure.colors, art: measure.art, progress: measure.progress, controls: measure.controls, fill: measure.controlStyle.fill, buttons: measure.controlStyle.buttons }))
    if (id === 'spotlight-art') {
      report.animation = await page.evaluate(async () => {
        const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
        const artY = () => document.querySelector('.art-container').getBoundingClientRect().y
        const controls = () => {
          const el = document.querySelector('.art-controls')
          return { y: el.getBoundingClientRect().y, opacity: Number(getComputedStyle(el).opacity) }
        }
        const shown = { artY: artY(), ...controls() }
        const sampleMid = async (from) => {
          let sample = { artY: artY(), ...controls() }
          for (let i = 0; i < 60 && Math.abs(sample.artY - from) < 4; i++) {
            await sleep(25)
            sample = { artY: artY(), ...controls() }
          }
          return sample
        }
        window.__stores.app.hideControls = true
        const hidingMid = await sampleMid(shown.artY)
        await sleep(900)
        const hidden = { artY: artY(), ...controls() }
        window.__stores.app.hideControls = false
        const showingMid = await sampleMid(hidden.artY)
        await sleep(900)
        const reshown = { artY: artY(), ...controls() }
        const color = () => getComputedStyle(document.documentElement).getPropertyValue('--controls-color').trim()
        const colorBefore = color()
        window.__stores.settings.backgroundOption = 'contrast'
        // Extraction time varies; sample until the animation is
        // actually between colours instead of guessing one delay.
        let colorMid = color()
        for (let i = 0; i < 40 && colorMid === colorBefore; i++) {
          await sleep(50)
          colorMid = color()
        }
        await sleep(1100)
        return { shown, hidingMid, hidden, showingMid, reshown, colorBefore, colorMid, colorAfter: color() }
      })
      console.log('animation', JSON.stringify(report.animation))
    }
    await page.close()
  }
  await browser.close()
} finally {
  server.kill()
}
writeFileSync(path.join(HERE, `${label}.json`), JSON.stringify(report, null, 2))
if (label === 'after') {
  const art = report.cells['spotlight-art']
  const failures = []
  const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failures.push(name) }
  check('art-only controls have at least 48px below', art.controls.bottom <= 1232)
  check('art-only stack margins balanced within 4px', Math.abs(art.art.y - (1280 - art.controls.bottom)) <= 4)
  check('art-only controls gap at least 20px', art.controls.y - art.progress.bottom >= 20)
  check('controls stay 96px', art.controls.h === 96)
  for (const [id, cell] of Object.entries(report.cells)) {
    check(`${id} controls cover coloured, not white or black`, !['rgb(255, 255, 255)', 'rgb(0, 0, 0)', '#ffffff', '#000000'].includes(cell.colors.controls.toLowerCase()))
    check(`${id} no page errors`, cell.errors.length === 0)
  }
  const a = report.animation
  check('art moves smoothly through a middle position', a.hidingMid.artY > a.shown.artY && a.hidingMid.artY < a.hidden.artY && a.showingMid.artY < a.hidden.artY && a.showingMid.artY > a.reshown.artY)
  check('background cycle colour passes through a middle value', a.colorMid !== a.colorBefore && a.colorMid !== a.colorAfter)
  const active = report.cells.active.controlStyle.buttons
  check('active shuffle and repeat full opacity with distinct labels', active.some((b) => b.label === 'Disable shuffle' && b.opacity === 1) && active.some((b) => b.label === 'Disable repeat' && b.opacity === 1))
  if (failures.length) process.exitCode = 1
}
