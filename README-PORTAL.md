# PlayThing-Portal

PlayThing (Jared's lightweight Spotify Now Playing screen) grown into the
Portal+ kitchen/dining hub: Spotify controls + device picker, Music
Assistant Sonos groups + local library, and presence-tier UI — all in
PlayThing's original design language. No Kiosk Satellite, no Home
Assistant dashboards, no root required.

Original PlayThing: https://github.com/jaredzimmerman/PlayThing
This folder is a working copy; the pristine clone stays in `../PlayThing`.

## Live status — 2026-12-12

Installed and verified live on Jared's Portal+ (2nd-gen `cipher`, Android 10, build `4051392000021050`, patched, GhostLock permanently closed; plain ADB sideloading works, OTA packages disabled). Wrapper APK installed, landscape, serving from the mini at `http://192.168.50.153:4173`.

- Spotify wired: developer app "PlayThing-Portal", Premium Duo, real now-playing and recents. Refresh token lifetime 180 days, desktop re-authorize around June 2027.
- Music Assistant wired: long-lived token in Portal Settings, real Sonos rooms in the picker, real local library. **Publish IP fix:** MA's stream server auto-detected the OrbStack VM address (192.168.139.2), unreachable from Sonos, so playback failed with no content until `streams.publish_ip` was set to the mini's LAN address (192.168.50.153). Playback verified live Dec 12: Dining Room and Loft both played, volume and grouping verified, state restored after.
- Tiled layout and its calendar pane deleted outright Dec 12 at Jared's direction; no Layout setting remains.
- Recents album gaps fixed and measured live (72px section gap, 36px album gaps). Progress bar is album-colored via `--progress-color` (Match keeps white, since the background already is the album color), verified live on real album art.
- Muse sideloaded (v19.0.0.18.147, signer verified) and signed in as Indigo Karasu.
- Still open: face-size calibration for the under-2-ft close tier, Car Thing decision (Mira vs skip).

## Run it (Mac mini)

```sh
npm install
npm run build
npm run preview -- --host 0.0.0.0 --port 4173
```

Or for development: `npm run dev -- --host 0.0.0.0`.

**Demo mode is on by default** (no Spotify token / no MA server needed):
fake now-playing, fake Sonos rooms (Loft, Living Room, Bedroom Wall,
Bathroom, Dining Room, Bedroom Bookshelf), fake local library. Every
screen is previewable. Turn it off in Settings → Demo, or set
`VUE_APP_DEMO_MODE=false`.

## How the Portal+ displays it

Installed Dec 12, 2026; the notes below are the record of how it went.

- Host the built app on the Mac mini (above), reachable on the LAN.
- On the Portal+, display it fullscreen via a small Android WebView
  wrapper APK sideloaded over ADB (Settings → Debug → ADB Enabled), or
  Fully Kiosk / Immortal pointed at the mini's URL. Portal's WebView is
  Chromium 131 (frozen) — Vue 3 + this app's CSS/JS are compatible;
  avoid newer web APIs in future edits.
- No Google Mobile Services are needed: Spotify auth is the Web API
  OAuth flow PlayThing already uses; Music Assistant is plain
  WebSocket/HTTP on the LAN.
- The Android wrapper is also where presence sensing lives (below).

## Sideload readiness (install day, after Dec 10)

Goal state: Portal+ accepts `adb install` of arbitrary APKs. This uses
Meta's official debug path — no root, no bootloader unlock — and is
unaffected by the Nov 2026 firmware build that patched the GhostLock
root-kit route. Community reports (r/FacebookPortal, Dec 2026) confirm
the same path still works for sideloading regular Android apps
(e.g. Meta Muse via Immortal's catalog).

1. Complete Portal OOBE / Meta account sign-in (cannot be bypassed).
2. Settings → Debug → **ADB Enabled** → on. Accept the RSA fingerprint
   prompt on first `adb connect` from the Mac/mini.
3. Tooling: `adb` must be installed on the machine physically USB-
   connected to the Portal (MacBook or Mac mini — the VM has no adb
   and no USB access). `brew install android-platform-tools` on macOS.
4. Verify: `adb devices` shows the Portal; `adb shell getprop
   ro.build.fingerprint` records gen + build (also settles the
   root-kit eligibility question — 2nd-gen rootable builds end
   `55900018050`).
5. Install route A (ours): `adb install` the WebView wrapper APK
   (or Fully Kiosk) pointed at the mini's PlayThing-Portal URL.
   Route B (fallback catalog): `adb install` Immortal, then sideload
   apps from its built-in store.
6. Smoke test: launch wrapper → demo mode renders all screens →
   presence bridge responds (`window.PlayThingPresence`).

Known limits: no Google Mobile Services (apps needing Play
Services/Firebase will fail or degrade); third-party camera is 720p
via Camera2; WebView frozen at Chromium 131. **No split-screen /
multi-window**: Portal's appliance SystemUI has no tiling mode
(`GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN` returns false, device-verified
by PortalDevKit) and the bootloader is locked, so Android can't be
upgraded to add it. Side-by-side layouts must be drawn inside one
app. PlayThing-Portal had such a layout (Tiled, with a calendar/weather
pane); Jared asked for it to be removed on 2026-12-12 and it was
deleted outright, code and Settings option included. Floating overlays
(TYPE_APPLICATION_OVERLAY) are the other single-app trick.

## Tiled layout (removed 2026-12-12)

Removed at Jared's direction: the Tiled (music + ambient) layout, its
calendar/weather pane, `TiledPlayer.vue`, `AmbientPanel.vue`, and
`src/services/ambient.ts` are deleted, and Settings has no Layout
section. The player is Standard fullscreen only.

## Environment variables

See `.env.sample`. Names only — never commit real values.

| Variable | Purpose |
| --- | --- |
| `VUE_APP_SP_CLIENT_ID` | Spotify app client ID (existing PlayThing; PKCE public identifier, not a secret) |
| `VUE_APP_SP_REDIRECT_URI` | Registered Spotify redirect URI (default: page origin; see "Spotify auth on the Portal") |
| `VUE_APP_POLLING_INTERVAL_MILLISECONDS` | Spotify playback poll interval (parsed as number, floor 2000, default 5000) |
| `VUE_APP_DEMO_MODE` | `true` (default) = fake data, no live services |
| `VUE_APP_MA_BASE_URL` | Music Assistant base URL, e.g. `http://mac-mini:8095` |
| `VUE_APP_MA_TOKEN` | MA long-lived token (MA UI → Settings → Profile) |
| `VUE_APP_PRESENCE_TIERS` | Presence-tier UI on/off (default on) |
| `VUE_APP_ANIMATE_PRESENCE` | Tier morph animation on/off (default on) |
| `VUE_APP_PRESENCE_WS_URL` | Optional presence websocket (see below) |

MA base URL + token can also be set in Settings → Music Assistant
(persisted in the browser's local storage on the Portal).

## Music Assistant API used

Transport: WebSocket `ws://<host>:8095/ws` (primary) with HTTP
`POST /api` fallback. Auth is in-band: after the server's first
ServerInfo frame, send command `auth` with `{token, device_name}`.
HTTP fallback uses `Authorization: Bearer <token>`. Sources:
music-assistant.io/api (official examples: `/api`, Bearer token,
`player_queues/play_media`, `music/albums/album_tracks`,
`music/search`-family commands) and the MA server API research notes
(command reference + Player/MediaItem models + `auth` flow).

Commands implemented (`src/services/musicAssistant.ts`,
`src/stores/musicAssistant.ts`):

- `players/all` — list Sonos/MA players
- `players/cmd/set_members` `{target_player, player_ids_to_add, player_ids_to_remove}` — group/ungroup (fallback: `players/cmd/group` / `players/cmd/ungroup`)
- `players/cmd/volume_set` `{player_id, volume_level}`
- `player_queues/get_active_queue` `{player_id}` — resolve queue (queue_id == player_id unless grouped, per MA docs)
- `player_queues/play_media` `{queue_id, media, option:"replace"}` — play library item
- `player_queues/play`, `pause`, `next`, `previous`, `shuffle`, `repeat` — transport when MA is the active source
- `music/artists/library_items`, `music/albums/library_items`, `music/tracks/library_items` — local library browse
- `music/albums/album_tracks`, `music/artists/artist_albums` — drill-in
- `music/search` `{search_query, media_types, limit, library_only}` — search
- `music/browse` `{path}` — generic folder fallback
- Events: `player_updated` keeps the speaker list live

**Verified against Jared's live MA on 2026-12-12:** artwork uses
`imageproxy/{proxy_id}?size=512&fmt=jpg` (the legacy
`?path=…&provider=…` form 400s); `players/cmd/set_members`
groups/ungroups on the Sonos provider; `players/cmd/volume_set`,
`player_queues/play_media`, `play`/`pause`, and
`player_queues/get_active_queue` all exercised live with real queue
state. HTTP `POST /api` is CORS-blocked from the Portal WebView, so
the WebSocket transport is the only working path; `command()` awaits
the in-flight WebSocket connect before falling back. Fire-and-forget
commands return JSON `null`, not a result object. There is no Spotify
provider in this MA install, so Spotify on the Portal works through
Web API polling only and the Portal is not a Spotify Connect device.

Spotify additions (`src/stores/spotify.ts`): `player.getAvailableDevices()`
+ `player.transferPlayback([id], true)` from `@spotify/web-api-ts-sdk`,
wired to the existing `currentDeviceID` tracking. Note: Sonos grouping
goes through Music Assistant, not Spotify transfer (Spotify's transfer
endpoint is restricted for Sonos).

## Presence tiers

| Tier | Meaning | PlayThing state |
| --- | --- | --- |
| `away` | Nobody detected | Album art only (`textOption: none`), controls hidden |
| `near` | Person present / getting near | Title + album (regular layout), controls hidden |
| `close` | Person < ~2 ft | Title + album, playback controls shown |

Inputs, in priority order (`src/stores/presence.ts`):

1. **Android wrapper bridge** — the wrapper calls:
   ```js
   window.PlayThingPresence.setPresence('away' | 'near' | 'close', faceSize?)
   window.PlayThingPresence.setPresent(true | false, faceSize?)
   // or: dispatchEvent(new CustomEvent('plaything-presence', {detail: {present, faceSize}}))
   ```
   `faceSize` = face bounding-box width as a fraction of frame width.
   `faceSize >= Settings.faceCloseThreshold` (default 0.35) ⇒ `close`.
2. **Presence websocket** (`VUE_APP_PRESENCE_WS_URL` / Settings):
   JSON `{present: bool}` or `{state: "on"|"off"}` or plain `on`/`off` —
   e.g. a bridge exposing the portal-ha-bridge "Portal Presence" binary
   sensor. (Browsers can't speak raw MQTT; bridge it to WS.)
3. **Touch** — any tap bumps to `close` temporarily.
4. **Demo simulator** — keys `1`/`2`/`3`, on-screen control, auto-cycle.

Hysteresis: upgrades apply immediately; downgrades wait for linger
timers (close→near after 10s with no close signal, near→away after 60s
with no presence; both adjustable in Settings) so tiers don't flicker.

### Sensing reality (verify on hardware after Dec 10)

- Portal Presence is **binary only**: Meta's PresenceManager emits a
  face-detection heartbeat roughly every 30s while a person is present
  (readable via READ_LOGS logcat, as portal-ha-bridge does). There is
  no distance value. Expect up to ~30s latency on `near`.
- Motion detection (Camera 0 frame-diff, as in portal-ha-bridge) is a
  faster binary trigger for `near` — good complement to the heartbeat.
- **`close` (< ~2 ft) must be estimated in the wrapper** from Camera2
  face bounding-box size. Calibration plan: log `faceSize` at known
  distances (1ft / 2ft / 4ft / 8ft) on the actual Portal+, then set
  `faceCloseThreshold` so 2ft crosses it. Until calibrated, touch is
  the reliable `close` trigger.

## Animation spec (presence morphs)

One shared system (`src/utils/tierMorph.ts`), extending PlayThing's
existing 0.5s fade-up language:

- **Duration:** 550ms for all tier morphs. **Easing:**
  `cubic-bezier(0.22, 1, 0.36, 1)` (easeOutQuint family).
- **Album art:** FLIP — measure rect before layout change, invert with
  `translate + scale` transform, animate to identity. Transform +
  opacity only; no layout animation.
- **Title/artist:** slide up 20px + fade in, delayed 80ms behind art.
- **Controls / progress:** slide up 20px + fade in, delayed 140ms
  (same direction/distance as PlayThing's `fade-up`).
- **Background:** Blur/Match/Spotlight are not remounted on tier change,
  so they crossfade/rotate continuously — no snap.
- **Interruptible:** a new tier mid-animation cancels the running
  animation and retargets from the current visual rect — never jumps.
- **Reduced motion:** `prefers-reduced-motion` disables morphs;
  Settings → Presence → "Animate presence transitions" (default on)
  does the same manually.

Demo: Settings → Demo → "Auto-cycle presence tiers" (or `?cycle=1`)
cycles away → near → close → near → away every 4s. `?tier=away|near|close`
forces a tier; `?view=picker|library` opens an overlay (used for the
preview screenshots in `../preview/`).

## Design refinement (2026-11-27 pass)

Jared's review of the first demo ("text flows off screen, no grid,
things don't line up, mix of fonts, too dense") drove a refinement
pass that keeps PlayThing's own design language and fixes the system
underneath it. Tokens live in `src/styles/global/variables.scss`;
PlayThing's originals are preserved and marked.

- **One font:** Inter Variable bundled locally
  (`@fontsource-variable/inter`, imported in `src/main.ts`), so every
  screen renders in Inter on any device — including the Portal, whose
  WebView has no Inter and no Google Fonts access. `--font-body` is
  `'Inter Variable', Inter, -apple-system, 'Segoe UI', sans-serif`.
  This replaces the original split (body declared "Source Sans Pro"
  via a `@font-face` with no `src`, while every component hard-coded
  `Inter`) that produced serif fallbacks wherever Inter was absent.
  Weights follow PlayThing's usage: 700 track titles, 500 artists,
  600 uppercase labels (0.1em tracking), 400 body, 900 headings.
- **One grid:** `--page-margin: clamp(2rem, 3.5vw, 4.5rem)` is the
  single page margin on every screen (now playing, picker, library,
  settings, pills). Spacing is an 8pt scale (`--space-1..8` =
  8/16/24/32/48/64px) alongside PlayThing's original
  `--spacing-m/l/xl`. Now Playing is a two-column grid (art | text),
  controls aligned to the text column; picker rows are fixed
  name/state/action columns with a reserved caret slot so names never
  shift; library is equal `auto-fill` columns with one gap token;
  settings labels share one left edge via a fixed caret slot.
- **Type scale (clamp-bounded, nothing can overflow):**
  `--type-track: clamp(2.5rem, 4.2vw, 5rem)`, `--type-artist:
  clamp(1.5rem, 2.2vw, 2.75rem)`, `--type-screen-title:
  clamp(1.75rem, 2vw, 2.5rem)`, `--type-section`, `--type-row`,
  `--type-row-sub`, `--type-label: .875rem`, `--type-body: 1.125rem`.
  Track/artist get 2-line clamp + ellipsis + balanced wrapping.
  Settings' text-size options map onto the same clamps
  (`src/stores/app.ts`). Verified at 2160×1440, 1920×1080, 1600×1067 —
  see `../preview-v2/`.
- **Density:** rows are 76px (`--row-height`) with 56px minimum touch
  targets (`--touch-min`), hairline separators
  (`--color-hairline`), muted text `#5c5c5c` (`--color-text-muted`,
  PlayThing's de facto muted). Spotify devices in the picker are a
  collapsed secondary section (one tap to expand) so Sonos rooms —
  the primary control — own the screen.
- **Control icons:** rendered at their native 88px. The
  Shuffle/Back/Next/Repeat SVGs carry `width/height=88` with no
  `viewBox` in the rendered DOM, so any other CSS size crops them
  instead of scaling — don't resize `.controls svg` without adding
  viewBoxes first.
- Presence tiers and FLIP morphs are unchanged and re-verified on the
  new grid (`../preview-v2/presence-cycle.gif` / `.mp4`).

## Design refinement v3 — 10-foot scale pass (2026-11-27)

Jared's review of v2 ("doesn't feel like you're using the screen size
effectively, everything feels very small, some of the type is
literally too small to read") drove a scale pass. This is a 10-foot
UI: a 14–15.6" Portal+ in a kitchen/dining room, read from 2–10 ft.
The v2 grid, tokens, and bundled Inter stay; everything scales up.

- **Type floor:** no visible text below 1.5rem (24px) at 2160px wide.
  Every step is vw-scaled via clamp so it stays proportional at
  1600px. Computed sizes (2160 / 1600): track 125px / 93px
  (`clamp(3.5rem, 5.8vw, 8rem)`), artist 60px / 48px
  (`clamp(2.25rem, 3vw, 3.75rem)`), screen title 56px / 42px,
  section 40px / 32px, row 43px / 32px, row-sub 36px / 27px,
  label 30px / 24px (`clamp(1.5rem, 1.5vw, 1.875rem)` — VOLUME,
  IDLE/PLAYING, PLAYING TO, tabs, both pills), body 32px / 26px.
  Verified by computed-style audit: smallest visible text on any
  screen is 30px at 2160×1440 and 24px at 1600×1067. Settings'
  text-size options map onto the same scale (`src/stores/app.ts`):
  small 4vw/5rem max, medium 5.8vw/8rem, large 6.8vw/9.5rem,
  extra-large 8vw/11rem.
- **Muted contrast:** `--color-text-muted` lightened from PlayThing's
  `#5c5c5c` (~3.5:1 on black) to `#9a9a9a` — same role, legible
  across a room. All other PlayThing tokens unchanged.
- **Art dominates:** regular layout art is `clamp(24rem, 58vmin,
  60rem)` (~58% of viewport height; was 36vmin/600px max), art-only
  (away tier) is 78vmin (was 62vmin), near full height. The text
  column lost its 45rem cap — the grid column is the constraint.
  Page margin tightened to `clamp(2rem, 3vw, 4rem)`.
- **Rows & targets:** `--row-height` 76px → 104px, `--touch-min`
  56px → 72px. Picker state/volume columns widened for the bigger
  labels; group buttons 72px. Library grid `minmax(20rem, 1fr)` =
  5 covers across at 2160px, 4 at 1600px (was 7 small). Settings
  rows use the full 104px row height.
- **Controls:** touch targets 112px; Play/Pause (the only icons that
  scale — viewBox, no fixed size) render at 120px. Shuffle/Back/
  Next/Repeat stay at their native 88px (see the v2 note above —
  resizing crops them). Progress bar thickened to
  `clamp(0.875rem, 1.6vh, 1.5rem)`.
- Overflow audit clean at both sizes (only the hidden off-screen
  Recents Splide track, clipped by design). Presence tiers + FLIP
  morphs re-verified on the new sizes — see `../preview-v3/`
  (12 screenshots + `presence-cycle.gif` / `.mp4`, 9.4s).

## Design refinement v4 — icons, contrast floor, audit (2026-11-28)

- **Control icons fixed properly.** Root cause of the v2/v3 "resizing
  crops them" finding: the Shuffle/Back/Next/Repeat SVGs carried
  `width/height="88"` alongside their viewBox, so SVGO (via
  vite-svg-loader) stripped the viewBox from the rendered DOM — and
  the glyphs only occupied ~45% of the 88 box, so they looked
  half-size next to Play/Pause. Fix: removed the fixed width/height
  attrs and normalized every secondary icon to a 64×64 viewBox
  centered on its glyph's optical center (Back/Next `16.25 16.5 64
  64`, Shuffle `15.5 16.23 64 64`, Repeat `16.5 16 64 64`; the -1/-2
  state variants share their base icon's viewBox so nothing jumps
  on toggle). CSS now scales glyphs: Back/Next render in a 104px
  box (glyph 59×63px), Shuffle/Repeat in 92px (glyph 68×57px),
  Play/Pause 120px (glyph 110px) — per-glyph optical sizes, one
  centerline, 24px gaps, 112px touch targets. Inactive
  Shuffle/Repeat opacity raised 0.5 → 0.65.
- **Controls contrast floor.** `--controls-color` (album-derived,
  black-oled background mode) now has
  a legibility floor in `src/utils/colors.ts`: the color is mixed
  toward white in 8% steps until its WCAG contrast against black
  reaches 4.5:1 (hue character kept; colors already above the
  floor pass through unchanged). The progress bar has its own
  `--progress-color` since 2026-12-12, album-derived per background
  (Match keeps white, since the background already is the album
  color). The old adjuster only nudged very dark colors by 25–75%.
  Evidence on the demo cover: v3 rendered
  rgb(139,33,136) at 2.67:1; v4 renders rgb(153,112,152) at
  5.13:1.
- **Demo presence pill moved** from bottom-right (overlapped the
  away-tier progress bar at 1600 wide) to top-right, mirroring the
  device pill. In the away tier it nudges up 24px so its bottom
  edge clears the tall art-only layout.
- **Audit fixes:** library "CHANGE" button and the settings button
  now have 72px touch targets (were ~44–51px and 48px); presence
  pill buttons 64px → 72px; settings gear icon 24px → 32px.
- **1920×1080 verified** (Portal+ 1st gen) as a third capture size:
  nothing breaks; smallest text 28.8px there. Overflow audit clean
  at all three sizes (only the hidden off-screen Recents Splide
  track, clipped by design); type floor still met (30px @2160 /
  24px @1600); Inter Variable on all 18 captures. Presence morphs
  re-verified on the final layout — see `../preview-v4/`
  (18 screenshots in `2160/`, `1920/`, `1600/` +
  `presence-cycle.gif` / `.mp4`, 9.4s).

## Spotify auth on the Portal

Spotify only accepts pre-registered redirect URIs, and only https (or
http loopback `127.0.0.1`). The Portal loads this app from the mini's
LAN origin, which Spotify will reject as a redirect URI — so the
default `window.location.origin` cannot complete login on the Portal
(100x-judge round 1, F3). The redirect URI is now configurable via
`VUE_APP_SP_REDIRECT_URI`. Viable routes at install time, in order:

1. Serve the app to the Portal from an https origin (e.g. a TLS reverse
   proxy on the mini), register that origin in the Spotify app, and set
   `VUE_APP_SP_REDIRECT_URI` to it.
2. Authorize once on a desktop browser at a registered origin, then
   transfer the SDK's stored token (browser local storage) to the
   Portal's browser profile; refresh tokens then keep the session alive.

Either way this is an install-day step for Jared (Spotify app settings
+ Premium account). Demo mode and MA-only use (Settings is never gated
behind Spotify login) work without it.

## Still needs Jared

- Face-size calibration session for the `close` tier (above).
- Car Thing decision: Mira desk accessory or skip.
- Spotify re-authorize around June 2027 (180-day refresh token lifetime).
