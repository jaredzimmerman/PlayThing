<template>
  <div id="screen"></div>
</template>

<script lang="ts">
import { effectScope, nextTick, watch } from 'vue'
import { useSpotifyStore } from '@/stores/spotify'
import { useAppStore } from '@/stores/app'
import { usePresenceStore } from '@/stores/presence'
import { backgroundOptions, textOptions, useSettingsStore } from '@/stores/settings'
import { captureArtRect, prefersReducedMotion, runTierMorph } from '@/utils/tierMorph'

// One gesture recognizer for the whole home screen, however many
// TouchScreen layers a layout happens to mount.
//
// It listens on the window in the capture phase instead of on its own
// div, for three reasons found Dec 15, 2026:
//   1. Hit testing must not decide whether a gesture exists. The idle
//      layer sat a full screen below the Word Clock (absolute, no top,
//      static position after a 100vh clock), so every idle swipe landed
//      on the clock and did nothing. The layer is positioned correctly
//      now, and the recognizer no longer depends on that staying true.
//   2. A vertical swipe that starts on a Recents cover is still a
//      dismissal. The carousel keeps horizontal drags and taps.
//   3. The wrapper reports touch as close presence on ACTION_DOWN, so
//      the layout can change under a moving finger. Chromium cancels a
//      touch whose target is removed, window listener or not, so the
//      layout is held for the length of the contact (below).
//
// Buttons and fields are not gesture surface. A drag that starts on one
// does nothing and does not press it on release. Scrolling overlays
// (speaker picker, library) keep native scroll and get no gestures at
// all, and Settings is a separate route with no TouchScreen mounted.
//
// Portal edges, measured live Dec 15, 2026 (CSS 1920x1280, physical
// 2160x1440, scale 1.125): the top stable/gesture inset is 68 physical
// px (about 60 CSS) with an invisible StatusBar, and the bottom Control
// Center gesture window is physical [526,1407][1633,1440], the center
// 33 physical px only. No gesture here needs an edge start. Recents
// opens on a swipe down from anywhere the app actually receives, so a
// start below the top inset works, and the Settings strip starts at
// y=1088 CSS / 1224 physical, leaving a usable band well above Control
// Center (a finger starting at 1300 physical is inside it). Starts the
// system claims never arrive; starts it delivers are never rejected
// for being too close to an edge.

const TAP_MAX_MOVE = 12
const SWIPE_MIN = 60
// A swipe must be clearly one axis. A near diagonal is neither a skip
// nor a dismissal, so it does nothing rather than guessing.
const DOMINANT_RATIO = 1.3
// Movement past this is a drag, not a press, so the click the browser
// would synthesize on release is cancelled.
const CLICK_SLOP = 24

interface GestureSession {
  id: number
  startX: number
  startY: number
  interactive: boolean
}

interface TwoFingerSession {
  points: Map<number, { startX: number; startY: number; lastX: number; lastY: number }>
}

let mountedTouchScreens = 0
let session: GestureSession | null = null
let twoFingerSession: TwoFingerSession | null = null
// After a two-finger gesture, or an invalid extra finger, the remaining
// contact is never reinterpreted as a tap, skip, or overlay swipe.
let suppressUntilAllUp = false
let listenersInstalled = false

// Layout hold. Touching the Portal is itself a close presence signal,
// and a track can also start or age out mid-contact. Either one remounts
// the element under the finger, and Chromium answers a removed touch
// target with touchcancel, so the swipe that caused the change was the
// one that got lost. While a finger is down, changes to the fields that
// pick the layout are noted and put back in the same tick, then applied
// on release. Presence itself is never held, only what it draws.
interface LayoutState {
  presenceTextOverride: string | null
  hideControls: boolean
  showPlayer: boolean
}
let heldLayout: LayoutState | null = null
let pendingLayout: LayoutState | null = null
let restoringLayout = false

function layoutState(): LayoutState {
  const app = useAppStore()
  return {
    presenceTextOverride: useSettingsStore().presenceTextOverride,
    hideControls: app.hideControls,
    showPlayer: app.showPlayer
  }
}

