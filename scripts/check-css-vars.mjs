// Every var(--x) in src must be defined somewhere: a CSS declaration,
// or a custom property written from JS (the player colours, the text
// sizes). An undefined variable does not error in a browser, it
// silently invalidates the whole declaration, which is how the
// authorise buttons lost their margin and padding to a --space-5
// that never existed (QA Dec 15, 2026).
//
// A var() with a fallback is allowed to be undefined: that is the
// point of the fallback, and several player colours work that way
// before the first cover loads.
//
// Usage: node scripts/check-css-vars.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return files(full)
    return /\.(vue|scss|css|ts)$/.test(entry.name) ? [full] : []
  })
}

const defined = new Set()
const used = []

for (const file of files(ROOT)) {
  const text = fs.readFileSync(file, 'utf8')
  // CSS declarations, including component local ones.
  for (const m of text.matchAll(/(?:^|[{;\s])(--[a-zA-Z0-9-]+)\s*:/gm)) defined.add(m[1])
  // JS writes: setProperty('--x', ...), colour target objects
  // ('--player-text-color': ink), and template style keys.
  for (const m of text.matchAll(/['"`](--[a-zA-Z0-9-]+)['"`]/g)) defined.add(m[1])
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)\s*(,|\))/g)) {
      if (m[2] === ',') continue // has a fallback
      used.push({ name: m[1], file: path.relative(ROOT, file), line: i + 1 })
    }
  })
}

const missing = used.filter((u) => !defined.has(u.name))
if (missing.length) {
  console.error('Undefined CSS custom properties (no fallback):')
  for (const u of missing) console.error(`  ${u.name}  src/${u.file}:${u.line}`)
  process.exit(1)
}
console.log(`CSS custom properties OK: ${used.length} uses, ${defined.size} defined.`)
