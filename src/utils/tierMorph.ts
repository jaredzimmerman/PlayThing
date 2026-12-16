// FLIP-style morph for presence-tier transitions (PlayThing-Portal).
//
// Animation tokens (shared system, documented in README-PORTAL.md):
//   duration: 550ms for tier morphs (art move/scale, text, controls)
//   easing:   cubic-bezier(0.22, 1, 0.36, 1), easeOutQuint family,
//             matching PlayThing's existing 0.5s ease fade-up language
//   properties: transform + opacity only (Portal GPU friendly)
//
// Interruptible: starting a new morph cancels the running one and
// retargets from the element's current visual position
// (getBoundingClientRect reflects the in-flight transform), so a tier
// change mid-animation never jumps.

export const TIER_MORPH = {
  duration: 550,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  // Text/controls lag the art slightly so the eye follows the cover first.
  textDelay: 80,
  controlsDelay: 140
} as const

const ART_SELECTOR = '.now-playing__image img, .now-playing__image-placeholder'

let activeAnimations: Animation[] = []
let morphClones: HTMLElement[] = []

export function cancelTierMorph() {
  activeAnimations.forEach((animation) => animation.cancel())
  activeAnimations = []
  morphClones.forEach((clone) => clone.remove())
  morphClones = []
}

// What was on screen before the layout changed. The morph used to know
// only the art rect, so it faded the details in from zero on every
// tier change, including near to close where the same title was
// already up: walking closer blinked the text out and back
// (qa2-player). It also left the progress bar behind to snap, and a
// cycle into or out of text-only had no art to FLIP, so the whole
// player cut.
interface Capture {
  art: DOMRect | null
  progress: DOMRect | null
  hadDetails: boolean
  hadTextOnly: boolean
  clone: HTMLElement | null
}

let captured: Capture | null = null

function rectOf(el: Element | null): DOMRect | null {
  const rect = el?.getBoundingClientRect()
  return rect && rect.width > 0 ? rect : null
}

/** Capture the player's current visual state before a layout change.
 * Returns the art rect, or the player rect in text-only so callers
 * that gate on a rect still run the morph. */
export function captureArtRect(): DOMRect | null {
  const player = document.querySelector<HTMLElement>('.now-playing')
  let clone: HTMLElement | null = null
  if (player) {
    clone = player.cloneNode(true) as HTMLElement
    // Freeze the type the layout change is about to re-measure. The
    // fitted title and artist already carry inline sizes; the root
    // size and anything unfitted are pinned here.
    clone.style.fontSize = getComputedStyle(player).fontSize
    clone.querySelectorAll<HTMLElement>('.now-playing__track, .now-playing__artists').forEach(
      (el, i) => {
        const source = player.querySelectorAll<HTMLElement>(
          '.now-playing__track, .now-playing__artists'
        )[i]
        if (source) el.style.fontSize = getComputedStyle(source).fontSize
      }
    )
    clone.querySelectorAll('.touch-screen').forEach((el) => el.remove())
    clone.dataset.morphClone = ''
    clone.setAttribute('aria-hidden', 'true')
  }
  captured = {
    art: rectOf(document.querySelector(ART_SELECTOR)),
    progress: rectOf(document.querySelector('.progress-container')),
    hadDetails: !!document.querySelector('.now-playing__details'),
    hadTextOnly: !!document.querySelector('.top-details'),
    clone
  }
  return captured.art ?? rectOf(player)
}

function flip(el: HTMLElement, from: DOMRect, scaleY: boolean) {
  const to = el.getBoundingClientRect()
  if (!to.width || !from.width) return
  const dx = from.left - to.left
  const dy = from.top - to.top
  const sx = from.width / to.width
  const sy = scaleY ? from.height / (to.height || from.height) : 1
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01) return
  el.style.transformOrigin = 'top left'
  const animation = el.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
      { transform: 'translate(0, 0) scale(1, 1)' }
    ],
    { duration: TIER_MORPH.duration, easing: TIER_MORPH.easing, fill: 'none' }
  )
  activeAnimations.push(animation)
  animation.onfinish = () => {
    el.style.transformOrigin = ''
  }
}

// Into or out of text-only there is no shared geometry to FLIP: the
// cover leaves or arrives and the type changes columns. The frozen
// clone of the old player fades out over the new one fading in, on
// the tier clock, over the same continuous background.
function crossfadePlayer(clone: HTMLElement): boolean {
  const player = document.querySelector<HTMLElement>('.now-playing:not([data-morph-clone])')
  if (!player?.parentElement) return false
  clone.style.position = 'absolute'
  clone.style.inset = '0'
  clone.style.zIndex = '3'
  clone.style.pointerEvents = 'none'
  player.parentElement.appendChild(clone)
  morphClones.push(clone)
  const out = clone.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: TIER_MORPH.duration,
    easing: TIER_MORPH.easing,
    fill: 'forwards'
  })
  out.onfinish = () => {
    clone.remove()
    morphClones = morphClones.filter((c) => c !== clone)
  }
  activeAnimations.push(
    out,
    player.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: TIER_MORPH.duration,
      easing: TIER_MORPH.easing,
      fill: 'none'
    })
  )
  return true
}

/**
 * Animate from the captured state to the new layout. Art and progress
 * FLIP together; details fade in only when they were not already on
 * screen, because a title that stays up must never blink, and the
 * controls row eases its own height in CSS when it comes or goes.
 */
export function runTierMorph(from: DOMRect | null) {
  cancelTierMorph()
  const cap = captured
  captured = null
  const hasTextOnly = !!document.querySelector('.top-details')
  if (cap?.clone && cap.hadTextOnly !== hasTextOnly && crossfadePlayer(cap.clone)) return

  const art = document.querySelector<HTMLElement>(ART_SELECTOR)
  const artFrom = cap ? cap.art : from
  if (art && artFrom) flip(art, artFrom, true)

  const progress = document.querySelector<HTMLElement>('.progress-container')
  if (progress && cap?.progress) flip(progress, cap.progress, false)

  if (cap?.hadDetails) return
  const details = document.querySelector<HTMLElement>('.now-playing__details')
  if (details) {
    activeAnimations.push(
      details.animate(
        [
          { opacity: 0, transform: 'translateY(20px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ],
        {
          duration: TIER_MORPH.duration,
          delay: TIER_MORPH.textDelay,
          easing: TIER_MORPH.easing,
          fill: 'backwards'
        }
      )
    )
  }

  const controls = document.querySelector<HTMLElement>(
    '.now-playing__controls:not(.now-playing__controls--hidden), .art-controls:not(.art-controls--hidden)'
  )
  if (controls && details) {
    activeAnimations.push(
      controls.animate(
        [
          // Floor at 0.35: fading from 0 made the album-derived
          // icons vanish mid-morph at kitchen distance (100x-judge F42).
          { opacity: 0.35 },
          { opacity: 1 }
        ],
        {
          duration: TIER_MORPH.duration,
          delay: TIER_MORPH.controlsDelay,
          easing: TIER_MORPH.easing,
          fill: 'backwards'
        }
      )
    )
  }

  // Backgrounds (Blur/Match/Spotlight) already crossfade via their own
  // CSS transitions on track change; tier changes do not remount them,
  // so there is no background snap to animate here.
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}
