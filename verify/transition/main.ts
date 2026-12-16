// Verification harness for the song-to-song transition. Mounts the real
// player and background with the real stores, feeds two real cover
// states (Five Star and Circus, cropped from Portal screenshots)
// through the same external playback path Music Assistant uses, and
// records per-frame samples so a script can prove the mid-transition
// frame is genuinely between the two tracks. Not part of the app build.
import '@fontsource-variable/inter'
import '../../src/assets/main.css'
import '@/styles/global/reset.scss'
import '@/styles/global/app.scss'

import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import PlayerAndBackground from '@/components/PlayerAndBackground.vue'
import HomeView from '@/views/HomeView.vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { usePresenceStore } from '@/stores/presence'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import { useSettingsStore } from '@/stores/settings'
import { useSpotifyStore } from '@/stores/spotify'
import { useAppStore } from '@/stores/app'
import { TRACK_TRANSITION_EVENT } from '@/utils/trackTransition'

const params = new URLSearchParams(location.search)
const homeMode = params.get('home') === '1'
const pinia = createPinia()
const app = createApp({ render: () => h(homeMode ? HomeView : PlayerAndBackground) })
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
settings.presenceTiersEnabled = homeMode
settings.nothingPlayingOption = 'word-clock'
settings.textOption = 'medium'
settings.backgroundOption = params.get('bg') ?? 'spotlight'
if (params.get('animate') === '1') {
  settings.miscellaneousOption = ['show-progress-bar', 'animate-blur-spotlight']
}
const appStore = useAppStore()
if (homeMode) {
  // No live Music Assistant in the harness, and no disconnect banner
  // over the idle screen being photographed.
  useMusicAssistantStore().connect = async () => true
}
const spotify = useSpotifyStore()

interface HarnessTrack {
  id: string
  name: string
  artist: string
  album: string
  art: string
  durationMs: number
  progressMs: number
}

const tracks: Record<string, HarnessTrack> = {
  fiveStar: {
    id: 'harness-five-star',
    name: 'Five Star',
    artist: 'Niko Rubio',
    album: 'Five Star',
    art: '/verify/transition/cover-five-star.png',
    durationMs: 200000,
    progressMs: 190000
  },
  circus: {
    id: 'harness-circus',
    name: 'Circus',
    artist: 'Sandhouse',
    album: 'Circus',
    art: '/verify/transition/cover-circus.png',
    durationMs: 210000,
    progressMs: 4000
  },
  // Same cover as Circus, long title: same-album track change, and the
  // text stack has to grow without snapping the controls.
  circusLong: {
    id: 'harness-circus-long',
    name: 'Circus (a much longer title that wraps onto a second line)',
    artist: 'Sandhouse',
    album: 'Circus',
    art: '/verify/transition/cover-circus.png',
    durationMs: 210000,
    progressMs: 2000
  }
}

function setTrack(key: string) {
  const track = tracks[key]
  spotify.setExternalPlaybackState(
    {
      is_playing: true,
      progress_ms: track.progressMs,
      shuffle_state: false,
      repeat_state: 'off',
      device: { id: 'harness', name: 'Harness', type: 'Speaker' },
      item: {
        id: track.id,
        name: track.name,
        duration_ms: track.durationMs,
        artists: [{ name: track.artist }],
        album: { name: track.album, images: [{ url: track.art }] }
      }
    },
    'ma'
  )
}

interface Sample {
  at: number
  start: string
  end: string
  primary: string
  progressColor: string
  art: { src: string; opacity: number }[]
  text: { text: string; opacity: number }[]
  progressWidth: number
  blobPath: string
  blobTransform: string
  textHeight: number
  blobs: { transform: string; opacity: number; z: string; blend: string; width: number }[]
}

interface TransitionGlobals {
  __samples: Sample[]
  __transitionCount: number
  __transitionStartedAt: number
  __setTrack: typeof setTrack
  __setBackground: (bg: string) => void
  __sample: () => Sample
  __stores: {
    app: ReturnType<typeof useAppStore>
    settings: ReturnType<typeof useSettingsStore>
    spotify: ReturnType<typeof useSpotifyStore>
    presence: ReturnType<typeof usePresenceStore>
  }
  __setPaused: () => void
  __swipe: (x1: number, y1: number, x2: number, y2: number) => boolean
  __chrome: typeof chrome
}

