<template>
  <div
    id="app"
    ref="blobRootEl"
    :class="{
      'blob-background--centered': isArtCentered,
      'blob-background--regular': isRegular,
      'blob-background--text-only': effectiveTextOption === 'text-only',
      'blob-background--controls-up': isArtCentered && !hideControls,
      'blob-background--morphing': morphing,
      'blob-background--layout-morphing': layoutMorphing
    }"
  >
    <div class="blob blob-primary" ref="blobPrimaryEl">
      <svg viewBox="0 0 200 200">
        <path :d="path" class="blob-path-primary"></path>
      </svg>
    </div>
    <div class="blob blob-secondary" ref="blobSecondaryEl">
      <svg viewBox="0 0 200 200">
        <path :d="path2" class="blob-path-secondary"></path>
      </svg>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { spline } from '@georgedoescode/spline'
import { createNoise2D } from 'simplex-noise'
import { storeToRefs } from 'pinia'
import { useSettingsStore } from '@/stores/settings'
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { useSpotifyStore } from '@/stores/spotify'
import { useAppStore } from '@/stores/app'
import { TRACK_TRANSITION_EVENT, easeInOutCubic } from '@/utils/trackTransition'

const settingsStore = useSettingsStore()
const spotifyStore = useSpotifyStore()

const { miscellaneousOption, effectiveTextOption } = storeToRefs(settingsStore)
const { isPlaying } = storeToRefs(spotifyStore)
const { hideControls } = storeToRefs(useAppStore())

// The album art is centered in the no-text layout (art only). When it
// is, the blobs shift toward center too, so they stay behind the art
// instead of sitting off to the left.
const isArtCentered = computed(() => effectiveTextOption.value === 'none')
// Text-only keeps the regular layout's glow, in the column the art
// would have occupied. It used to fall through to the unmasked
// fixed anchor, so the blobs ran off the left and bottom edges and
// sat bright behind the type (2026-12-15 audit: border pixels at 124
// where every other Spotlight layout is black). Sharing the regular
// geometry also means the glow does not jump when the layout changes.
const isRegular = computed(() => effectiveTextOption.value !== 'none')

// Blob colours come straight from --start-color and --end-color in CSS.
// The track transition interpolates those variables in JS every frame
// (OKLab, see trackTransition.ts), so the fills follow with no colour
// code here. Use the colours as extracted. Do NOT floor the saturation:
// the old 55% floor took the cover's real pale warm secondary (skin
// beige) and forced it to a saturated yellow that is not in the cover
// at all. A pale tone stays pale and honest.
const path = ref('')
const path2 = ref('')
const morphing = ref(false)
const layoutMorphing = ref(false)
let layoutMorphTimer: ReturnType<typeof setTimeout> | null = null

let animate = false
let lastTime = 0
let animationId: number | null = null
let morphAnimationId: number | null = null
let lastMotionTime = 0
let nextZSwapAt = 0
let zTransition: { start: number; from: number[]; swapped: boolean } | null = null

const slowDownFactor = 16
const fps = 120
const noiseStep = 0.005
const noise2D = createNoise2D()
const frameInterval = 1000 / (fps / slowDownFactor)

// Spotlight poses. The two blobs share one anchor behind the cover and
// sit on an orbit around it, roughly opposite each other. Jared,
// 2026-12-15: they stayed left/right oriented, never rotating,
// swapping z-index, or positions. The old code earned that: fixed
// anchors, plus or minus 30px of noise, plus or minus 10 degrees, and
// the secondary always on top.
//
// Now every track draws a fresh arrangement: orbit angle, separation,
// radii, each blob's rotation and scale, and which blob is on top. The
// track change morphs to it. With 'animate-blur-spotlight' on, the
// pair keeps orbiting while a track plays, each shape rotates for
// real, and the layering exchanges every so often. With the toggle
// off, the pose is static during a track, as before.
//
// Layering has to read, not just exist. Screen between two opaque
// blobs is commutative, so a z swap alone would be invisible. The top
// blob screens at full opacity and the bottom one sits at 0.82, so
// the overlap still adds both cover tones into a brighter third
// colour, and the tone on top is the one that dominates it.

