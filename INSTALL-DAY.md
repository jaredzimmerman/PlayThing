# Install day — PlayThing-Portal on Portal+

Runbook for the USB session (Portal+ plugged into a Mac). Install
completed Dec 12, 2026; this file is now the record of the completed
install, not a plan. The only live steps were the fingerprint check,
hosting the app, and the `adb install`.

## What is ready

- **Web app**: `~/workspace/portal-carthing/PlayThing-Portal` — builds
  green, smoke 14/14, demo mode default ON (renders every screen with
  zero live services). Live since Dec 12, 2026 with real Spotify and
  Music Assistant data; see README-PORTAL.md, "Live status".
- **Wrapper APK**: `~/workspace/portal-carthing/wrapper/dist/plaything-portal-1.0.0-debug.apk`
  (17 KB, package `com.indigo.playthingportal`, v1.0.0, minSdk 28 /
  targetSdk 29, signed debug key — sideloading only).
  SHA-256: `9474eefec05c5c0dac98675b2fbf9f5d566f4fd73987b2d14ae80719f61893d9`
  (landscape build, installed Dec 12, 2026; the earlier SHA
  `2f95d3fc…` was the portrait build, replaced the same day).
- **Rebuild**: `cd ~/workspace/portal-carthing/wrapper && ./build.sh debug`
  (needs JDK 21 + the SDK in `~/workspace/tools/`; see `wrapper/README.md`).

## 0. Before the session

- Portal+ OOBE / Meta account sign-in complete (cannot be bypassed).
- Decide which Mac the Portal plugs into: MacBook Air or Mac mini.
  The VM has no adb and no USB access, so `adb` must run on that Mac.
- Note the mini's LAN IP (`hostname -I` on the mini, or check the
  router). The wrapper defaults to `http://mac-mini:4173` — if that
  hostname does not resolve from the Portal, use the IP instead
  (long-press in the wrapper to change the URL, or launch with the
  URL extra — step 5).

## 1. Install adb on the Mac

```sh
brew install android-platform-tools
adb version
```

## 2. Enable ADB on the Portal+

Settings → Debug → **ADB Enabled** → on. Plug the Portal into the
Mac with a USB data cable. Accept the RSA fingerprint prompt on the
Portal the first time `adb` connects.

```sh
adb devices
# expect: <serial>    device
```

If the device shows `unauthorized`, re-check the prompt on the Portal
screen (tap "Allow", optionally "always allow from this computer").

## 3. Fingerprint check (record the answer)

```sh
adb shell getprop ro.build.fingerprint
adb shell getprop ro.product.model
adb shell getprop ro.build.version.release
adb shell getprop ro.build.version.sdk
```

This settles: Portal+ generation (15.6" 1st gen, Android 9 / API 28,
vs 14" 2nd gen, Android 10 / API 29) and the firmware build.
Root-kit eligibility: 2nd-gen builds ending `55900018050` are still
rootable via GhostLock; the Nov 2026 build `3051392000021050` patches
it permanently. The wrapper app is ADB-only and works either way —
this only matters if root/kiosk provisioning is ever wanted.

Also check the Portal did not take the patched OTA while away:
if the fingerprint shows the new build, the GhostLock window is closed.

## 4. Host the app on the mini

On the Mac mini (in `~/workspace/portal-carthing/PlayThing-Portal`
— copy the folder over if it is not already there):

```sh
npm install
npm run build
npm run preview -- --host 0.0.0.0 --port 4173
```

Verify from another machine on the LAN (or the Portal's browser):

```
http://<mini-IP>:4173/
```

Demo mode is on by default, so the screens render with fake
now-playing / fake Sonos rooms / fake library — no Spotify or
Music Assistant needed for this check. Keep this server running
while the Portal is in use (or set it up as a persistent service
later; for install day, a foreground terminal is fine).

## 5. Install the wrapper APK

```sh
adb install -r ~/workspace/portal-carthing/wrapper/dist/plaything-portal-1.0.0-debug.apk
# expect: Success
```

Launch it (default URL `http://mac-mini:4173`):

```sh
adb shell am start -n com.indigo.playthingportal/.MainActivity
```

To point at a different URL on first launch (e.g. the mini's IP):

```sh
adb shell am start -n com.indigo.playthingportal/.MainActivity \
  --es url http://<mini-IP>:4173
```

Or after launch, **long-press anywhere** in the wrapper to open
Settings and type the URL (saved on-device; survives restarts).

Fallback if the wrapper has any problem: install Immortal and point
it at the same URL, or Fully Kiosk. The wrapper is the preferred
route because it owns the presence bridge.

## 6. First-run verification checklist

- [ ] Wrapper opens fullscreen, no system bars, screen stays on.
- [ ] Demo now-playing renders: album art, track, artist, progress.
- [ ] Presence tiers: press keys `1` / `2` / `3` on a connected
      keyboard (demo simulator) — away = art only, near = + title,
      close = + controls. Or triple-tap the screen to cycle tiers.
- [ ] Touch the screen → controls appear (touch bumps to `close`).
- [ ] Speaker picker opens: 6 Sonos rooms listed (fake data in demo),
      group/ungroup controls present.
- [ ] Library browse opens: artists/albums/tracks (fake data in demo),
      search filters as you type.
- [ ] Settings opens; Demo toggle visible; layout Standard (default).
- [ ] Long-press → settings dialog → change URL → Save & reload works.
- [ ] `adb logcat -s PlayThingPortal` shows page console messages
      (useful if a screen is blank).
- [ ] Rotate-free check: Portal+ is landscape 2160x1440; the wrapper
      locks landscape and the app is built for it.

Live verification Dec 12, 2026: all of the above checked on the real
Portal with live Spotify and MA data, plus Recents idle, library cold
start, covers, all six backgrounds, presence tiers on video, and a
live playback test (Dining Room and Loft both played). See
README-PORTAL.md, "Live status".

If a screen is blank: check the mini's preview server is still
running and reachable from the Portal (`adb shell ping <mini-IP>`),
then check logcat.

## 7. Still missing — only Jared can supply

- **Face-size calibration** (~10 min, on hardware): log face
  bounding-box size at 1 / 2 / 4 / 8 ft and set
  Settings → Presence → close threshold so 2 ft crosses it. Until
  then, touch is the reliable `close` trigger. (Portal presence is
  binary-only; there is no distance value — see README-PORTAL.md.)

Done Dec 12, 2026: Spotify Premium + app client ID wired (token
transferred via seed page, re-authorize ~June 2027); MA long-lived
token created and set in Portal Settings; live playback tested and
passing (see README-PORTAL.md, "Live status").

## 8. Known limits (by design)

- No Google Mobile Services on Portal; apps needing Play Services
  will fail — PlayThing-Portal needs none.
- Portal WebView is frozen Chromium 131; avoid newer web APIs.
- No OS split-screen / multi-window on Portal (device-verified). The
  in-app Tiled layout was removed 2026-12-12 at Jared's direction.
- Third-party camera is 720p via Camera2; presence `close` tier is
  a face-size estimate, not a distance sensor.