type TransitionWindow = Window & TransitionGlobals

const w = window as unknown as TransitionWindow
w.__samples = [] as Sample[]
w.__transitionCount = 0
w.__setTrack = setTrack
w.__setBackground = (bg: string) => {
  settings.backgroundOption = bg
}

function sample(at: number): Sample {
  const style = getComputedStyle(document.documentElement)
  const fill = document.querySelector<HTMLElement>('.progress-fill')
  return {
    at,
    start: style.getPropertyValue('--start-color').trim(),
    end: style.getPropertyValue('--end-color').trim(),
    primary: style.getPropertyValue('--primary-color').trim(),
    progressColor: style.getPropertyValue('--progress-color').trim(),
    art: [...document.querySelectorAll<HTMLImageElement>('.now-playing__image img')].map(
      (img) => ({
        src: img.getAttribute('src') ?? '',
        opacity: Number(getComputedStyle(img).opacity)
      })
    ),
    text: [...document.querySelectorAll<HTMLElement>('.track-text__layer')].map((el) => ({
      text: el.textContent?.trim().replace(/\s+/g, ' ') ?? '',
      opacity: Number(getComputedStyle(el).opacity)
    })),
    progressWidth: fill ? parseFloat(fill.style.width) : -1,
    blobPath: document.querySelector('.blob-path-primary')?.getAttribute('d') ?? '',
    blobTransform:
      document.querySelector<HTMLElement>('.blob-primary')?.style.transform ?? '',
    textHeight: document.querySelector<HTMLElement>('.track-text')?.offsetHeight ?? -1,
    blobs: [...document.querySelectorAll<HTMLElement>('.blob')].map((el) => ({
      transform: el.style.transform,
      opacity: Number(getComputedStyle(el).opacity),
      z: el.style.zIndex,
      blend: el.style.mixBlendMode,
      width: el.getBoundingClientRect().width
    }))
  }
}
w.__sample = () => sample(0)

document.addEventListener(TRACK_TRANSITION_EVENT, (event) => {
  w.__transitionCount++
  const duration = (event as CustomEvent<{ duration: number }>).detail.duration
  const started = performance.now()
  w.__transitionStartedAt = started
  w.__samples = []
  const frame = (now: number) => {
    w.__samples.push(sample(Math.round(now - started)))
    if (now - started < duration + 250) requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
})

w.__stores = { app: appStore, settings, spotify, presence: usePresenceStore() }
w.__setPaused = () => {
  const state = spotify.playbackState
  if (state) spotify.setExternalPlaybackState({ ...state, is_playing: false }, 'ma')
}
w.__swipe = (x1: number, y1: number, x2: number, y2: number) => {
  const el =
    document.querySelector('.clock-selector-container #screen') ??
    document.querySelector('#screen')
  if (!el) return false
  const make = (type: string, x: number, y: number) => {
    const touch = new Touch({ identifier: 1, target: el, clientX: x, clientY: y })
    el.dispatchEvent(
      new TouchEvent(type, { bubbles: true, cancelable: true, changedTouches: [touch] })
    )
  }
  make('touchstart', x1, y1)
  make('touchend', x2, y2)
  return true
}
w.__chrome = chrome

function chrome() {
  const pill = document.querySelector<HTMLElement>('.device-pill')
  const settingsButton = document.querySelector<HTMLElement>('.settings-container')
  return {
    pillOpacity: pill ? Number(getComputedStyle(pill).opacity) : -1,
    pillLabel: pill?.textContent?.trim() ?? '',
    settingsVisible: !!settingsButton && getComputedStyle(settingsButton).display !== 'none',
    showPlayer: appStore.showPlayer,
    tier: usePresenceStore().tier,
    clock: !!document.querySelector('.clock-selector-container')
  }
}

app.mount('#harness')
if (!homeMode) setTrack('fiveStar')