interface BlobPoint {
  x: number
  y: number
  originX: number
  originY: number
  noiseOffsetX: number
  noiseOffsetY: number
}

interface Pose {
  // Orbit offset from the shared anchor, in vw and vh.
  ox: number
  oy: number
  rot: number
  sc: number
  opacity: number
}

interface BlobState {
  points: BlobPoint[]
  angle: number
  radiusX: number
  radiusY: number
  baseScale: number
  rotDirection: number
  breathPhase: number
  top: boolean
  pose: Pose
}

const TOP_OPACITY = 1
const BOTTOM_OPACITY = 0.82
// A full orbit in 75 seconds and a full shape rotation in about 51.
// Slow enough for a kitchen screen, fast enough to see it move.
const ORBIT_DEGREES_PER_SECOND = 4.8
const ROTATION_DEGREES_PER_SECOND = 7
let orbitDirection = 1

function poseOnOrbit(blob: Omit<BlobState, 'pose'>, rot: number): Pose {
  const radians = (blob.angle * Math.PI) / 180
  return {
    ox: Math.cos(radians) * blob.radiusX,
    oy: Math.sin(radians) * blob.radiusY,
    rot,
    sc: blob.baseScale,
    opacity: blob.top ? TOP_OPACITY : BOTTOM_OPACITY
  }
}

function createPair(): [BlobState, BlobState] {
  const angle = Math.random() * 360
  const separation = 150 + Math.random() * 60
  const topIndex = Math.random() < 0.5 ? 0 : 1
  orbitDirection = Math.random() < 0.5 ? -1 : 1
  const make = (index: number): BlobState => {
    const base = {
      points: createPoints(),
      angle: angle + index * separation,
      // Centers stay behind the cover: the anchor is the cover center,
      // and these radii keep the pair from wandering behind the text.
      radiusX: 5.5 + Math.random() * 4,
      radiusY: 7 + Math.random() * 5,
      baseScale: 0.92 + Math.random() * 0.2,
      rotDirection: index === 0 ? 1 : -1,
      breathPhase: Math.random() * Math.PI * 2,
      top: index === topIndex
    }
    return { ...base, pose: poseOnOrbit(base, Math.random() * 360) }
  }
  return [make(0), make(1)]
}

let [blob1, blob2] = createPair()

const blobPrimaryEl = ref<HTMLElement | null>(null)
const blobSecondaryEl = ref<HTMLElement | null>(null)
const blobRootEl = ref<HTMLElement | null>(null)

function applyPose(el: HTMLElement | null, blob: BlobState) {
  if (!el) return
  const { ox, oy, rot, sc, opacity } = blob.pose
  // Album-art-only has less room around a centered cover than the text
  // layout has behind its cover. Reduce the orbit there, so the pair
  // still rotates, exchanges positions, and spills past the art, but
  // the glow stays inside the screen with black around it.
  const orbitScale = isArtCentered.value ? 0.65 : isRegular.value ? 0.75 : 1
  el.style.transform = `translate(${(ox * orbitScale).toFixed(2)}vw, ${(oy * orbitScale).toFixed(2)}vh) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`
  el.style.opacity = opacity.toFixed(3)
  el.style.zIndex = blob.top ? '2' : '1'
  el.style.mixBlendMode = blob.top ? 'screen' : 'normal'
}

function logPose(reason: string) {
  const describe = (blob: BlobState) =>
    `angle=${Math.round(blob.angle % 360)} rot=${Math.round(blob.pose.rot % 360)} top=${blob.top}`
  console.log(
    `PlayThing blobs ${reason} primary ${describe(blob1)} secondary ${describe(blob2)} animate=${animate}`
  )
}

function renderPaths() {
  path.value = spline(blob1.points, 1, true)
  path2.value = spline(blob2.points, 1, true)
}

