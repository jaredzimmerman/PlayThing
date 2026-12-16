// qa2-player adversarial harness (Dec 15, 2026). Real HomeView, real
// stores, tracks pushed through setExternalPlaybackState (the MA path;
// source=spotify flips only the source tag, the render path is shared).
// Extends verify/audit-ui: playback state, shuffle/repeat, progress,
// missing/broken/episode art, disconnect banner, presence, fade,
// progress-bar off, animate on, arbitrary title/artist/device, and
// window.__qa actions for mid-animation frames. Not part of the build.
import '@fontsource-variable/inter'
import '../../src/assets/main.css'
import '@/styles/global/reset.scss'
import '@/styles/global/app.scss'

import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import { useMusicAssistantStore } from '@/stores/musicAssistant'
import { useSettingsStore } from '@/stores/settings'
import { useSpotifyStore } from '@/stores/spotify'
import { useAppStore } from '@/stores/app'
import { usePresenceStore } from '@/stores/presence'
import { TRACK_TRANSITION_EVENT } from '@/utils/trackTransition'
import { captureArtRect, runTierMorph } from '@/utils/tierMorph'
import { nextTick } from 'vue'

const p = new URLSearchParams(location.search)
let seed = Number(p.get('seed') ?? 15) >>> 0
Math.random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const Q = '/verify/qa2-player/'
export const COVERS: Record<string, { name: string; artist: string; art: string }> = {
  circus: { name: 'Circus', artist: 'Sandhouse', art: '/verify/transition/cover-circus.png' },
  fiveStar: { name: 'Five Star', artist: 'Niko Rubio', art: '/verify/transition/cover-five-star.png' },
  midHues: { name: 'Low Blow', artist: 'Audit', art: '/verify/audit-ui/cover-mid-hues.png' },
  mono: { name: 'Mono', artist: 'Audit', art: '/verify/audit-ui/cover-mono-shades.png' },
  flat: { name: 'Flat', artist: 'Audit', art: '/verify/audit-ui/cover-flat.png' },
  light: { name: 'Daylight', artist: 'Audit', art: '/verify/audit-ui/cover-light.png' },
  dark: { name: 'Night Drive', artist: 'Lowlight', art: Q + 'cover-dark.png' },
  black: { name: 'Black', artist: 'None', art: Q + 'cover-black.png' },
  white: { name: 'White', artist: 'None', art: Q + 'cover-white.png' },
  grey: { name: 'Grey', artist: 'None', art: Q + 'cover-grey.png' },
  paper: { name: 'Paper', artist: 'Minimal', art: Q + 'cover-paper.png' },
  saturated: { name: 'Neon', artist: 'Vivid', art: Q + 'cover-saturated.png' },
  split: { name: 'Split Light', artist: 'Half', art: Q + 'cover-split.png' },
  green: { name: 'Verdant', artist: 'Midtone', art: Q + 'cover-green.png' },
  bw: { name: 'Silver', artist: 'Mono Photo', art: Q + 'cover-bw.png' },
  wide: { name: 'Wide', artist: 'Local File', art: Q + 'cover-wide.png' },
  small512: { name: 'Detail', artist: 'Local File', art: Q + 'cover-512.png' },
  teal: { name: 'Lagoon', artist: 'Teal', art: Q + 'cover-teal.png' }
}

const pinia = createPinia()
const app = createApp({ render: () => h(HomeView) })
app.use(pinia)
app.use(createRouter({ history: createMemoryHistory(), routes: [
  { path: '/', component: { render: () => h('div') } },
  { path: '/settings', component: { render: () => h('div') } } ] }))

