// Before/after frames for the Settings button: a light Match cover in
// the text layout, and art-only with controls up, where the button used
// to sit on the progress bar and the controls row. Prints the measured
// geometry and ink for each frame.
//
// Usage: node verify/gestures/settings-button.mjs <prefix>
import { spawn } from 'node:child_process'
import puppeteer from 'puppeteer-core'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PORT = 4218
const BASE = `http://127.0.0.1:${PORT}`
const prefix = process.argv[2] ?? 'after'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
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
    executablePath:
      process.env.CHROMIUM_PATH ??
      '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio']
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1920, height: 1280, hasTouch: true })
  page.on('pageerror', (err) => console.log('PAGEERROR', String(err)))
  await page.goto(`${BASE}/verify/gestures/`, { waitUntil: 'networkidle0' })
  await wait(800)

  await page.evaluate(() => window.__gestures.lightMatch('medium', true))
  await wait(2200)
  console.log('light match text', JSON.stringify(await page.evaluate(() => window.__gestures.geometry())))
  await page.screenshot({ path: path.join(HERE, `${prefix}-settings-light-match.png`) })

  await page.evaluate(() => {
    window.__gestures.stores.settings.backgroundOption = 'spotlight'
    window.__gestures.playing('none', true)
    window.__gestures.stores.app.showSettingButton = true
  })
  await wait(2200)
  console.log('art only', JSON.stringify(await page.evaluate(() => window.__gestures.geometry())))
  await page.screenshot({ path: path.join(HERE, `${prefix}-settings-art-only.png`) })

  await browser.close()
} finally {
  server.kill()
}