// Where the wander loop would put this point right now. A morph that
// ends while animation is running has to land here, not on the origin,
// or the next wander frame would snap the outline.
function wanderPosition(point: BlobPoint) {
  return {
    x: map(noise(point.noiseOffsetX, point.noiseOffsetX), -1, 1, point.originX - 20, point.originX + 20),
    y: map(noise(point.noiseOffsetY, point.noiseOffsetY), -1, 1, point.originY - 20, point.originY + 20)
  }
}

// Shortest signed turn from one rotation to another, so a morph never
// spins a blob the long way round.
function rotationDelta(from: number, to: number) {
  return ((((to - from) % 360) + 540) % 360) - 180
}

/**
 * Track change: morph both outlines and poses to a fresh arrangement,
 * positions, rotations, scales, and layering included. This replaces
 * the old 150ms fade to black and pop back, which read as a blink.
 * Colours are already interpolating through the CSS variables on the
 * same clock. A new track mid-morph retargets from the shapes
 * currently on screen. Z-order swaps at the midpoint, while the
 * opacities cross, so the exchange has no hard edge.
 */
function morphBlobs(duration: number) {
  if (morphAnimationId !== null) cancelAnimationFrame(morphAnimationId)
  morphAnimationId = null
  zTransition = null
  nextZSwapAt = 0
  const targets = createPair()
  if (animate && isPlaying.value) {
    targets.forEach((target) =>
      target.points.forEach((point) => Object.assign(point, wanderPosition(point)))
    )
  }
  const blobs = [blob1, blob2]
  const elements = [blobPrimaryEl.value, blobSecondaryEl.value]
  if (!duration) {
    blob1 = targets[0]
    blob2 = targets[1]
    renderPaths()
    applyPose(elements[0], blob1)
    applyPose(elements[1], blob2)
    morphing.value = false
    logPose('track')
    return
  }
  const from = blobs.map((blob) => ({
    points: blob.points.map((point) => ({ x: point.x, y: point.y })),
    pose: { ...blob.pose }
  }))
  let swapped = false
  morphing.value = true
  const start = performance.now()
  const frame = (now: number) => {
    const t = Math.min(1, (now - start) / duration)
    const eased = easeInOutCubic(t)
    if (t >= 0.5 && !swapped) {
      swapped = true
      blobs.forEach((blob, index) => (blob.top = targets[index].top))
    }
    blobs.forEach((blob, index) => {
      const target = targets[index]
      blob.points.forEach((point, i) => {
        point.x = from[index].points[i].x + (target.points[i].x - from[index].points[i].x) * eased
        point.y = from[index].points[i].y + (target.points[i].y - from[index].points[i].y) * eased
      })
      blob.pose = {
        ox: from[index].pose.ox + (target.pose.ox - from[index].pose.ox) * eased,
        oy: from[index].pose.oy + (target.pose.oy - from[index].pose.oy) * eased,
        rot:
          from[index].pose.rot +
          rotationDelta(from[index].pose.rot, target.pose.rot) * eased,
        sc: from[index].pose.sc + (target.pose.sc - from[index].pose.sc) * eased,
        opacity:
          from[index].pose.opacity +
          (target.pose.opacity - from[index].pose.opacity) * eased
      }
      applyPose(elements[index], blob)
    })
    renderPaths()
    if (t < 1) {
      morphAnimationId = requestAnimationFrame(frame)
      return
    }
    // Adopt the targets whole, orbit angles included, so the animate
    // loop continues from exactly where the morph landed.
    blob1 = targets[0]
    blob2 = targets[1]
    renderPaths()
    applyPose(elements[0], blob1)
    applyPose(elements[1], blob2)
    morphAnimationId = null
    morphing.value = false
    logPose('track')
  }
  morphAnimationId = requestAnimationFrame(frame)
}


function run() {
  if (animationId) cancelAnimationFrame(animationId)
  animationId = requestAnimationFrame(animateBlob)
}

