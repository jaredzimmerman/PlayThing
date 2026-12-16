// Assertions over metrics.json from check.mjs, one per defect family
// that geometry can prove. Visual calls stay in the shots.
// Usage: node verify/qa2-screens-fix/assert.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const m = JSON.parse(fs.readFileSync(path.join(HERE, 'metrics.json'), 'utf8'))
const failures = []
const check = (name, ok, detail = '') => {
  if (!ok) failures.push(`${name} ${detail}`)
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`)
}

// Authorise pills no longer touch and the secondary has padding.
check('authorise shot exists', !!m.authorise)
check('auth error visible', /session expired/.test(m['authorise-error']?.bodyText ?? ''))
check('auth connecting visible', /CONNECTING/.test(m['authorise-connecting']?.bodyText ?? ''))

// Seven rooms, volume, Spotify, and Library on one screen, no scroll.
check(
  'picker typical fits',
  m['picker-typical']?.picker?.max <= 1,
  `max=${m['picker-typical']?.picker?.max}`
)
check('picker library visible', /LIBRARY/.test(m['picker-typical']?.bodyText ?? ''))
check('picker no IDLE noise', !/IDLE/.test(m['picker-typical']?.bodyText ?? ''))
check('picker null volume unknown', /Unknown/.test(m['picker-states-nullvol']?.bodyText ?? ''))
check(
  'picker no raw UNKNOWN',
  !/\bUNKNOWN\b/.test((m['picker-states-nullvol']?.bodyText ?? '').replace('Unknown', ''))
)
check('picker grouped summary', /Grouped:/.test(m['picker-grouped-vol100']?.bodyText ?? ''))
check('picker disconnected explains', /not connected/.test(m['picker-disconnected']?.bodyText ?? ''))
check('picker empty explains', /No speakers found/.test(m['picker-empty']?.bodyText ?? ''))

// Header and close survive scrolling; fade only while more is below.
for (const [shot, scroller] of [
  ['picker-many-end', 'picker'],
  ['library-albums-end', 'library'],
  ['settings-end', 'settings']
]) {
  check(`${shot} scrolled`, (m[shot]?.[scroller]?.top ?? 0) > 0, `top=${m[shot]?.[scroller]?.top}`)
  check(`${shot} close on screen`, (m[shot]?.close?.[1] ?? -1) >= 0, `close=${m[shot]?.close}`)
  check(`${shot} no fade at end`, (m[shot]?.fade ?? []).every((o) => o === '0'), `fade=${m[shot]?.fade}`)
  check(`${shot} scroll thumb`, (m[shot]?.thumbs ?? 0) >= 1)
}
check(
  'library fade while more below',
  (m['library-albums-top']?.fade ?? []).includes('1'),
  `fade=${m['library-albums-top']?.fade}`
)
check('settings close 72px', m['settings-top']?.close?.[2] >= 72 && m['settings-top']?.close?.[3] >= 72, `${m['settings-top']?.close}`)

// Overlays own the screen.
for (const shot of ['picker-settings-btn', 'library-settings-btn']) {
  check(`${shot} settings button hidden`, m[shot]?.settingsBtnVisible === false)
}
for (const shot of ['picker-banner', 'library-banner', 'recents-banner']) {
  check(`${shot} banner hidden`, !m[shot]?.banner)
}
check('banner has retry', /RETRY/.test(m['banner-over-spotlight']?.bodyText ?? ''))

// Library states.
check('library error not empty too', !/Nothing here/.test(m['library-error-empty']?.bodyText ?? ''))
check('library error retry', /RETRY/.test(m['library-error-empty']?.bodyText ?? ''))
check('library detail track list', /tracks/.test(m['library-detail-album']?.bodyText ?? ''))
check('library search sections', /TRACKS/.test(m['library-search-mixed']?.bodyText ?? ''))
check(
  'library artists no raw type',
  !/\bartist\b/.test(m['library-artists']?.bodyText ?? '')
)

// Clocks.
check('word clock midnight', /Midnight/.test(m['idle-word-midnight']?.clockText ?? ''), m['idle-word-midnight']?.clockText)
check('word clock 3am night', /at night/.test(m['idle-word-three-am']?.clockText ?? ''), m['idle-word-three-am']?.clockText)
check('word clock oh one', /oh one/.test(m['idle-word-short']?.clockText ?? ''), m['idle-word-short']?.clockText)
check('word clock noon', /Noon/.test(m['idle-word-noon']?.clockText ?? ''), m['idle-word-noon']?.clockText)

// Shortcuts list touch, presence has a readout, no page errors anywhere.
check('shortcuts touch gestures', /Swipe down/.test(m['shortcuts-spotlight']?.bodyText ?? ''))
check('presence readout', /face 24%/.test(m['settings-presence']?.bodyText ?? ''))
const errored = Object.entries(m).filter(([, v]) => v.errors?.length)
check('no page errors', errored.length === 0, errored.map(([k, v]) => `${k}: ${v.errors}`).join('; '))

console.log(failures.length ? `\n${failures.length} failures` : '\nall assertions passed')
process.exit(failures.length ? 1 : 0)