function applyLayout(state: LayoutState) {
  const app = useAppStore()
  restoringLayout = true
  useSettingsStore().presenceTextOverride = state.presenceTextOverride
  app.hideControls = state.hideControls
  app.showPlayer = state.showPlayer
  restoringLayout = false
}

function releaseLayout() {
  const pending = pendingLayout
  heldLayout = null
  pendingLayout = null
  if (!pending) return
  // After the click this contact may still synthesize, so a held layout
  // change cannot remove a button before its own tap lands.
  setTimeout(() => applyLayout(pending), 0)
}

function installLayoutHold() {
  // Detached: this runs from the first TouchScreen that mounts, and a
  // watcher owned by that instance would be disposed with it at the
  // first layout change, which is exactly when it is needed.
  effectScope(true).run(() =>
    watch(
      () => [
        useSettingsStore().presenceTextOverride,
        useAppStore().hideControls,
        useAppStore().showPlayer
      ],
      () => {
        if ((!session && !twoFingerSession) || !heldLayout || restoringLayout) return
        const now = layoutState()
        if (
          now.presenceTextOverride === heldLayout.presenceTextOverride &&
          now.hideControls === heldLayout.hideControls &&
          now.showPlayer === heldLayout.showPlayer
        )
          return
        // Field by field: presence sets the override and the controls
        // in two statements, and the second change must not forget the
        // first one it already put back.
        const pending = pendingLayout ?? { ...heldLayout }
        if (now.presenceTextOverride !== heldLayout.presenceTextOverride)
          pending.presenceTextOverride = now.presenceTextOverride
        if (now.hideControls !== heldLayout.hideControls)
          pending.hideControls = now.hideControls
        if (now.showPlayer !== heldLayout.showPlayer) pending.showPlayer = now.showPlayer
        pendingLayout = pending
        applyLayout(heldLayout)
      },
      { flush: 'sync' }
    )
  )
}

// Settings lives at the bottom: the swipe has to start in the bottom
// strip of the screen (Jared, 2026-12-15), not anywhere. On the Portal
// that is y>=1088 CSS, and Control Center only claims the center from
// y=1251 CSS down, so the strip is usable without touching the edge.
function startsAtBottom(y: number) {
  const height = window.innerHeight || document.documentElement.clientHeight
  return y >= height - Math.max(120, height * 0.15)
}

function scrollingOverlayOpen() {
  const app = useAppStore()
  return app.showSpeakerPicker || app.showLibrary || app.showShortcuts
}

// The original PlayThing cycle, restored for touch. Ctrl/Alt+Right
// walked Black, Match, Match Dark, Contrast, Blur, Spotlight and
// wrapped; Ctrl/Alt+Down walked the text sizes in Settings order.
// Two fingers in the same direction do exactly that. Settings setters
// are used, so Pinia persists both choices the same way.
function cycled(options: { value: string }[], current: string, direction: 1 | -1) {
  const index = options.findIndex((option) => option.value === current)
  const from = index < 0 ? 0 : index
  return options[(from + direction + options.length) % options.length].value
}

function handleTwoFingerEnd() {
  if (!twoFingerSession) return
  const deltas = [...twoFingerSession.points.values()].map((point) => ({
    dx: point.lastX - point.startX,
    dy: point.lastY - point.startY
  }))
  twoFingerSession = null
  if (deltas.length !== 2) return
  const dx = (deltas[0].dx + deltas[1].dx) / 2
  const dy = (deltas[0].dy + deltas[1].dy) / 2
  const adx = Math.abs(dx)
  const ady = Math.abs(dy)
  const vertical = ady >= SWIPE_MIN && ady >= adx * DOMINANT_RATIO
  const horizontal = adx >= SWIPE_MIN && adx >= ady * DOMINANT_RATIO
  if (!vertical && !horizontal) return
  // Both fingers must travel the same way. A pinch, a rotation, or one
  // anchored finger is not a cycle.
  const axis = horizontal ? 'dx' : 'dy'
  const direction = (horizontal ? dx : dy) > 0 ? 1 : -1
  if (deltas.some((delta) => delta[axis] * direction < 40)) return

  const settings = useSettingsStore()
  if (horizontal) {
    settings.setBackgroundOption(cycled(backgroundOptions, settings.backgroundOption, direction))
    console.log(`PlayThing background=${settings.backgroundOption}`)
    return
  }
  // Cycle what is actually on screen, then persist it. The manual
  // override holds it through repeats of the current presence tier;
  // a real tier change clears it in presence.ts.
  const fromRect = prefersReducedMotion() ? null : captureArtRect()
  const next = cycled(textOptions, settings.effectiveTextOption, direction)
  settings.setTextOption(next)
  settings.manualTextOverride = next
  console.log(`PlayThing text=${next}`)
  if (fromRect) void nextTick(() => runTierMorph(fromRect))
}