function map(n: number, start1: number, end1: number, start2: number, end2: number) {
  return ((n - start1) / (end1 - start1)) * (end2 - start2) + start2
}

function animateBlob(currentTime: number) {
  if (currentTime - lastTime >= frameInterval && !morphing.value) {
    const elapsed = lastMotionTime ? Math.min(0.5, (currentTime - lastMotionTime) / 1000) : 0
    lastTime = currentTime
    lastMotionTime = currentTime
    renderPaths()

    if (animate && isPlaying.value) {
      for (const blob of [blob1, blob2]) {
        for (const point of blob.points) {
          Object.assign(point, wanderPosition(point))
          point.noiseOffsetX += noiseStep
          point.noiseOffsetY += noiseStep
        }
        // Real orbit and rotation, not noise wobble around a fixed
        // anchor. Both blobs travel the same direction, so they
        // exchange positions every half revolution.
        blob.angle += orbitDirection * ORBIT_DEGREES_PER_SECOND * elapsed
        const radians = (blob.angle * Math.PI) / 180
        blob.pose.ox = Math.cos(radians) * blob.radiusX
        blob.pose.oy = Math.sin(radians) * blob.radiusY
        blob.pose.rot += blob.rotDirection * ROTATION_DEGREES_PER_SECOND * elapsed
        blob.pose.sc =
          blob.baseScale * (1 + 0.035 * Math.sin(currentTime / 4200 + blob.breathPhase))
      }

      // Occasional layering exchange: opacities cross over 1.6
      // seconds and the z-order swaps at the midpoint.
      if (!nextZSwapAt) nextZSwapAt = currentTime + 18000 + Math.random() * 8000
      if (!zTransition && currentTime >= nextZSwapAt) {
        zTransition = {
          start: currentTime,
          from: [blob1.pose.opacity, blob2.pose.opacity],
          swapped: false
        }
      }
      if (zTransition) {
        const t = Math.min(1, (currentTime - zTransition.start) / 1600)
        if (t >= 0.5 && !zTransition.swapped) {
          zTransition.swapped = true
          blob1.top = !blob1.top
          blob2.top = !blob2.top
        }
        ;[blob1, blob2].forEach((blob, index) => {
          const target = zTransition!.from[index] === TOP_OPACITY ? BOTTOM_OPACITY : TOP_OPACITY
          blob.pose.opacity =
            zTransition!.from[index] + (target - zTransition!.from[index]) * easeInOutCubic(t)
        })
        if (t >= 1) {
          zTransition = null
          nextZSwapAt = currentTime + 18000 + Math.random() * 8000
          logPose('z-swap')
        }
      }
      applyPose(blobPrimaryEl.value, blob1)
      applyPose(blobSecondaryEl.value, blob2)
    }
  }

  // Self-terminating loop: only keep scheduling frames while the animation
  // is enabled, so a Raspberry Pi isn't doing constant work for nothing.
  if (animate) {
    animationId = requestAnimationFrame(animateBlob)
  } else {
    animationId = null
    lastMotionTime = 0
  }
}


function noise(x: number, y: number) {
  return noise2D(x, y)
}

function createPoints(): BlobPoint[] {
  const points: BlobPoint[] = []
  // how many points do we need
  const numPoints = 6
  // used to equally space each point around the circle
  const angleStep = (Math.PI * 2) / numPoints

  for (let i = 1; i <= numPoints; i++) {
    // x & y coordinates of the circle, with a random radius and a
    // slight angle jitter so each regeneration is a genuinely
    // different organic shape, not the same hexagon every track.
    const theta = i * angleStep + (Math.random() - 0.5) * 0.3
    const rad = 60 + Math.random() * 30

    const x = 100 + Math.cos(theta) * rad
    const y = 100 + Math.sin(theta) * rad

    points.push({
      x: x,
      y: y,
      originX: x,
      originY: y,
      noiseOffsetX: Math.random() * 1000,
      noiseOffsetY: Math.random() * 1000
    })
  }

  return points
}

