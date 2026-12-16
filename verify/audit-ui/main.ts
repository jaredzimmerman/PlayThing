// UI audit harness (Dec 15, 2026). Mounts the real HomeView, so the
// device pill, Settings button, Recents overlay, and player are measured
// where they actually sit, and feeds one track through the same external
// playback path Music Assistant uses. Query params pick the cell:
//   bg=spotlight|blur|match|match-dark|contrast|black-oled
//   layout=none|small|medium|large|extra-large|text-only
//   cover=fiveStar|circus|midHues|monoShades|flat|light
//   controls=shown|hidden  settings=1  long=1  device=<name>
//   idle=word-clock|recents|blank|regular-clock-12   recents=1
// Not part of the app build.
import '@fontsource-variable/inter'
import '../../src/assets/main.css'
import '@/styles/global/reset.scss'
import '@/styles/global/app.scss'

import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { getPaletteSync, getSwatchesSync, type Color } from 'colorthief'
import type { PlayHistory } from '@spotify/web-api-ts-sdk'
import HomeView from '@/views/HomeView.vue'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import { useSettingsStore } from '@/stores/settings'
import { useSpotifyStore } from '@/stores/spotify'
import { useAppStore } from '@/stores/app'
import { TRACK_TRANSITION_EVENT } from '@/utils/trackTransition'

const params = new URLSearchParams(location.search)

// Deterministic blob poses, so before and after frames differ only in
// the change being judged. Mulberry32, seeded per cell if asked.
let seed = Number(params.get('seed') ?? 15) >>> 0
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const COVERS: Record<string, { name: string; artist: string; art: string }> = {
  fiveStar: {
    name: 'Five Star',
    artist: 'Niko Rubio',
    art: '/verify/transition/cover-five-star.png'
  },
  circus: { name: 'Circus', artist: 'Sandhouse', art: '/verify/transition/cover-circus.png' },
  midHues: { name: 'Low Blow', artist: 'Audit', art: '/verify/audit-ui/cover-mid-hues.png' },
  monoShades: { name: 'Mono', artist: 'Audit', art: '/verify/audit-ui/cover-mono-shades.png' },
  flat: { name: 'Flat', artist: 'Audit', art: '/verify/audit-ui/cover-flat.png' },
  light: { name: 'Daylight', artist: 'Audit', art: '/verify/audit-ui/cover-light.png' }
}

const pinia = createPinia()
const app = createApp({ render: () => h(HomeView) })
app.use(pinia)
app.use(
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { render: () => h('div') } },
      { path: '/settings', component: { render: () => h('div') } }
    ]
  })
)

const settings = useSettingsStore()
settings.presenceTiersEnabled = false
settings.nothingPlayingOption = params.get('idle') ?? 'word-clock'
settings.textOption = params.get('layout') ?? 'medium'
settings.backgroundOption = params.get('bg') ?? 'spotlight'
settings.miscellaneousOption = ['show-progress-bar']
const appStore = useAppStore()
useMusicAssistantStore().connect = async () => true
const spotify = useSpotifyStore()

const cover = COVERS[params.get('cover') ?? 'circus'] ?? COVERS.circus
const long = params.get('long') === '1'

// Partial fixture, cast through unknown: Recents reads only the track id,
// uri, name, artists, and album images, while a full PlayHistory Track
// also requires markets, external ids and urls, disc and track numbers,
// popularity, and a full album and context. Nothing here reads those.
spotify.recentlyPlayedTracks = Object.entries(COVERS)
  .concat(Object.entries(COVERS).slice(0, 3))
  .map(([key, c], i) => ({
    track: {
      id: `recent-${i}-${key}`,
      uri: `spotify:track:recent-${i}`,
      name: i === 1 ? 'A much longer recent track title that must ellipsize' : c.name,
      artists: [{ name: c.artist }],
      album: { name: c.name, images: [{ url: c.art }] }
    },
    played_at: '',
    context: null
  })) as unknown as PlayHistory[]

interface AuditGlobals {
  __transitionCount: number
  __stores: {
    app: ReturnType<typeof useAppStore>
    settings: ReturnType<typeof useSettingsStore>
    spotify: ReturnType<typeof useSpotifyStore>
  }
  __palette: typeof palette
  __covers: typeof COVERS
  __measure: typeof measure
}

type AuditWindow = Window & AuditGlobals

const w = window as unknown as AuditWindow
w.__transitionCount = 0
document.addEventListener(TRACK_TRANSITION_EVENT, () => w.__transitionCount++)
w.__stores = { app: appStore, settings, spotify }

// What ColorThief actually sees in a cover, with the same options
// colors.ts uses, so a secondary pick can be judged against the palette.
w.__palette = palette

