// FLIP-style morph for presence-tier transitions (PlayThing-Portal).
//
// Animation tokens (shared system, documented in README-PORTAL.md):
//   duration: 550ms for tier morphs (art move/scale, text, controls)
//   easing:   cubic-bezier(0.22, 1, 0.36, 1) — easeOutQuint family,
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

let activeAnimations: Animation[] = []

export function cancelTierMorph() {
  activeAnimations.forEach((animation) => animation.cancel())
  activeAnimations = []
}

function rectOf(selector: string): DOMRect | null {
  const el = document.querySelector(selector)
  return el ? el.getBoundingClientRect() : null
}

/** Capture the album art's current visual rect before a layout change. */
export function captureArtRect(): DOMRect | null {
  return rectOf('.now-playing__image img')
}

/**
 * Animate the album art from `from` (pre-change rect) to its new layout
 * position using a transform-only FLIP inversion. Also slides/fades the
 * track details and controls in sync (existing fade-up language).
 */
export function runTierMorph(from: DOMRect | null) {
  cancelTierMorph()
  const art = document.querySelector<HTMLElement>('.now-playing__image img')
  if (art && from) {
    const to = art.getBoundingClientRect()
    if (to.width > 0 && from.width > 0) {
      const dx = from.left - to.left
      const dy = from.top - to.top
      const scale = from.width / to.width
      art.style.transformOrigin = 'top left'
      const animation = art.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
          { transform: 'translate(0, 0) scale(1)' }
        ],
        { duration: TIER_MORPH.duration, easing: TIER_MORPH.easing, fill: 'none' }
      )
      activeAnimations.push(animation)
      animation.onfinish = () => {
        art.style.transformOrigin = ''
      }
    }
  }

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

  const controls = document.querySelector<HTMLElement>('.now-playing__controls, .controls')
  if (controls) {
    activeAnimations.push(
      controls.animate(
        [
          // Floor at 0.35: fading from 0 made the (dark, album-derived)
          // icons vanish mid-morph at kitchen distance (100x-judge F42).
          { opacity: 0.35, transform: 'translateY(20px)' },
          { opacity: 1, transform: 'translateY(0)' }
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