function onTrackTransition(event: Event) {
  const duration = (event as CustomEvent<{ duration?: number }>).detail?.duration ?? 0
  morphBlobs(duration)
}

onMounted(() => {
  if (miscellaneousOption.value?.includes('animate-blur-spotlight')) {
    animate = true
  }
  document.addEventListener(TRACK_TRANSITION_EVENT, onTrackTransition)
  renderPaths()
  applyPose(blobPrimaryEl.value, blob1)
  applyPose(blobSecondaryEl.value, blob2)
  logPose('initial')
  if (animate) {
    run()
  }
})

// Entering or leaving album-art-only changes the box, anchor, blur,
// and orbit scale together. Give the transform the same 650ms as the
// box for that one move, instead of the 150ms drift smoothing.
watch(isArtCentered, () => {
  layoutMorphing.value = true
  if (layoutMorphTimer) clearTimeout(layoutMorphTimer)
  requestAnimationFrame(() => {
    applyPose(blobPrimaryEl.value, blob1)
    applyPose(blobSecondaryEl.value, blob2)
  })
  layoutMorphTimer = setTimeout(() => {
    layoutMorphing.value = false
    layoutMorphTimer = null
  }, 700)
})

watch(miscellaneousOption, (options) => {
  const shouldAnimate = options.includes('animate-blur-spotlight')
  if (shouldAnimate && !animate) {
    animate = true
    run()
  } else if (!shouldAnimate && animate) {
    animate = false
    if (animationId) cancelAnimationFrame(animationId)
    animationId = null
  }
})

onUnmounted(() => {
  document.removeEventListener(TRACK_TRANSITION_EVENT, onTrackTransition)
  if (animationId) cancelAnimationFrame(animationId)
  if (morphAnimationId !== null) cancelAnimationFrame(morphAnimationId)
  if (layoutMorphTimer) clearTimeout(layoutMorphTimer)
})
</script>

<style lang="scss" scoped>
#app {
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  background-color: #000;
  /* Keep the blob blend inside this background, never against the
     player layered above it. */
  isolation: isolate;
}

.blob {
  position: absolute;
  width: 55%;
  height: auto;
  z-index: 1;
  aspect-ratio: 1;
  filter: blur(100px);
  /* Smooth the per-frame transform updates into continuous drift,
     and ease the anchor shift when the art layout changes. */
  transition:
    transform 0.15s linear,
    opacity 0.15s linear,
    width 650ms cubic-bezier(0.22, 1, 0.36, 1),
    left 650ms cubic-bezier(0.22, 1, 0.36, 1),
    top 650ms cubic-bezier(0.22, 1, 0.36, 1),
    filter 650ms cubic-bezier(0.22, 1, 0.36, 1);
}

.blob-background--layout-morphing .blob {
  transition:
    transform 650ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.15s linear,
    width 650ms cubic-bezier(0.22, 1, 0.36, 1),
    left 650ms cubic-bezier(0.22, 1, 0.36, 1),
    top 650ms cubic-bezier(0.22, 1, 0.36, 1),
    filter 650ms cubic-bezier(0.22, 1, 0.36, 1);
}

/* During a track-change morph the transform is already eased frame by
   frame in JS. The drift transition on top would only lag it. */
.blob-background--morphing .blob {
  transition:
    width 650ms cubic-bezier(0.22, 1, 0.36, 1),
    left 650ms cubic-bezier(0.22, 1, 0.36, 1),
    top 650ms cubic-bezier(0.22, 1, 0.36, 1),
    filter 650ms cubic-bezier(0.22, 1, 0.36, 1);
}

