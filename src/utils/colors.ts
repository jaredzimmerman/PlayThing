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


// Legibility is solved per mode at rendered opacity, below.

function relativeLuminance([r, g, b]: RGBColor): number {
  const channel = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}



function mixTowardBlack([r, g, b]: RGBColor, amount: number): RGBColor {
  const mix = (v: number) => Math.round(v * (1 - amount))
  return [mix(r), mix(g), mix(b)]
}


// ── Extraction ───────────────────────────────────────────────────────────────

interface CoverColors {
  swatches: ReturnType<typeof getSwatchesSync>
  palette: Color[]
  // The brightest region of the cover after a heavy downscale, which
  // is what the 100px Blur backdrop can actually put behind the type.
  // The palette cannot answer this: a split cover's bright half and a
  // near-white cover both left white text under 3:1 through the old
  // fixed scrim (qa2-player, 2026-12-15).
  brightTone: RGBColor
}

function sampleBrightTone(img: HTMLImageElement): RGBColor {
  try {
    const cells = 16
    const canvas = document.createElement('canvas')
    canvas.width = cells
    canvas.height = cells
    const ctx = canvas.getContext('2d')
    if (!ctx) return [0, 0, 0]
    ctx.drawImage(img, 0, 0, cells, cells)
    const data = ctx.getImageData(0, 0, cells, cells).data
    let best: RGBColor = [0, 0, 0]
    for (let i = 0; i < data.length; i += 4) {
      const cell: RGBColor = [data[i], data[i + 1], data[i + 2]]
      if (relativeLuminance(cell) > relativeLuminance(best)) best = cell
    }
    return best
  } catch {
    return [0, 0, 0]
  }
}