async function palette(url: string) {
  const img = new Image()
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = reject
    img.src = url
  })
  const options = { colorCount: 10, colorSpace: 'oklch' as const }
  const describe = (c: Color | null | undefined) =>
    c
      ? {
          hex: c.hex(),
          rgb: c.array(),
          oklch: Object.fromEntries(
            Object.entries(c.oklch()).map(([k, v]) => [k, Number((v as number).toFixed(3))])
          ),
          proportion: Number((c.proportion ?? 0).toFixed(3)),
          population: c.population
        }
      : null
  const swatches = getSwatchesSync(img, options)
  return {
    palette: (getPaletteSync(img, options) ?? []).map(describe),
    swatches: Object.fromEntries(
      Object.entries(swatches).map(([k, v]) => [k, describe(v?.color)])
    )
  }
}
w.__covers = COVERS

function rect(selector: string) {
  const el = document.querySelector<HTMLElement>(selector)
  if (!el) return null
  const r = el.getBoundingClientRect()
  const style = getComputedStyle(el)
  return {
    x: +r.x.toFixed(1),
    y: +r.y.toFixed(1),
    right: +r.right.toFixed(1),
    bottom: +r.bottom.toFixed(1),
    w: +r.width.toFixed(1),
    h: +r.height.toFixed(1),
    opacity: Number(style.opacity),
    display: style.display,
    visibility: style.visibility
  }
}

w.__measure = measure

function measure() {
  const root = getComputedStyle(document.documentElement)
  const variable = (name: string) => root.getPropertyValue(name).trim()
  const buttons = [...document.querySelectorAll<HTMLElement>('.controls button')].filter(
    (el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0
  )
  const buttonRects = buttons.map((el) => {
    const r = el.getBoundingClientRect()
    return { label: el.getAttribute('aria-label'), x: +r.x.toFixed(1), y: +r.y.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) }
  })
  const text = document.querySelector<HTMLElement>('.track-text__layer')
  return {
    viewport: [innerWidth, innerHeight],
    colors: {
      start: variable('--start-color'),
      end: variable('--end-color'),
      primary: variable('--primary-color'),
      controls: variable('--controls-color'),
      progress: variable('--progress-color'),
      text: variable('--player-text-color'),
      globalText: variable('--color-text-primary')
    },
    art: rect('.now-playing__image img') ?? rect('.now-playing__image-placeholder'),
    artBox: rect('.now-playing__image'),
    progress: rect('.progress-container'),
    controls: rect('.controls'),
    buttons: buttonRects,
    pill: rect('.device-pill'),
    pillDot: rect('.device-pill__dot'),
    pillLabel: document.querySelector('.device-pill')?.textContent?.trim() ?? '',
    settingsButton: rect('.settings-container'),
    track: rect('.now-playing__track'),
    artists: rect('.now-playing__artists'),
    details: rect('.now-playing__details') ?? rect('.top-details'),
    textContent: text?.textContent?.trim().replace(/\s+/g, ' ') ?? '',
    clock: rect('.clock-selector-container .container'),
    clockText: document.querySelector('.clock-selector-container')?.textContent?.trim() ?? '',
    recents: rect('.tracks-container'),
    recentTiles: [...document.querySelectorAll<HTMLElement>('.carousel-item')].map((el) => {
      const r = el.getBoundingClientRect()
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) }
    }),
    blobs: [...document.querySelectorAll<HTMLElement>('.blob')].map((el) => ({
      cls: el.className,
      transform: el.style.transform,
      width: +el.getBoundingClientRect().width.toFixed(1),
      filter: getComputedStyle(el).filter
    })),
    blobRootClass: document.querySelector('.background > div')?.className ?? '',
    blobMask:
      getComputedStyle(document.querySelector('.background > div') ?? document.body)
        .maskImage ?? '',
    showPlayer: appStore.showPlayer,
    hideControls: appStore.hideControls,
    scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight]
  }
}

app.mount('#harness')

if (!params.get('idle')) {
  spotify.setExternalPlaybackState(
    {
      is_playing: true,
      progress_ms: 62000,
      shuffle_state: false,
      repeat_state: 'off',
      device: { id: 'harness', name: params.get('device') ?? 'Loft Speakers', type: 'Speaker' },
      item: {
        id: `audit-${params.get('cover') ?? 'circus'}`,
        name: long
          ? 'A much longer title that wraps onto a second line and keeps going'
          : cover.name,
        duration_ms: 210000,
        artists: [{ name: long ? 'Sandhouse and a long list of featured artists' : cover.artist }],
        album: { name: cover.name, images: [{ url: cover.art }] }
      }
    },
    'ma'
  )
}
appStore.hideControls = params.get('controls') === 'hidden'
if (params.get('settings') === '1') appStore.showSettingButton = true
if (params.get('recents') === '1') appStore.showRecentlyPlayed = true