function onTouchStart(event: TouchEvent) {
  if (mountedTouchScreens === 0 || scrollingOverlayOpen()) return
  if (suppressUntilAllUp) return
  if (event.touches.length > 2) {
    session = null
    twoFingerSession = null
    suppressUntilAllUp = true
    return
  }
  if (event.touches.length === 2) {
    const app = useAppStore()
    // Player only, no Recents or scrolling overlay, and not starting
    // on a control. Everywhere else two fingers do nothing at all.
    if (!session || session.interactive || !app.showPlayer || app.showRecentlyPlayed) {
      session = null
      suppressUntilAllUp = true
      return
    }
    twoFingerSession = {
      points: new Map(
        [...event.touches].map((touch) => [
          touch.identifier,
          {
            startX: touch.clientX,
            startY: touch.clientY,
            lastX: touch.clientX,
            lastY: touch.clientY
          }
        ])
      )
    }
    session = null
    return
  }
  const touch = event.changedTouches[0]
  if (!touch) return
  // One finger down and a session still open means the last contact
  // ended without an end or cancel reaching us. Never let that wedge
  // every later gesture.
  if (session) {
    session = null
    twoFingerSession = null
    suppressUntilAllUp = false
    releaseLayout()
  }
  const target = event.target instanceof Element ? event.target : null
  session = {
    id: touch.identifier,
    startX: touch.clientX,
    startY: touch.clientY,
    interactive: !!target?.closest(
      'button, input, select, textarea, a, label, [role="button"], .settings-container'
    )
  }
  heldLayout = layoutState()
  pendingLayout = null
}

function onTouchMove(event: TouchEvent) {
  if (!twoFingerSession) return
  for (const touch of event.touches) {
    const point = twoFingerSession.points.get(touch.identifier)
    if (point) {
      point.lastX = touch.clientX
      point.lastY = touch.clientY
    }
  }
}

function onTouchCancel(event: TouchEvent) {
  // The system took the gesture. Nothing happens, and no stale session
  // is left for the next finger.
  session = null
  twoFingerSession = null
  suppressUntilAllUp = event.touches.length > 0
  if (!suppressUntilAllUp) releaseLayout()
}

function onTouchEnd(event: TouchEvent) {
  if (twoFingerSession) {
    for (const touch of event.changedTouches) {
      const point = twoFingerSession.points.get(touch.identifier)
      if (point) {
        point.lastX = touch.clientX
        point.lastY = touch.clientY
      }
    }
    event.preventDefault()
    try {
      handleTwoFingerEnd()
    } finally {
      suppressUntilAllUp = event.touches.length > 0
      releaseLayout()
    }
    return
  }
  if (suppressUntilAllUp) {
    if (event.touches.length === 0) {
      suppressUntilAllUp = false
      releaseLayout()
    }
    return
  }
  if (!session) return
  const touch = [...event.changedTouches].find((t) => t.identifier === session?.id)
  if (!touch) return
  const { startX, startY, interactive } = session
  session = null
  try {
    handleTouchEnd(event, touch, startX, startY, interactive)
  } finally {
    releaseLayout()
  }
}

