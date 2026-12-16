// Shared timing and colour maths for the song-to-song transition.
//
// One duration drives everything (art, text, background colours, blob
// shapes, progress reset) so the whole screen changes as one gesture
// instead of each piece snapping on its own schedule. The CSS side
// mirrors these numbers: search for "850ms" in the components.
//
// Colours are interpolated in JS, frame by frame, because CSS custom
// properties do not transition in the Portal's Android 10 WebView and
// SVG fill transitions are unreliable there too. Interpolation is in
// OKLab, so a red cover becoming a blue cover passes through colours
// that still read as light, not the muddy grey an RGB lerp produces.

export const TRACK_TRANSITION_MS = 850
export const TRACK_TRANSITION_EVENT = 'PlayThingTrackTransition'

export type RGBColor = [number, number, number]

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

export function trackTransitionMs(): number {
  return prefersReducedMotion() ? 0 : TRACK_TRANSITION_MS
}

/** Ease in-out cubic. The CSS components use cubic-bezier(0.65, 0, 0.35, 1),
 * which is the same curve closely enough that art, text, and colours
 * stay in step. */
export function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// ── sRGB <-> OKLab (Bjorn Ottosson's matrices) ──────────────────────────────

function srgbToLinear(v: number): number {
  const s = v / 255
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

function linearToSrgb(v: number): number {
  const s = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
  return Math.min(255, Math.max(0, Math.round(s * 255)))
}

type Lab = [number, number, number]

function rgbToOklab([r, g, b]: RGBColor): Lab {
  const R = srgbToLinear(r)
  const G = srgbToLinear(g)
  const B = srgbToLinear(b)
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ]
}

function oklabToRgb([L, a, b]: Lab): RGBColor {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3)
  return [
    linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ]
}

export function mixColors(from: RGBColor, to: RGBColor, t: number): RGBColor {
  if (t <= 0) return from
  if (t >= 1) return to
  const a = rgbToOklab(from)
  const b = rgbToOklab(to)
  return oklabToRgb([
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ])
}

/** Parse the colour forms this app writes: #rgb, #rrggbb, rgb(r,g,b). */
export function parseColor(value: string): RGBColor | null {
  const v = value.trim()
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1]
    const n = parseInt(h, 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const rgb = v.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  return null
}

// ── CSS variable colour animation ───────────────────────────────────────────

// What is actually on screen right now, per variable. A new transition
// starts from here, so a track change mid-transition retargets from the
// current colour instead of jumping back to the previous cover.
const shownColors = new Map<string, RGBColor>()
let colorAnimationId: number | null = null

function currentColor(name: string): RGBColor {
  const shown = shownColors.get(name)
  if (shown) return shown
  const declared = parseColor(
    getComputedStyle(document.documentElement).getPropertyValue(name)
  )
  // Unset variables (first track after boot) fade up from the black page.
  return declared ?? [0, 0, 0]
}

function writeColor(name: string, rgb: RGBColor) {
  shownColors.set(name, rgb)
  document.documentElement.style.setProperty(name, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`)
}

/**
 * Animate a set of CSS colour variables to their new values together.
 * Cancels any colour animation already running: the latest track wins.
 */
export function animateCssColors(
  targets: Record<string, RGBColor>,
  duration: number,
  // Numeric variables on the same clock (the adaptive Blur scrim), so
  // the scrim deepens with the cover instead of snapping ahead of it.
  numbers: Record<string, number> = {}
) {
  if (colorAnimationId !== null) cancelAnimationFrame(colorAnimationId)
  colorAnimationId = null
  const entries = Object.entries(targets)
  const numberEntries = Object.entries(numbers)
  if (entries.length === 0 && numberEntries.length === 0) return
  const writeNumber = (name: string, value: number) =>
    document.documentElement.style.setProperty(name, value.toFixed(3))
  if (duration <= 0) {
    entries.forEach(([name, rgb]) => writeColor(name, rgb))
    numberEntries.forEach(([name, value]) => writeNumber(name, value))
    return
  }
  const from = new Map(entries.map(([name]) => [name, currentColor(name)]))
  const numbersFrom = new Map(
    numberEntries.map(([name, value]) => {
      const shown = parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(name)
      )
      return [name, Number.isFinite(shown) ? shown : value]
    })
  )
  const start = performance.now()
  const frame = (now: number) => {
    const t = Math.min(1, (now - start) / duration)
    const eased = easeInOutCubic(t)
    entries.forEach(([name, rgb]) => writeColor(name, mixColors(from.get(name)!, rgb, eased)))
    numberEntries.forEach(([name, value]) =>
      writeNumber(name, numbersFrom.get(name)! + (value - numbersFrom.get(name)!) * eased)
    )
    colorAnimationId = t < 1 ? requestAnimationFrame(frame) : null
  }
  colorAnimationId = requestAnimationFrame(frame)
}

/** Load and decode an image before it is shown, so the crossfade never
 * fades in an empty frame. Resolves false on error, never rejects. */
export function preloadImage(url: string): Promise<boolean> {
  if (!url) return Promise.resolve(false)
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      // decode() is present in the Portal WebView, but guard anyway.
      if (typeof img.decode === 'function') {
        img.decode().then(
          () => resolve(true),
          () => resolve(true)
        )
      } else {
        resolve(true)
      }
    }
    img.onerror = () => resolve(false)
    img.src = url
  })
}