const settings = useSettingsStore()
settings.presenceTiersEnabled = p.get('presence') === '1'
settings.nothingPlayingOption = 'word-clock'
settings.textOption = p.get('layout') ?? 'medium'
settings.backgroundOption = p.get('bg') ?? 'spotlight'
const misc: string[] = []
if (p.get('progressBar') !== '0') misc.push('show-progress-bar')
if (p.get('animate') === '1') misc.push('animate-blur-spotlight')
if (p.get('autohide') === '1') misc.push('autohide-playback-controls')
settings.miscellaneousOption = misc
const appStore = useAppStore()
const ma = useMusicAssistantStore()
ma.connect = async () => true
const spotify = useSpotifyStore()
const presence = usePresenceStore()

if (p.get('fontscale')) {
  // Approximation only: root rem zoom. Real Android WebView textZoom
  // also scales vw/px font sizes, which desktop Chromium cannot do.
  document.documentElement.style.fontSize = `${16 * Number(p.get('fontscale'))}px`
}

interface TrackOpts {
  cover?: string; id?: string; title?: string; artist?: string; device?: string
  playing?: boolean; shuffle?: boolean; repeat?: string; progress?: number
  source?: string; art?: string; episode?: boolean; duration?: number
}
function setTrack(o: TrackOpts = {}) {
  const c = COVERS[o.cover ?? p.get('cover') ?? 'circus'] ?? COVERS.circus
  const artMode = o.art ?? p.get('art') ?? ''
  const art = artMode === 'none' ? '' : artMode === 'broken' ? Q + 'does-not-exist.png' : c.art
  const duration = o.duration ?? Number(p.get('duration') ?? 210000)
  const frac = o.progress ?? Number(p.get('progress') ?? 0.3)
  const episode = o.episode ?? p.get('episode') === '1'
  const item: Record<string, unknown> = episode
    ? { id: o.id ?? 'ep1', name: o.title ?? p.get('title') ?? 'Episode 412: The Long Way Home',
        duration_ms: duration, show: { name: o.artist ?? p.get('artist') ?? 'A Podcast Show' },
        images: [{ url: c.art }] }
    : { id: o.id ?? `qa-${o.cover ?? p.get('cover') ?? 'circus'}`,
        name: o.title ?? p.get('title') ?? c.name, duration_ms: duration,
        artists: (o.artist ?? p.get('artist') ?? c.artist) === '' ? []
          : [{ name: o.artist ?? p.get('artist') ?? c.artist }],
        album: { name: c.name, images: art ? [{ url: art }] : [] } }
  spotify.setExternalPlaybackState({
    is_playing: o.playing ?? p.get('playing') !== '0',
    progress_ms: Math.round(duration * frac),
    shuffle_state: o.shuffle ?? p.get('shuffle') === '1',
    repeat_state: o.repeat ?? p.get('repeat') ?? 'off',
    device: { id: 'qa', name: o.device ?? p.get('device') ?? 'Loft Speakers', type: 'Speaker' },
    item
  }, (o.source ?? p.get('source') ?? 'ma') as 'ma' | 'spotify')
}