function handleTouchEnd(
  event: TouchEvent,
  touch: Touch,
  startX: number,
  startY: number,
  interactive: boolean
) {
  if (mountedTouchScreens === 0 || scrollingOverlayOpen()) return

  const dx = touch.clientX - startX
  const dy = touch.clientY - startY
  const adx = Math.abs(dx)
  const ady = Math.abs(dy)

  // A drag is not a press: cancel the synthesized click, so swiping off
  // Pause, the speaker pill, the Settings button, or a Recents cover
  // never activates what the finger started on.
  if (adx > CLICK_SLOP || ady > CLICK_SLOP) event.preventDefault()
  if (interactive) return

  const app = useAppStore()
  const settings = useSettingsStore()
  const spotify = useSpotifyStore()
  const presence = usePresenceStore()

  // Tap: minimal movement. Bumps presence to close; opens nothing.
  // A tap on a Recents cover still reaches the cover's own click.
  if (adx <= TAP_MAX_MOVE && ady <= TAP_MAX_MOVE) {
    presence.bumpClose()
    return
  }

  const vertical = ady >= SWIPE_MIN && ady >= adx * DOMINANT_RATIO
  const horizontal = adx >= SWIPE_MIN && adx >= ady * DOMINANT_RATIO
  if (!vertical && !horizontal) return

  if (app.showRecentlyPlayed) {
    // Recents is an overlay that came from the top. Either vertical
    // direction puts it away, including a bottom strip swipe up, which
    // closes Recents first instead of stacking Settings on top of it.
    // Horizontal belongs to the carousel and never skips a track.
    if (vertical) app.showRecentlyPlayed = false
    return
  }

  if (settings.nothingPlayingOption === 'recents' && !app.showPlayer) {
    // Recents is the idle screen itself here, not an overlay, so there
    // is nothing to dismiss it into. The bottom strip still reaches
    // Settings, and horizontal still belongs to the carousel.
    if (vertical && dy < 0 && startsAtBottom(startY)) app.showSettingButton = true
    return
  }

  if (vertical) {
    if (dy > 0) {
      // Swipe down from anywhere the app receives it: below the top
      // system inset, from the middle of the clock or the art, idle or
      // playing. The Settings button does not ride along on top.
      app.showSettingButton = false
      app.showRecentlyPlayed = true
    } else if (startsAtBottom(startY)) {
      // Swipe up from the bottom strip only. Tap, presence, and swipes
      // starting anywhere else never reveal Settings.
      app.showSettingButton = true
    }
    return
  }

  // Track skips only while a track is on screen, playing or recently
  // paused. On the clock there is nothing to skip, and an aged pause
  // must not change tracks behind the idle screen.
  if (!app.showPlayer) return
  if (dx < 0) spotify.previousTrack()
  else spotify.nextTrack()
}

function installGestureListeners() {
  if (listenersInstalled) return
  listenersInstalled = true
  installLayoutHold()
  window.addEventListener('touchstart', onTouchStart, { capture: true, passive: true })
  window.addEventListener('touchmove', onTouchMove, { capture: true, passive: true })
  // Not passive: a drag has to be able to cancel its synthesized click.
  window.addEventListener('touchend', onTouchEnd, { capture: true, passive: false })
  window.addEventListener('touchcancel', onTouchCancel, { capture: true, passive: true })
}
</script>

<script lang="ts" setup>
import { onMounted, onUnmounted } from 'vue'

// The layers only say whether the home screen is up. Settings and the
// authorise screen mount none, so their scrolling and fields are never
// read as player gestures.
onMounted(() => {
  mountedTouchScreens++
  installGestureListeners()
})
onUnmounted(() => {
  mountedTouchScreens--
  if (mountedTouchScreens === 0) {
    session = null
    twoFingerSession = null
    suppressUntilAllUp = false
    releaseLayout()
  }
})
</script>

<style lang="scss" scoped>
#screen {
  position: absolute;
  /* Explicit origin, always. Without it an absolute layer takes its
     static position, which put the idle layer at y=1280, a full screen
     below the Word Clock it was meant to cover (Dec 15, 2026). */
  top: 0;
  left: 0;
  background-color: transparent;
  width: 100%;
  height: 100%;
  overflow: hidden;
  pointer-events: all;
  /* The app owns these gestures. Without this the WebView can take a
     vertical swipe for scrolling or overscroll and cancel the touch
     before touchend. Scrolling overlays sit above this layer and keep
     their own native scroll. */
  touch-action: none;
}
</style>