.blob-path-primary {
  fill: var(--start-color, #2a2a2a);
}

.blob-path-secondary {
  fill: var(--end-color, #404040);
}

.blob-primary,
.blob-secondary {
  /* One shared anchor centered behind the cover. Per-track orbit
     offsets in the transform decide where each blob actually sits,
     so the pair is not always the same left/right arrangement.
     Blend and z-order are set per blob in JS: the top blob screens
     over the bottom one at full opacity, the bottom sits slightly
     dimmer, so which is on top actually reads. Screen between two
     opaque blobs would be commutative and a z swap invisible. */
  left: -5%;
  top: 8%;
}

/* Album art centered (no-text layout). Jared, 2026-12-15, after the
   first pass: too much blobs, they must not hit the edge of the
   screen. The box is tied to the cover size, centered on the same
   screen center, with a tighter blur and a reduced orbit. The mask is
   the guarantee behind the sizing: the glow fades to nothing inside
   an ellipse that stops short of every edge, whatever pose, shape,
   or cover colour a track draws, so a clear black margin remains. */
.blob-background--centered {
  -webkit-mask-image: radial-gradient(
    ellipse 47% 46.5% at 50% 50%,
    #000 76%,
    transparent 100%
  );
  mask-image: radial-gradient(ellipse 47% 46.5% at 50% 50%, #000 76%, transparent 100%);
}

.blob-background--centered .blob-primary,
.blob-background--centered .blob-secondary {
  width: var(--blob-art-only-size);
  left: calc(50% - (var(--blob-art-only-size) / 2));
  top: calc(50% - (var(--blob-art-only-size) / 2));
  filter: blur(80px);
}

/* Text layouts: box tied to the regular cover and centered on it,
   with the same edge guarantee as art-only. The ellipse stops inside
   every screen edge and before the text column, but only just: at
   23% with a 1.18 box the glow spilled top and bottom and was
   clipped to nothing at the sides, so the cover sat in a vertical
   smear (qa2-player). The wider box puts real glow in both gutters
   and the mask still ends short of the type. */
.blob-background--regular {
  -webkit-mask-image: radial-gradient(
    ellipse 24% 46% at calc(var(--page-margin) + (var(--art-regular-size) / 2)) 50%,
    #000 72%,
    transparent 100%
  );
  mask-image: radial-gradient(
    ellipse 24% 46% at calc(var(--page-margin) + (var(--art-regular-size) / 2)) 50%,
    #000 72%,
    transparent 100%
  );
}
.blob-background--regular .blob-primary,
.blob-background--regular .blob-secondary {
  width: calc(var(--art-regular-size) * 1.32);
  left: calc(var(--page-margin) + (var(--art-regular-size) / 2) - (var(--art-regular-size) * 0.66));
  top: calc(50% - (var(--art-regular-size) * 0.66));
  filter: blur(80px);
}

/* Controls up in art-only: the glow follows the cover up the stack,
   so a bright lobe does not sit behind the controls. The mask stays
   fixed to the screen. */
.blob-background--controls-up .blob-primary,
.blob-background--controls-up .blob-secondary {
  top: calc(50% - (var(--blob-art-only-size) / 2) - var(--art-only-stack-shift));
}

/* Text-only has no cover to absorb the glow, and no cover column to
   confine it either: kept at the regular geometry it was a dim ball
   in the left third of an empty screen. It spreads across the frame
   instead, dimmer and softer. Brightness is the legibility bound:
   two screened blobs at 0.26 cannot lift the page past about 45%
   grey even for a white cover, so white type keeps 3.4:1 or better
   at the brightest point of the glow. */
.blob-background--text-only {
  -webkit-mask-image: radial-gradient(ellipse 36% 47% at 38% 52%, #000 68%, transparent 100%);
  mask-image: radial-gradient(ellipse 36% 47% at 38% 52%, #000 68%, transparent 100%);
}

.blob-background--text-only .blob-primary,
.blob-background--text-only .blob-secondary {
  width: calc(var(--art-regular-size) * 1.75);
  left: calc(38% - (var(--art-regular-size) * 0.875));
  top: calc(52% - (var(--art-regular-size) * 0.875));
}

.blob-background--text-only .blob {
  filter: blur(110px) brightness(0.26);
}

svg {
  width: 100%;
  aspect-ratio: 1;
}
</style>