function rect(el: Element | null) {
  if (!el) return null
  const r = (el as HTMLElement).getBoundingClientRect(); const s = getComputedStyle(el as HTMLElement)
  return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), right: +r.right.toFixed(1),
    bottom: +r.bottom.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
    opacity: +Number(s.opacity).toFixed(3), display: s.display, fontSize: s.fontSize,
    color: s.color, transform: s.transform }
}
function measure() {
  const root = getComputedStyle(document.documentElement)
  const v = (n: string) => root.getPropertyValue(n).trim()
  const q = (s: string) => document.querySelector(s)
  const track = q('.now-playing__track') as HTMLElement | null
  const artists = q('.now-playing__artists') as HTMLElement | null
  return {
    viewport: [innerWidth, innerHeight],
    colors: { start: v('--start-color'), end: v('--end-color'), primary: v('--primary-color'),
      controls: v('--controls-color'), progress: v('--progress-color'), text: v('--player-text-color') },
    art: rect(q('.now-playing__image img')) ?? rect(q('.now-playing__image-placeholder')),
    artImgs: [...document.querySelectorAll('.now-playing__image img')].map((e) => rect(e)),
    progress: rect(q('.progress-container')), progressFill: rect(q('.progress-fill')),
    controls: rect(q('.controls')),
    buttons: [...document.querySelectorAll<HTMLElement>('.controls button')]
      .filter((e) => getComputedStyle(e).display !== 'none')
      .map((e) => ({ label: e.getAttribute('aria-label'), ...rect(e),
        svg: rect(e.querySelector('svg')),
        tapHighlight: getComputedStyle(e).getPropertyValue('-webkit-tap-highlight-color') })),
    pill: rect(q('.device-pill')), pillDot: rect(q('.device-pill__dot')),
    pillText: q('.device-pill')?.textContent?.trim() ?? '',
    pillName: (() => { const e = q('.device-pill__name') as HTMLElement | null
      return e ? { scrollW: e.scrollWidth, clientW: e.clientWidth } : null })(),
    settingsBtn: rect(q('.settings-container')), banner: rect(q('.disconnect-banner')),
    bannerText: q('.disconnect-banner')?.textContent?.trim() ?? '',
    track: rect(track), artists: rect(artists),
    trackText: track?.textContent?.trim() ?? '', artistText: artists?.textContent?.trim() ?? '',
    trackClipped: track ? { scrollH: track.scrollHeight, clientH: track.clientHeight,
      scrollW: track.scrollWidth, clientW: track.clientWidth } : null,
    artistClipped: artists ? { scrollH: artists.scrollHeight, clientH: artists.clientHeight } : null,
    details: rect(q('.now-playing__details')) ?? rect(q('.top-details')),
    textLayers: [...document.querySelectorAll('.track-text__layer')].map((e) => rect(e)),
    bgLayers: [...document.querySelectorAll('.background-layer')].map((e) => ({
      cls: (e as HTMLElement).className, ...rect(e) })),
    showPlayer: appStore.showPlayer, hideControls: appStore.hideControls,
    fadePlayer: appStore.fadePlayer, tier: presence.tier,
    effectiveText: settings.effectiveTextOption, bg: settings.backgroundOption,
    isPlaying: spotify.isPlaying, source: spotify.playbackSource,
    scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight]
  }
}

const w = window as unknown as Record<string, unknown>
w.__transitionCount = 0
document.addEventListener(TRACK_TRANSITION_EVENT, () => (w.__transitionCount as number)++)
w.__qa = { setTrack, measure, stores: { app: appStore, settings, spotify, ma, presence }, covers: COVERS,
  disconnect: () => { ma.connected = false; ma.connectionError = 'qa' },
  // The exact sequence TouchScreen's two-finger text cycle runs.
  cycleText: (next: string) => {
    const fromRect = captureArtRect()
    settings.setTextOption(next); settings.manualTextOverride = next
    if (fromRect) void nextTick(() => runTierMorph(fromRect)) },
  groupPill: (name: string, n: number) => {
    ma.players = [{ player_id: 'qa1', name } as never]; ma.selectedPlayerId = 'qa1'
    ma.groupMemberIds = Array.from({ length: n }, (_, i) => 'g' + i) } }

app.mount('#harness')
if (p.get('group')) (w.__qa as { groupPill: (n: string, c: number) => void })
  .groupPill(p.get('device') ?? 'Loft Speakers', Number(p.get('group')))
// Paused cells go through playing first: a track that arrives paused
// never flips isPlaying, so showPlayer stays false (bootPaused=1 keeps
// that raw path for its own cell).
if (p.get('playing') === '0' && p.get('bootPaused') !== '1') {
  setTrack({ playing: true })
  setTimeout(() => setTrack({ playing: false }), 60)
} else setTrack()
if (p.get('controls') === 'hidden') appStore.hideControls = true
if (p.get('settings') === '1') appStore.showSettingButton = true
if (p.get('fade') === '1') appStore.fadePlayer = true
if (p.get('disconnect') === '1') { ma.connected = false; ma.connectionError = 'qa' }
