import { getPaletteSync, getSwatchesSync, type Color } from 'colorthief'
import {
  animateCssColors,
  mixColors,
  trackTransitionMs,
  type RGBColor
} from './trackTransition'

// Color extraction is ColorThief v3 (3.5.0): OKLCH quantization plus
// semantic swatches (Vibrant / Muted / DarkVibrant / ...). The v2
// median-cut palette ranked colours by area, so a large muted tone
// (skin beige) beat the vivid signature tone (red feathers) for Match,
// and the Contrast fallback could return the primary itself. v3 fixes
// both structurally: Vibrant is classified by saturation and lightness,
// not population, and the roles are distinct bands.


// ── Legibility floor ─────────────────────────────────────────────────────────

/**
 * v4 legibility floor for the album-derived controls color.
 *
 * Mix the color toward white in 8% steps (hue character kept) until its
 * WCAG contrast against black reaches 4.5:1, the AA floor for normal
 * text, chosen because these controls are read at distance. Colors
 * already at/above the floor pass through unchanged.
 */
const CONTROLS_MIN_CONTRAST_VS_BLACK = 4.5

function relativeLuminance([r, g, b]: RGBColor): number {
  const channel = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrastVsBlack(rgb: RGBColor): number {
  return (relativeLuminance(rgb) + 0.05) / 0.05
}

function mixTowardWhite([r, g, b]: RGBColor, amount: number): RGBColor {
  const mix = (v: number) => Math.round(v + (255 - v) * amount)
  return [mix(r), mix(g), mix(b)]
}

function mixTowardBlack([r, g, b]: RGBColor, amount: number): RGBColor {
  const mix = (v: number) => Math.round(v * (1 - amount))
  return [mix(r), mix(g), mix(b)]
}

function adjustColorIfTooDark(rgb: RGBColor): RGBColor {
  let adjusted = rgb
  for (let step = 0; step < 12 && contrastVsBlack(adjusted) < CONTROLS_MIN_CONTRAST_VS_BLACK; step++) {
    adjusted = mixTowardWhite(adjusted, 0.08)
  }
  return adjusted
}

// ── Extraction ───────────────────────────────────────────────────────────────

interface CoverColors {
  swatches: ReturnType<typeof getSwatchesSync>
  palette: Color[]
}

function extractCoverColors(img: HTMLImageElement): CoverColors | null {
  try {
    const options = { colorCount: 10, colorSpace: 'oklch' as const }
    const swatches = getSwatchesSync(img, options)
    const palette = getPaletteSync(img, options) ?? []
    return { swatches, palette }
  } catch {
    return null
  }
}

// The album's signature colour: the Vibrant swatch, falling back to
// Muted, then to the first palette colour.
function signatureColor(cover: CoverColors): Color | null {
  return cover.swatches.Vibrant?.color ?? cover.swatches.Muted?.color ?? cover.palette[0] ?? null
}

// The dark variant of the signature: DarkVibrant, else DarkMuted.
function darkColor(cover: CoverColors): Color | null {
  return (
    cover.swatches.DarkVibrant?.color ??
    cover.swatches.DarkMuted?.color ??
    signatureColor(cover)
  )
}

// Perceptual distance between two palette tones, in OKLab units
// recovered from their OKLCH values. About 0.09 is a tone a viewer can
// tell from the signature across a room, in lightness, hue, or both.
function oklabDistance(a: Color, b: Color): number {
  const lab = (color: Color) => {
    const o = color.oklch()
    const radians = (o.h * Math.PI) / 180
    return [o.l, o.c * Math.cos(radians), o.c * Math.sin(radians)]
  }
  const [al, aa, ab] = lab(a)
  const [bl, ba, bb] = lab(b)
  return Math.hypot(al - bl, aa - ba, ab - bb)
}

// The secondary colour, always from the cover itself, in three steps.
//
// 1. A light tone, the rule Jared settled on Five Star (2026-12-12):
//    OKLCH lightness above 0.65, enough chroma to read as a colour,
//    and distinct from the signature in lightness, so it selects the
//    skin tan, not a darker orange from the feathers and not the pale
//    beige highlight that reads as grey. A 1% share of the cover is
//    also required, so a minor far-hue tone that is not visibly in the
//    cover (Five Star's yellow-green is under 0.1%) can never win.
// 2. Otherwise the most prominent other tone in the palette that is
//    genuinely distinct from the signature and light enough to show
//    on a black page. Prominence decides, not hue distance, so a
//    major shade of the cover beats a minor accent. This is the step
//    that was missing: a mid-tone cover has no light tone and no dark
//    swatch either, so the old fallback returned the signature itself
//    and both Spotlight blobs came out #cd6f64 (2026-12-15).
// 3. A cover with no second tone at all gets a lightness variant of
//    its own signature, mixed toward black or white in OKLab so the
//    hue stays the cover's. Identical blobs read as one flat disc and
//    lose the screen blend entirely; a shade keeps the glow modelled
//    without inventing a complement that is not in the art.
function secondaryRgb(cover: CoverColors): RGBColor | null {
  const sig = signatureColor(cover)
  if (!sig) return null
  const sigRgb = sig.array() as RGBColor
  // Palette and swatches are separate extractions, so the signature is
  // never the same object as its palette entry. Compare values.
  const others = cover.palette.filter(
    (color) => color.array().some((value, i) => value !== sigRgb[i])
  )
  for (const color of others) {
    const o = color.oklch()
    if (color.proportion < 0.01) continue
    if (o.l < 0.65) continue
    if (o.c < 0.04) continue
    if (Math.abs(o.l - sig.oklch().l) < 0.15) continue
    return color.array() as RGBColor
  }
  const distinct = others
    .filter(
      (color) =>
        color.proportion >= 0.02 &&
        color.oklch().l >= 0.25 &&
        oklabDistance(color, sig) >= 0.09
    )
    .sort((a, b) => b.proportion - a.proportion)
  if (distinct[0]) return distinct[0].array() as RGBColor
  return mixColors(sigRgb, sig.oklch().l >= 0.5 ? [0, 0, 0] : [255, 255, 255], 0.38)
}

// WCAG contrast ratio of a colour against white (1-21).
function contrastVsWhite(rgb: RGBColor): number {
  return 1.05 / (relativeLuminance(rgb) + 0.05)
}

// A background colour for Contrast: the cover's real warm tan,
// darkened just enough for white text to read, but kept light
// enough to still read as warm tan, not grey or black. The previous
// 4.5:1 target darkened the pale beige all the way to a near-black
// (21,19,7) that reads as grey. A 3.5:1 floor is enough for the
// large title and controls here, and it keeps the warm tan visible.
// Returns the darkened RGB, or null when there is no secondary.
function contrastColor(cover: CoverColors): RGBColor | null {
  const sec = secondaryRgb(cover)
  if (!sec) return null
  let rgb = sec
  for (let step = 0; step < 12 && contrastVsWhite(rgb) < 3.5; step++) {
    rgb = mixTowardBlack(rgb, 0.08)
  }
  return rgb
}

// ── Background application ───────────────────────────────────────────────────
//
// Each mode computes target colours instead of writing CSS variables
// directly, so a track change can animate every variable together in
// JS (see trackTransition.ts). Writing them here was why colours
// snapped: extraction finished whenever it finished, after the art
// and text had already swapped.

const WHITE: RGBColor = [255, 255, 255]
const BLACK: RGBColor = [0, 0, 0]


// Playback controls are cover coloured in every mode (Jared,
// 2026-12-15). They used to be plain white outside Black OLED, next
// to an album-derived progress bar. The tone always starts in the
// cover: signature first, then the secondary and the rest of the
// palette, except in Match, where the page already is the signature
// and the secondary leads. It is moved only as far toward white or
// black, in OKLab so the hue stays the cover's, as the background it
// actually sits on requires. No complements are invented.
function contrastRatio(a: RGBColor, b: RGBColor): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function themedControlsColor(
  cover: CoverColors,
  backgrounds: RGBColor[],
  minimum = 3.2,
  preferSecondary = false
): RGBColor {
  const sig = signatureColor(cover)?.array() as RGBColor | undefined
  const sec = secondaryRgb(cover) ?? undefined
  const palette = cover.palette.map((color) => color.array() as RGBColor)
  const ordered = preferSecondary ? [sec, ...palette, sig] : [sig, sec, ...palette]
  const candidates: RGBColor[] = []
  for (const candidate of ordered) {
    if (candidate && !candidates.some((seen) => seen.every((v, i) => v === candidate[i]))) {
      candidates.push(candidate)
    }
  }
  if (!candidates.length) return WHITE

  let best: { rgb: RGBColor; score: number } | null = null
  candidates.forEach((candidate, index) => {
    for (const pole of [WHITE, BLACK]) {
      for (let amount = 0; amount <= 0.921; amount += 0.04) {
        const rgb = mixColors(candidate, pole, amount)
        if (backgrounds.every((bg) => contrastRatio(rgb, bg) >= minimum)) {
          // Preference matters: a palette minor tone has to need
          // clearly less washing out before it beats the signature
          // or secondary. Near-neutral palette tones are penalised
          // hard, or Five Star Contrast picked palette black over
          // its own red and read as unthemed.
          const chroma = (Math.max(...candidate) - Math.min(...candidate)) / 255
          const score = amount + index * 0.08 + Math.max(0, 0.35 - chroma) * 2
          if (!best || score < best.score) best = { rgb, score }
          break
        }
      }
    }
  })
  if (best) return (best as { rgb: RGBColor }).rgb
  // A mid-tone page can make the floor unreachable without going all
  // the way to a pole. Keep some cover colour and take the strongest
  // readable version of the preferred tone.
  const options = candidates.flatMap((candidate) => [
    mixColors(candidate, WHITE, 0.92),
    mixColors(candidate, BLACK, 0.92)
  ])
  return options.sort(
    (a, b) =>
      Math.min(...backgrounds.map((bg) => contrastRatio(b, bg))) -
      Math.min(...backgrounds.map((bg) => contrastRatio(a, bg)))
  )[0]
}

function matchColorTargets(
  cover: CoverColors,
  backgroundOption?: string
): Record<string, RGBColor> {
  const isDark = backgroundOption === 'match-dark'
  const bg = isDark
    ? (darkColor(cover) ?? signatureColor(cover))
    : signatureColor(cover)
  const bgRgb = (bg ? bg.array() : BLACK) as RGBColor
  // Match puts the cover colour on the whole page with only a light
  // scrim at the bottom, so a light cover made the white title, artist,
  // and controls nearly vanish (a yellow cover measures 1.5:1). Ink
  // flips to black only when white falls under 3:1, so mid-tone covers
  // keep the white type they have always had. Match Dark and Blur keep
  // white: their 40 to 60% black scrim is what the type actually sits
  // on, and the same yellow reads 4.1:1 through it.
  const ink = backgroundOption === 'match' && contrastVsWhite(bgRgb) < 3 ? BLACK : WHITE
  // The scrim is part of the real background: Match runs from the
  // bare cover colour to 20% black, Match Dark and Blur from 40 to
  // 60%. Controls and progress share one cover tone that reads at
  // both ends of that gradient. In Match the secondary leads,
  // because the signature is the page itself.
  const scrims =
    backgroundOption === 'match'
      ? [bgRgb, mixTowardBlack(bgRgb, 0.2)]
      : [mixTowardBlack(bgRgb, 0.4), mixTowardBlack(bgRgb, 0.6)]
  const controls = themedControlsColor(cover, scrims, 3.2, backgroundOption === 'match')
  return {
    '--player-text-color': ink,
    '--controls-color': controls,
    '--primary-color': bgRgb,
    '--progress-color': controls
  }
}

function contrastColorTargets(cover: CoverColors): Record<string, RGBColor> {
  const sig = signatureColor(cover)
  const bg = contrastColor(cover) ?? (sig ? mixTowardBlack(sig.array(), 0.65) : BLACK)
  const controls = themedControlsColor(cover, [bg])
  return {
    '--player-text-color': WHITE,
    '--controls-color': controls,
    '--progress-color': controls,
    '--primary-color': bg
  }
}

function spotlightColorTargets(cover: CoverColors): Record<string, RGBColor> {
  const sig = signatureColor(cover)
  // Spotlight is two blobs: the primary signature colour and the
  // cover's secondary tone (see secondaryRgb), so the glow shows two
  // distinct tones blending. A shade of the signature appears only
  // when the cover has no second tone to show.
  const sec = secondaryRgb(cover)
  const controls = themedControlsColor(cover, [BLACK], 4.5)
  const targets: Record<string, RGBColor> = {
    '--player-text-color': WHITE,
    '--controls-color': controls,
    '--progress-color': controls
  }
  if (sig && sec) {
    targets['--start-color'] = sig.array()
    targets['--end-color'] = sec
    const hex = (rgb: RGBColor) =>
      `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`
    console.log(`PlayThing blobs primary=${sig.hex()} secondary=${hex(sec)}`)
  }
  return targets
}

function blackOledColorTargets(cover: CoverColors): Record<string, RGBColor> {
  const sig = signatureColor(cover)
  if (!sig)
    return { '--player-text-color': WHITE, '--controls-color': WHITE, '--progress-color': WHITE }
  const adjusted = adjustColorIfTooDark(sig.array())
  // Progress bar: same album-derived colour as the controls.
  return { '--player-text-color': WHITE, '--controls-color': adjusted, '--progress-color': adjusted }
}

function colorTargetsFor(cover: CoverColors, option?: string): Record<string, RGBColor> {
  // Blur needs a primary colour for its base fill, same as Match.
  if (option && ['match', 'match-dark', 'blur'].includes(option)) {
    return matchColorTargets(cover, option)
  }
  if (option === 'contrast') return contrastColorTargets(cover)
  if (option === 'spotlight') return spotlightColorTargets(cover)
  if (option === 'black-oled') return blackOledColorTargets(cover)
  const controls = themedControlsColor(cover, [BLACK], 4.5)
  return { '--player-text-color': WHITE, '--controls-color': controls, '--progress-color': controls }
}

// ── Entry points ─────────────────────────────────────────────────────────────

export interface ColourSettings {
  backgroundOption?: string
}

export interface PreparedCover {
  imageUrl: string
  cover: CoverColors
}

// Small cache so switching background mode, or a track returning to a
// cover already seen, does not fetch and extract again.
const preparedCache = new Map<string, PreparedCover>()

/**
 * Fetch a cover and extract its colours without touching the screen.
 * The track transition runs this while the old track is still showing,
 * so art, text, and colours can all change in the same frame.
 */
export async function prepareAppColours(imageUrl: string): Promise<PreparedCover | null> {
  if (!imageUrl) return null
  const cached = preparedCache.get(imageUrl)
  if (cached) return cached
  try {
    const response = await fetch(imageUrl)
    if (!response.ok) return null
    const blob = await response.blob()
    const blobUrl = URL.createObjectURL(blob)
    try {
      const img = new Image()
      const loaded = await new Promise<boolean>((resolve) => {
        img.onload = () => resolve(true)
        img.onerror = () => resolve(false)
        img.src = blobUrl
      })
      if (!loaded) return null
      const cover = extractCoverColors(img)
      if (!cover) return null
      const prepared = { imageUrl, cover }
      preparedCache.set(imageUrl, prepared)
      while (preparedCache.size > 4) {
        const oldest = preparedCache.keys().next().value
        if (oldest === undefined) break
        preparedCache.delete(oldest)
      }
      return prepared
    } finally {
      // Extraction is done with it. Long-running devices should not
      // accumulate a blob URL per track.
      URL.revokeObjectURL(blobUrl)
    }
  } catch (err) {
    console.error('Failed to prepare app colours:', err)
    return null
  }
}

/** Put prepared colours on screen, animated over the track transition
 * unless a duration is given. The background mode is read now, not at
 * preparation time, so a mode switch mid-preparation still lands. */
export function applyPreparedColours(
  settings: ColourSettings,
  prepared: PreparedCover,
  duration: number = trackTransitionMs()
) {
  // Quote the URL: covers can be data: URLs whose SVG contains
  // single quotes, and an unquoted url(data:...) is invalid CSS, so
  // the declaration was silently dropped and --album-image stayed
  // empty (Blur background showed nothing). encodeURIComponent
  // encodes double quotes, so a double-quoted url() is safe here.
  document.documentElement.style.setProperty(
    '--album-image',
    `url("${prepared.imageUrl}")`
  )
  // Text colour is one of the animated targets: Match on a light
  // cover needs black ink, and forcing white here would snap it.
  animateCssColors(colorTargetsFor(prepared.cover, settings?.backgroundOption), duration)
}

// Generation guard for the standalone path (background mode switch):
// a slow extraction for an earlier cover must never land after a
// newer one. Track changes carry their own guard in the transition
// store and do not come through here.
let colourGeneration = 0

export async function setAppColours(settings: ColourSettings, imageUrl: string) {
  // No track loaded yet (e.g. right after startup or when playback stops):
  // there is nothing to derive colours from.
  if (!imageUrl) return
  const generation = ++colourGeneration
  const prepared = await prepareAppColours(imageUrl)
  if (!prepared || generation !== colourGeneration) return
  applyPreparedColours(settings, prepared)
}