function extractCoverColors(img: HTMLImageElement): CoverColors | null {
  try {
    const options = { colorCount: 10, colorSpace: 'oklch' as const }
    const swatches = getSwatchesSync(img, options)
    const palette = getPaletteSync(img, options) ?? []
    return { swatches, palette, brightTone: sampleBrightTone(img) }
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

// The Match page colour. Vibrant is classified by saturation, not
// area, so a near-white minimal cover with one thin red circle made
// the whole page that red, a tone under 1% of the art (qa2-player).
// A signature that small only loses the page when one tone plainly
// is the cover; on a busy photo with no dominant tone the signature
// still leads. Spotlight and the controls keep the accent either way.
function pageColor(cover: CoverColors): Color | null {
  const sig = signatureColor(cover)
  const dominant = [...cover.palette].sort((a, b) => b.proportion - a.proportion)[0]
  if (sig && dominant && sig.proportion < 0.02 && dominant.proportion > 0.35) return dominant
  return sig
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
// (21,19,7) that reads as grey. 3.8:1 at full strength is what the
// rendered type needs: the artist sits at 0.88 opacity and the off
// controls at 0.8, and at the old 3.5 floor neither could reach 3:1
// even in pure white (qa2-player). Returns the darkened RGB, or null
// when there is no secondary.
function contrastColor(cover: CoverColors): RGBColor | null {
  const sec = secondaryRgb(cover)
  if (!sec) return null
  let rgb = sec
  for (let step = 0; step < 20 && contrastVsWhite(rgb) < 3.8; step++) {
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

// What the controls actually render at. The off shuffle and repeat
// glyphs are the faintest playback ink on screen, so the solver
// works at their opacity, not at full strength: solving at 1.0 and
// rendering at 0.65 put the off glyphs near 2:1 on mid-tone pages
// (qa2-player). PlayerControls.vue carries the same number.
const CONTROLS_OFF_OPACITY = 0.8

function contrastRatio(a: RGBColor, b: RGBColor): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// A translucent glyph over its page, as the eye and the contrast
// ratio actually meet it.
function renderedContrast(rgb: RGBColor, bg: RGBColor, opacity: number): number {
  const shown = rgb.map((v, i) => Math.round(v * opacity + bg[i] * (1 - opacity))) as RGBColor
  return contrastRatio(shown, bg)
}

// Playback controls are cover coloured in every mode (Jared,
// 2026-12-15). They used to be plain white outside Black OLED, next
// to an album-derived progress bar. The tone always starts in the
// cover: signature first, then the secondary and the rest of the
// palette, except in Match, where the page already is the signature
// and the secondary leads. It is moved only as far toward the page
// ink, in OKLab so the hue stays the cover's, as the background it
// actually sits on requires at its rendered opacity. The ink pole is
// the whole point: solving toward both poles and taking the cheaper
// wash put near-black controls under white type on green, salmon,
// and teal pages, two ink systems on one screen. No complements are
// invented, and the other pole appears only when the ink itself
// cannot reach the floor on that page.
function themedControlsColor(
  cover: CoverColors,
  backgrounds: RGBColor[],
  minimum = 2.9,
  preferSecondary = false,
  ink: RGBColor = WHITE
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
  if (!candidates.length) return ink

  const solve = (pole: RGBColor) => {
    let best: { rgb: RGBColor; score: number } | null = null
    candidates.forEach((candidate, index) => {
      for (let amount = 0; amount <= 1.001; amount += 0.04) {
        const rgb = mixColors(candidate, pole, Math.min(1, amount))
        // The tone must also sit on the ink side of every ground.
        // A dark navy candidate already cleared the ratio on a teal
        // Contrast page at amount zero, so solving "toward white"
        // still returned near-black controls under white type.
        const inkSide = backgrounds.every((bg) =>
          pole === WHITE
            ? relativeLuminance(rgb) > relativeLuminance(bg)
            : relativeLuminance(rgb) < relativeLuminance(bg)
        )
        if (
          inkSide &&
          backgrounds.every((bg) => renderedContrast(rgb, bg, CONTROLS_OFF_OPACITY) >= minimum)
        ) {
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
    })
    return (best as { rgb: RGBColor } | null)?.rgb ?? null
  }
  const themed = solve(ink) ?? solve(ink === WHITE ? BLACK : WHITE)
  if (themed) return themed
  // No tone reaches the floor at rendered opacity on this page. Take
  // the strongest ink-direction version of the preferred tone rather
  // than flipping the ink system for a fraction of a ratio point.
  return mixColors(candidates[0], ink, 0.96)
}

interface ColourTargets {
  colors: Record<string, RGBColor>
  numbers?: Record<string, number>
}

function matchColorTargets(cover: CoverColors, backgroundOption?: string): ColourTargets {
  const isDark = backgroundOption === 'match-dark'
  const bg = isDark ? (darkColor(cover) ?? pageColor(cover)) : pageColor(cover)
  let bgRgb = (bg ? bg.array() : BLACK) as RGBColor
  if (isDark) {
    // Match Dark has to be dark. A white cover has no dark swatch, so
    // the page was white under a 40% scrim and the white title read
    // at 2.9:1. Darken the tone itself until the scrimmed page holds
    // white type; covers with a real dark tone pass through untouched.
    for (
      let step = 0;
      step < 24 && contrastVsWhite(mixTowardBlack(bgRgb, 0.4)) < 4.2;
      step++
    ) {
      bgRgb = mixTowardBlack(bgRgb, 0.08)
    }
  }
  // Match puts the cover colour on the whole page with only a light
  // scrim at the bottom, so a light cover made the white title,
  // artist, and controls nearly vanish (a yellow cover measures
  // 1.5:1). Ink flips to black when white falls under 3.8:1, the
  // point where the artist at 0.88 and the off controls at 0.8 can
  // no longer reach 3:1 in the white direction at all. Saturated and
  // mid-dark covers keep the white type they have always had; pastel
  // pages take black, which is the ink that actually reads there.
  const ink = !isDark && contrastVsWhite(bgRgb) < 3.8 ? BLACK : WHITE
  // The scrim is part of the real background: Match runs from the
  // bare cover colour to 20% black, Match Dark from 40 to 60%.
  // Controls and progress share one cover tone that reads at both
  // ends of that gradient. In Match the secondary leads, because
  // the signature is the page itself.
  const scrims = isDark
    ? [mixTowardBlack(bgRgb, 0.4), mixTowardBlack(bgRgb, 0.6)]
    : [bgRgb, mixTowardBlack(bgRgb, 0.2)]
  const controls = themedControlsColor(cover, scrims, 2.9, !isDark, ink)
  return {
    colors: {
      '--player-text-color': ink,
      '--controls-color': controls,
      '--primary-color': bgRgb,
      '--progress-color': controls
    }
  }
}

// Blur is the cover itself behind a scrim, so the scrim has to answer
// to the cover's brightest region, not its signature. The fixed 40
// to 60% scrim left white type at 2.9:1 on a white cover and about
// 3.2:1 where a split cover's bright half landed behind the text
// column. The top alpha rises only as far as that bright tone
// requires for 4.2:1 white, dark covers keep the settled 40%, and
// the bottom stays 20 points deeper. Controls are solved against
// the scrimmed bright tone, the worst ground they can sit on.
function blurColorTargets(cover: CoverColors): ColourTargets {
  const bg = pageColor(cover)
  const bgRgb = (bg ? bg.array() : BLACK) as RGBColor
  let top = 0.4
  while (top < 0.82 && contrastVsWhite(mixTowardBlack(cover.brightTone, top)) < 4.2) {
    top += 0.02
  }
  const bottom = Math.min(0.88, top + 0.2)
  const grounds = [mixTowardBlack(cover.brightTone, top), mixTowardBlack(bgRgb, bottom)]
  const controls = themedControlsColor(cover, grounds, 2.9, false, WHITE)
  return {
    colors: {
      '--player-text-color': WHITE,
      '--controls-color': controls,
      '--primary-color': bgRgb,
      '--progress-color': controls
    },
    numbers: { '--blur-scrim-top': top, '--blur-scrim-bottom': bottom }
  }
}

function contrastColorTargets(cover: CoverColors): ColourTargets {
  const sig = signatureColor(cover)
  const bg = contrastColor(cover) ?? (sig ? mixTowardBlack(sig.array(), 0.65) : BLACK)
  const controls = themedControlsColor(cover, [bg], 2.9, false, WHITE)
  return {
    colors: {
      '--player-text-color': WHITE,
      '--controls-color': controls,
      '--progress-color': controls,
      '--primary-color': bg
    }
  }
}

function spotlightColorTargets(cover: CoverColors): ColourTargets {
  const sig = signatureColor(cover)
  // Spotlight is two blobs: the primary signature colour and the
  // cover's secondary tone (see secondaryRgb), so the glow shows two
  // distinct tones blending. A shade of the signature appears only
  // when the cover has no second tone to show. The glow is masked
  // off the text column in BlobBackground and dimmed in text-only,
  // so black is the ground the controls are solved against, at
  // their rendered opacity.
  const sec = secondaryRgb(cover)
  const controls = themedControlsColor(cover, [BLACK], 3.4, false, WHITE)
  const colors: Record<string, RGBColor> = {
    '--player-text-color': WHITE,
    '--controls-color': controls,
    '--progress-color': controls
  }
  if (sig && sec) {
    colors['--start-color'] = sig.array()
    colors['--end-color'] = sec
    const hex = (rgb: RGBColor) =>
      `#${rgb.map((value) => value.toString(16).padStart(2, '0')).join('')}`
    console.log(`PlayThing blobs primary=${sig.hex()} secondary=${hex(sec)}`)
  }
  return { colors }
}

function blackOledColorTargets(cover: CoverColors): ColourTargets {
  // Same rendered-opacity solver as every other mode. The old path
  // floored the signature at 4.5:1 full strength in RGB, which is
  // about 3.4:1 for the off glyphs and greyer than it needed to be.
  const controls = themedControlsColor(cover, [BLACK], 3.4, false, WHITE)
  return {
    colors: {
      '--player-text-color': WHITE,
      '--controls-color': controls,
      '--progress-color': controls
    }
  }
}

function colorTargetsFor(cover: CoverColors, option?: string): ColourTargets {
  if (option === 'blur') return blurColorTargets(cover)
  if (option === 'match' || option === 'match-dark') return matchColorTargets(cover, option)
  if (option === 'contrast') return contrastColorTargets(cover)
  if (option === 'spotlight') return spotlightColorTargets(cover)
  return blackOledColorTargets(cover)
}

// Missing or broken art, in every mode: a neutral page, neutral
// blobs, and readable neutral controls. These are the main.css boot
// values, animated to, so a no-art track never wears the previous
// cover's colours and boot never has colourless controls.
const NEUTRAL_TARGETS: ColourTargets = {
  colors: {
    '--player-text-color': WHITE,
    '--controls-color': [214, 214, 214],
    '--progress-color': [214, 214, 214],
    '--primary-color': [23, 23, 23],
    '--start-color': [42, 42, 42],
    '--end-color': [64, 64, 64]
  },
  numbers: { '--blur-scrim-top': 0.4, '--blur-scrim-bottom': 0.6 }
}

/** Animate to the neutral palette for a track with no usable art. */
export function applyNeutralColours(duration: number = trackTransitionMs()) {
  document.documentElement.style.setProperty('--album-image', 'none')
  animateCssColors(NEUTRAL_TARGETS.colors, duration, NEUTRAL_TARGETS.numbers)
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
  // Modes without a scrim reset it, so returning to Blur never starts
  // from another cover's deepened scrim.
  const targets = colorTargetsFor(prepared.cover, settings?.backgroundOption)
  animateCssColors(
    targets.colors,
    duration,
    targets.numbers ?? { '--blur-scrim-top': 0.4, '--blur-scrim-bottom': 0.6 }
  )
}

// Generation guard for the standalone path (background mode switch):
// a slow extraction for an earlier cover must never land after a
// newer one. Track changes carry their own guard in the transition
// store and do not come through here.
let colourGeneration = 0

export async function setAppColours(settings: ColourSettings, imageUrl: string) {
  // No art, or art that will not load: the neutral palette, never the
  // previous cover's colours and never no colours at all.
  if (!imageUrl) {
    colourGeneration++
    applyNeutralColours()
    return
  }
  const generation = ++colourGeneration
  const prepared = await prepareAppColours(imageUrl)
  if (generation !== colourGeneration) return
  if (!prepared) {
    applyNeutralColours()
    return
  }
  applyPreparedColours(settings, prepared)
}
