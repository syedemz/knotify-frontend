# Phase 18 brainstorm — Major features (Google sign-in, real photos with blur/avatar privacy, ID document page, Social tab)

## 2026-12-13 13:16 brainstorm

Inputs: `implementationplan/phase-18-major-features.md` (context_summary + 17 stories),
`knotify-backend/docs/architecture/api-phase-16.md`, backend phase 16 PRD + `context.md`,
the frontend `src/` tree, and `gh run list` on the backend repo.

### Pre-flight state

- Phases 1–17 are `done: true`; phase 18 is `ready: true` (uncommitted flip in the index).
- Backend phase 16 group A (#264) and group B (#265) are merged and **deployed to dev**
  (deploy runs 49091464774 and 49100151929 green). Every `backend:16.x` dependency in
  this PRD is `done: true` **except 16.F1.4**.
- Cross-repo `backend:` entries in `depends_on` follow the phase 17 convention; treated as
  external gates, not intra-phase story ids.

### Blocking findings (should be fixed in the PRD before dispatch)

1. **18.F7.1 depends on `backend:16.F1.4`, which the backend owner DEFERRED (LATER)** on
   2026-12-13 (Plus → Essentials plan move, "does not block phase completion"). As
   written, the phase-closing story can never become eligible. Drop the dependency (or
   replace it with `backend:16.F1.3`, the Google pre-sign-up trigger, which is what F7.1
   actually exercises).

2. **Avatar source path is wrong/ambiguous (18.F2.1).** `KhandarDemo/app/assets/stockImages/`
   does not resolve from the workspace. Real location:
   `C:\Users\syede\KhandarAppAWS\KhandarApp\KhandarDemo\app\assets\stockImages\{Male,Female}`
   (17 + 12 PNGs, confirmed). Put the absolute path in the AC so the subagent does not hunt.

3. **Dev is already serving the new photo contract; the current app is degraded on dev
   right now.** Group A removed `photo_url` / `chosen_profile_avatar` from deck, search,
   bookmarks, blocks, username lookup, friends, profile by id and profile/me, and renamed
   `actor_photo_url` → `actor_display_photo` on notifications. 24 non-test files in `src/`
   still read those fields, so every surface on a dev build currently falls back to the
   default picture, and `PATCH /v1/profile/me` silently ignores `chosen_profile_avatar`
   (an avatar picked at registration today is lost). Not a PRD defect, but it means
   F2.2 + F2.3 should land quickly and the PRD should state it so nobody "fixes" it ad hoc.
   F2.2's types AC should explicitly name `actor_display_photo` (notifications) and the
   deck/search `results[].display_photo` so the rename is not missed.

### Stories that need the owner's hands (conflicts with the "minimal user input" execution model)

Subagents can drive the Android emulator (`expo run:android`), not a physical phone,
not a second device, and not an interactive Google login. These ACs cannot be met by a
subagent alone:

4. **18.F6.1** — "on a real phone", "memory after 30 reels on the test phone". Proposal:
   subagent runs the prototype on the emulator and records swipe/autoplay/time-to-play
   there; the owner repeats on the physical phone and the result is appended to this file.
   The fallback decision should be made on the emulator result unless the owner's run
   disagrees.
5. **18.F1.1** — "first real dev test of linking, log the exact error text". Needs a real
   Google account and the owner. Also blocked by an **open owner action in the backend**:
   the Cognito `idpresponse` redirect URI must be added to the Google OAuth client in
   Google Cloud Console (backend `context.md` Active blockers, 16.F1.2 (c)); until then
   every Google login fails with `redirect_uri_mismatch`. Proposal: subagent ships the code
   with unit tests and the loose match; the "record the real text" ACs become an owner
   checkpoint at the end of F1.1 (or move into F7.1).
6. **18.F6.3** — "if the embed shows a login wall on the test phone". Same: emulator check
   by the subagent, owner confirmation on phone.
7. **18.F7.1** — almost entirely manual (release APK on phone + second account on emulator,
   proxy capture, Google account deletion and re-register). Treat it as an owner-run
   checklist with the subagent doing only the APK size measurement, the `TODO(mock-only)`
   clean-up and the doc updates. Otherwise the story will bounce through the fix cycle.

### Non-testable or misplaced acceptance criteria

8. **18.F3.1** — "After release, the backend flag `require_identity_document` is switched on."
   Not something the frontend story can do or verify; it is a post-release backend/owner
   action. Move to `notes` (and to `context.md` → Before shipping).
9. **18.F3.1** — "The owner supplies the final legal wording." Fine as a note, but the AC
   should say the subagent ships placeholder EN/UR copy marked `TODO(legal-copy)` so the
   story can close.
10. **18.F1.2** — "Final wording from the owner" for six error codes: same — ship the
    backend doc's suggested texts, mark them for owner review.
11. **18.F2.2** — "On sign-out the image cache is cleared." Testable only as "calls
    `Image.clearMemoryCache()` and `clearDiskCache()`" (expo-image). Worth saying so.
12. **18.F2.3** — "Bookmarks — check whether the list is stored on the device." An
    investigation, not a criterion. Rephrase as the outcome: "no clear photo URL is
    persisted to device storage by any surface."

### depends_on review

- Chain F2.1→…→F2.7→F3.1→F5.1→F5.2→F6.1→F6.2→F6.3→F1.1→F1.2 is artificial in places
  (F5.1 does not technically need F3.1; F1.1 does not need F6.3) but it encodes the agreed
  serial order matching the backend deployment groups. Execution is serial anyway; keep.
- 18.F1.1 relies on native modules from 18.F2.1 — covered transitively. OK.
- 18.F7.1: see finding 1.

### Scope / drift notes (non-blocking)

13. **Native modules:** none of `expo-web-browser`, `react-native-webview`,
    `expo-document-picker`, `@aws-amplify/rtn-web-browser` is installed yet, and `app.json`
    has no `scheme`. F2.1 installs all four — correct; one rebuild.
    `expo-image` (needed for the `cacheKey` rule in F2.2) and `@gorhom/bottom-sheet`
    (F2.6) are already present.
14. **Avatar keys** — backend `ALLOWED_AVATAR_KEYS_MALE/FEMALE` = `male1..male17`,
    `female1..female12` (`knotify_obs/reference_enums.py`). F2.1's "key list equals the
    backend's allowed list" test should hard-code that list with a pointer to the file.
15. **Pages** — `TOTAL_PAGES` is 31 today (`src/features/onboarding/pageMap.ts:71`); F3.1
    makes it 32. F1.2's "progress bar does not jump backwards" interacts with this; F1.2
    runs after F3.1, so it sees 32. OK.
16. **Backend live checks not yet run.** Backend 16.F7.2 (live privacy run), the 16.F2.3
    gallery live test and the legacy photo migration (`migrate_legacy_photos.py`) are still
    pending in backend Active blockers. Until the migration runs, existing dev users'
    photos (legacy `profile_image_keys`) do not appear in `/v1/profile/gallery`, so
    frontend testers on dev will see default pictures for old accounts. Not a frontend
    blocker; worth knowing during F2.3 testing.
17. **Draft `schemaVersion`** is bumped in both F2.4 and F1.2. Fine (two bumps), just
    make sure each migration drops stale fields.

### Repo hygiene drift (surface to the owner, do not auto-fix)

18. Missing tags: `phase-9-complete`, `phase-13-complete`, `phase-14-complete` (phases are
    `done: true` in the index).
19. Stale open PRs: #170 (`fix/ci-push-trigger`, 2026-11-27) and #199
    (`chore/context-update-can-request-session`, 2026-12-06).
20. `context.md` "Current phase" / "Elevator pitch" sections still hold the scaffold
    placeholders.

## 2026-12-13 13:20 resolution

Owner chose to address the findings; the main agent applied them to the PRD.

- Owner confirmed the Cognito `idpresponse` redirect URI is already added to the Google
  OAuth client (finding 5's backend blocker is cleared). Recorded in 18.F1.1 notes.
- Finding 1: 18.F7.1 `depends_on` now `[18.F1.2, 18.F2.7, 18.F3.1, 18.F5.2, 18.F6.3, backend:16.F1.3]`
  (deferred 16.F1.4 removed; F6.3 replaces F6.2 as the last reels story).
- Finding 2: 18.F2.1 carries the absolute stock-image path.
- Finding 3: context_summary gains "Dev already serves the new photo contract"; 18.F2.2
  lists every changed response field (incl. `actor_display_photo`, deck/search
  `results[].display_photo`, `photos_shared_by_me`) and moves avatar saving to
  `PATCH /v1/profile/photo-settings`.
- Findings 4–7: new context_summary rule "Owner checkpoints". ACs needing a physical
  phone, second device or real Google login are tagged `[owner]`; the subagent does the
  emulator part and writes the owner steps here. 18.F7.1 is the gate where every `[owner]`
  item must have passed.
- Findings 8–10: new rule "Owner-supplied copy" (`TODO(owner-copy)` placeholders);
  `require_identity_document` flag moved to F3.1 notes + a Before-shipping item.
- Finding 11: F2.2 names the `expo-image` cache-clear calls.
- Finding 12: F2.3 bookmark AC rewritten as an outcome (no photo URL persisted anywhere).
- Finding 14: F2.1 test pins the backend avatar key list and file.
- Findings 18–20 (tags, stale PRs, context placeholders): not changed; surfaced to owner.

## 2026-12-13 13:25 brainstorm

Re-run of `/implement-phase 18` against the PRD revised at 13:20 (resolution above).

- All 20 earlier findings are either resolved in the PRD or deliberately left to the owner
  (tags, stale PRs, context placeholders). Every story still has a frontenddeveloper agent
  and non-empty ACs; every intra-phase `depends_on` resolves; every `backend:16.x` gate is
  `done: true` and deployed to dev (16.F1.4 no longer referenced).
- Fixed in passing: 18.F6.1's title still said "on a real phone"; now
  "Prototype the reels player (emulator, then owner check on a real phone)".
- Execution note: the PRD/index/brainstorm edits are uncommitted on `development`. They
  will ride in the first story's commit on the phase branch (18.F2.1 brief says so), so they
  never land on `development` directly. `.claude/settings.local.json` stays uncommitted.
- Accepted risk: `[owner]` ACs do not block their own story (by design); 18.F7.1 is the gate.
  If the owner's phone results contradict the emulator for F6.1, F6.2 may need a follow-up
  commit on the phase branch.
- Accepted risk: backend live checks (16.F7.2 privacy run, gallery live test, legacy photo
  migration) are still pending in the backend repo; old dev accounts will show default
  pictures until the migration runs.

No new blocking gaps.

## 2026-12-13 18:30 18.F6.1 reels player prototype results

Throwaway screen: `src/features/social/prototype/ReelsPrototypeScreen.tsx` + `reelsPlayerHtml.ts`
(marked `PROTOTYPE(18.F6.1) — replaced by 18.F6.2`). Reached only when `__DEV__`: Social tab -> Reels
subtab -> "Reels player prototype (dev only)". YouTube IFrame Player API in a `react-native-webview`,
`source={{ html, baseUrl: 'https://com.knotify.app' }}` and `origin: 'https://com.knotify.app'` in the
player vars. Nothing is drawn over the player; the strip with Next, "Prepare next" and a status line sits below it.

### Owner targets (relayed 2026-12-13, 18.F6.2 builds to these)
1. Swiping ON the video must change the reel. Fallback (strip + Next) only if technically impossible.
2. Sound on by default, not muted autoplay.
3. About 1 second from a reel settling to playback.
4. The phone must never get laggy: a small fixed number of players, current + next prepared (paused),
   optionally previous; every other WebView unmounted, not paused. Memory must stay flat, not hit a value.

### Setup
- Emulator `emulator-5554`: Pixel 6 Pro AVD, Android 14 (API 34), x86_64, software GPU, WebView
  `com.google.android.webview` (Trichrome). Dev build rebuilt with `gradlew app:installDebug` because the
  installed APK predated `expo-document-picker` / `react-native-webview` (red screen "Cannot find native module
  ExpoDocumentPicker"). Metro was reused (not restarted).
- 10 ids (public Shorts from the NASA, BBC News and National Geographic channels, all returned 200 from
  YouTube oEmbed, none refused to play): `_hFKxXG_SrY`, `0uWzj4AiiZ8`, `1esKYOWFBPY`, `3uiK8dsXTv0`,
  `43mvpb1Ujpo`, `_xPAlAs_4hA`, `0gH-KmNJ6iI`, `1EdaGD0gDUs`, `1KSRtRTtdfc`, `2Qg4LtMF1I0`.
  Player errors during all runs: 0. Reels viewed on screen included NASA, BBC and one with a
  "Includes paid promotion" banner (the banner is YouTube's, drawn inside the player).
- Timings come from the IFrame events (`onReady`, `onStateChange` = 1) posted via `postMessage` and logged as
  `[reels-proto]` JSON in `adb logcat -s ReactNativeJS`. "Settled" = the page became the current one.
- Measurement caveat: the first runs (15-35 s to play) were taken while Jest and Gradle were running on the same
  host and are discarded. The numbers below are from runs on an idle host.

### The four answers (emulator)
1. **Does a vertical swipe starting ON the video change the reel? NO.** Tested 3 times
   (`adb shell input swipe 720 2200 720 900 250` starting in the middle of the video), including after setting
   `scrollEnabled={false}`, `overScrollMode="never"` and `touch-action: pan-y` on the page. The pager never
   moved; the player keeps the gesture (the YouTube player is a cross-origin frame whose page handles touches,
   so Chromium tells the parent not to intercept). The same swipe starting on the strip below the video pages
   immediately and reliably. A touch listener in our own page cannot see touches inside the YouTube frame, and a
   page-level cover to catch them would sit over the player (forbidden). **Technically impossible with the stock
   WebView and nothing laid over the player, so the fallback is chosen for the emulator: swipe on the strip
   below the video plus a "Next" button.** If the owner wants swipe-on-video, the only route is native: patch
   `RNCWebView.onTouchEvent` (patch-package) so a vertical drag past touch slop calls
   `requestDisallowInterceptTouchEvent(false)` and lets the parent scroll. That needs a native rebuild and its own
   test on the phone; treat it as an optional spike inside 18.F6.2, not a given. The phone result wins (see owner steps).
2. **Does sound start automatically? YES.** `muted: false` in every PLAYING event, no `autoplayBlocked`
   event in any run. Needed: `mediaPlaybackRequiresUserAction={false}` and `allowsInlineMediaPlayback` on the
   WebView, `autoplay: 1` + `playsinline: 1` in the player vars, and calling `playVideo()` in `onReady`. No
   user tap was needed on the emulator (note: the emulator media volume was on; the owner confirms audible sound on the phone).
3. **Time until playback (idle host, current player only, "prepare next" off):** player ready 0.6 to 1.1 s
   after settling, first PLAYING 2.1 to 3.1 s after settling (10 reels: 2227, 2498, 2916, 2162, 3148, 2547,
   2492, 2164, 2467, 2127 ms; median about 2.4 s). **The 1 s target is NOT met on the emulator.** A prepared (paused,
   already loaded) next player measured 2.2 to 2.3 s from settle to PLAYING as well, so paused-and-loaded does not
   buy playback time on its own: YouTube only fetches the video bytes once `play` is called. Ideas for 18.F6.2 to
   reach about 1 s: prepare the next player by letting it play muted off-screen for a moment then pause and seek
   to 0 (buffers the first seconds) and unmute on activation; or `cueVideoById` + `playVideo` on a single
   long-lived player (saves the 0.6 to 1.1 s page load, keeps one WebView per direction). Both need phone testing.
4. **Memory after 30 reels** (`adb shell dumpsys meminfo com.knotify.app`, "prepare next" off, 29 Next taps, 6 s
   apart, screen shows "viewed 30", 0 ANRs, 0 player errors):

   | reel | app TOTAL PSS | Native heap | Java heap | WebView renderer process (PSS) |
   |------|---------------|-------------|-----------|-------------------------------|
   | 1    | 731 MB        | 519 MB      | 20 MB     | 258 MB                        |
   | 10   | 749 MB        | 527 MB      | 25 MB     | 284 MB                        |
   | 20   | 751 MB        | 525 MB      | 24 MB     | 308 MB                        |
   | 30   | 757 MB        | 531 MB      | 24 MB     | 283 MB                        |

   Flat: +26 MB over 30 reels, no climb across the 3 cycles, one renderer process throughout (renderer went
   back down at reel 30). The high absolute number is the dev build plus the emulator's software GPU and is not a target.

### Finding that changes the plan: two WebViews at once hang the UI thread on the emulator
With "prepare next" ON (current + next paused, the owner's preferred design), the app threw an ANR ("Knotify isn't
responding") in 3 of 4 runs, after 1 to 5 reels. The ANR trace shows the main thread parked in
`WebView.onDraw -> WebViewChromium.onDraw -> pthread_cond_wait` (waiting for the draw thread). The emulator has a
software GPU ("tile memory limits exceeded" warnings), so this may be emulator-only, but it is exactly the "phone
gets laggy" outcome the owner wants to avoid. Result: with "prepare next" OFF, 30 reels ran with 0 ANRs.
**Recommendation: 18.F6.2 ships with exactly one mounted player (the current reel) unless the phone check below shows
the prepared mode is smooth.** The prototype has a "Prepare next: on/off" button so the owner can compare on the phone.
Window used when on: current + next; everything else is unmounted (verified by a Jest test), previous is not kept.

### Decision for 18.F6.2 (pending the phone result)
- Pager: full-height pages; the player in the top area (width limited to a 9:16 box), title/channel/Open in YouTube/mute
  strip below. **Paging by swiping the strip plus a Next button** (swipe on the video does not work, see 1).
- One mounted player; unmount (not pause) on leaving the page; remount cost is about 0.6 to 1.1 s to ready.
- Page address `https://com.knotify.app` via `baseUrl`; the page also passes `origin` to the player.
- Dev-build note: the player pages are loaded from `youtube.com` at runtime; offline there is nothing to play, so
  18.F6.2 needs the error/skip state already in its ACs.

### Owner steps: repeat the four checks on the physical phone
Prerequisites: Android phone on USB with developer options and USB debugging on; the app build must include
`react-native-webview` and `expo-document-picker` (the dev build from 18.F2.1 or newer).
1. Build and install the dev build on the phone (replace `<phone-serial>` from `adb devices`):
   `cd C:\Users\syede\Claude-Master\knotify-frontend\android` then
   `.\gradlew.bat app:installDebug -PreactNativeArchitectures=arm64-v8a` (for a physical phone, not x86_64) with
   `$env:NODE_ENV="development"`. (Or EAS: `eas build --profile development --platform android`, install the APK.)
   The `android/` folder predates the `knotify` URL scheme; if the Google/scheme stories are being tested too, run
   `npx expo prebuild --platform android` first.
2. Metro on the PC (already running on port 8081; otherwise `npx expo start --dev-client`). With the phone on USB run
   `adb -s <phone-serial> reverse tcp:8081 tcp:8081` (this must be re-run after every `adb kill-server`, adb restart or
   `adb root`; if the app shows "Unable to load script", that is the cause). Open the app; it loads from Metro.
3. Log in as usual, tap the **Social** tab, then **Reels**, then **"Reels player prototype (dev only)"**.
4. Check 1, swipe on the video: put a finger on the video itself and swipe up quickly, 5 times. Write down yes/no
   per attempt. Then swipe up starting on the dark strip under the video (it should change the reel).
5. Check 2, sound: with media volume up, confirm the first reel starts talking by itself without tapping anything.
   The strip status line says `muted=false` once playing.
6. Check 3, time to play: after each reel change, count how long until the picture moves (about 1 s is the target).
   Precise numbers: `adb -s <phone-serial> logcat -s ReactNativeJS:I | findstr reels-proto` shows `sinceSettledMs` for
   `ready` and for `state:1` (1 = playing). Send about 10 values.
7. Check 4, memory and smoothness: tap **Next** 29 times (about 5 s apart) so the strip shows "viewed 30".
   Run `adb -s <phone-serial> shell dumpsys meminfo com.knotify.app` at reel 1, 10, 20 and 30 and note
   "TOTAL PSS" and the "Native Heap" row. The numbers should stay flat (a growth of tens of MB over the run is fine;
   hundreds is not). Say whether the phone ever felt laggy or the screen froze.
8. Repeat step 7 once with the button **Prepare next: on** (tap it before starting; it resets to on every time the
   screen is reopened). Report whether it stayed smooth or showed "Knotify isn't responding".
9. Append the results to this section under the heading `### Owner results (phone)` and in
   `context.md`. If they disagree with the emulator, the phone result wins and 18.F6.2 follows it.

### Environment notes (not part of the story, for whoever drives the emulator next)
- Two different adb binaries (expo/Gradle vs the PATH one) restart each other's server ("adb server is out of
  date, killing"); that dropped the Metro `adb reverse tcp:8081` and caused a white screen / "Unable to load
  script". `adb root` also restarts adbd and clears reverses. Re-run `adb reverse tcp:8081 tcp:8081` after either.
- Metro was never stopped or restarted by this story. The background bundle build took about 60 s on first load.

## 2026-12-13 19:20 18.F6.2 reels screen results (emulator)

Built: `src/features/social/components/{ReelsFeed,ReelPage,ReelPlayer,YouTubeReelPlayer}.tsx`, `src/features/social/reels/*`
(`useReelsFeed`, `seenReels`, `reelsPaging`, `reelsPlayerHtml`, `useAppActive`). The prototype folder, its dev entry button and its test were deleted.

### Owner decisions applied (2026-12-13)
1. Navigation: swipe on the strip below the video, the "Next" button, and the pager also pages when a swipe starts anywhere outside the player.
   Swipe on the video itself is not part of this story. The native `RNCWebView.onTouchEvent` patch is deferred (context.md, Follow-up tickets).
2. Sound on by default (`autoplay:1`, unmuted); mute toggle below the player. The mute choice carries over to the next reels.
3. Time to playback: see below, target NOT met on the emulator.
4. Exactly one WebView exists (the current, settled page). Leaving a page, the tab, the screen or the app unmounts it. "Prepare next" is not built (no dev switch either): two mounted players caused ANRs in 18.F6.1.
5. Prototype removed.

### Environment
Emulator `emulator-5554` (Pixel 6 Pro, Android 14, software GPU), dev build connected to the already running Metro, signed in against dev.
`GET /v1/reels` on dev returned `{ reels: [], next_cursor: null }` (checked with a temporary log of the real response), so the screen shows its
"No reels yet" empty state against the real dev backend today. Everything below was measured with a TEMPORARY, uncommitted mock of
`reelsApi.getPage` returning 60 reels built from the 10 verified prototype Shorts ids (6 pages of 10, cursor = offset). The mock is removed from the commit.

### Time to playback (mount to first PLAYING, mock feed, no prepared player)
- Clean 30-reel run, 29 reels measured: ready median 1150 ms (945 to 1576), first PLAYING median 3089 ms (2672 to 5585; 26 of 29 between 2.7 and 3.6 s).
  A second, smaller run (8 reels, no uiautomator polling on the device): median 2.84 s (2.38 to 3.40 s). The 18.F6.1 prototype measured about 2.4 s.
- **The owner target of about 1 s is NOT met.** About 1.1 s goes to WebView + page + IFrame API start, the remaining 1.6 to 2 s is YouTube
  fetching the manifest and first video bytes after `playVideo()`.
- Speed-ups applied (cheap and safe): `autoplay:1` plus `playVideo()` in `onReady` (no tap), `preconnect` hints for youtube.com and i.ytimg.com, the API script
  declared statically in the page (found by the parser, not appended by script), the player mounted in the same render pass in which the page settles (no extra timer), `mediaPlaybackRequiresUserAction={false}`.
  No measurable gain over the prototype on the emulator (noise is about 0.5 s).
- Tried and dropped: the plain `<iframe src=".../embed/ID?enablejsapi=1&autoplay=1">` driven over the player's `postMessage` channel (skips the API script round trip). Median to playing
  2.72 s on 9 reels vs 2.84 s, i.e. within noise, and it relies on an undocumented message protocol, so it was reverted.
- Remaining idea that could reach about 1.5 s (not built, needs phone testing and a design change): ONE long-lived WebView reused for all reels with `loadVideoById` (saves the 1.1 s WebView + page start),
  hidden while the pager moves. Logged as a follow-up ticket.

### Memory over 30 reels (`dumpsys meminfo com.knotify.app`, one player mounted, Next every 5 s, 0 ANRs, 0 player errors)

| reel | app TOTAL PSS | Native heap | Java heap | WebView renderer process |
|------|---------------|-------------|-----------|--------------------------|
| 1    | 869 MB        | 623 MB      | 27 MB     | 229 MB                   |
| 10   | 869 MB        | 625 MB      | 29 MB     | 253 MB                   |
| 20   | 862 MB        | 624 MB      | 19 MB     | 292 MB                   |
| 30   | 866 MB        | 627 MB      | 19 MB     | 294 MB                   |

App process flat (within 7 MB, no climb). The WebView renderer process grew 229 to 292 MB over the first 20 reels and then stayed (294 at reel 30), so it plateaus rather than climbing
without end, but it is a number for the owner to compare on the phone. An earlier 30-reel attempt on the same build showed the same flat app PSS (846 to 852 MB).

### Behaviour checks on the emulator
- Swipe on the strip: a fast fling of about a page height pages up and down (verified both directions). A short or slow drag (under half a page) snaps back, which is normal paging.
  Swipe up starting ON the video did not page (consistent with 18.F6.1); one swipe down that started on the video did page once, not relied on.
- Next button works (30 taps in a row), counts as seen, loads the next page of 10 when 3 are left ahead.
- Home key: the player is unmounted (the `ready` event fires again with a fresh mount when the app comes back, same app process); switching to the Explore tab and back does the same.
  There is no audio from a background app because no WebView exists.
- Data saver and mute toggles verified visually; the Play button appears below the player when data saver is on.
- Not verified on the emulator (covered by Jest only): 3-failure error state, removed/blocked video codes, restart with a new seed (the real data has no reels and the mock never fails).
- First 30-reel attempt stalled around reel 9 with data saver showing "on" and no player; it did not repeat in two later runs and was not explained (the toggle is only changed by a tap on it).

### Data saver signal and limitation
`@react-native-community/netinfo` 12.0.1 exposes `details.isConnectionExpensive` (Android `isActiveNetworkMetered`) but nothing about Android's Data Saver mode. A metered connection must
still autoplay, so the metered flag is not used to stop playback. Data saver is therefore an in-app switch under the player ("Data saver: on/off"), kept in memory only and off at every app start. With it on, no WebView is created until the user taps Play, so no video data is fetched.
Limitation: it does not follow the phone's own Data Saver setting; that would need a small native module (follow-up ticket).


## 2026-12-13 19:40 18.F6.3 Instagram reels results (emulator)

Built: `InstagramReelPlayer`, `InstagramPreviewCard`, `reels/instagramEmbed.ts`; `ReelPlayer` case `instagram`; `'instagram'` in `PLAYABLE_SOURCES`.

### Environment
Emulator `emulator-5554` (Pixel 6 Pro, Android 14), dev build on the owner's Metro. Dev `GET /v1/reels` still returns no reels, so a TEMPORARY, uncommitted mock of `reelsApi.getPage` served: the public reel from `docs/REELS.md` (`CuE2WNQs6vH`, placeholders), a YouTube Short, a made-up Instagram id with a real title and `@creator`. The mock is removed from the commit.

### Findings
- **No login wall on the emulator.** The embed page `https://www.instagram.com/reel/<id>/embed/` loaded in the WebView with no sign-in, showed Instagram's header (creator, "View profile"), a play button and the footer. Tapping the play button played the video (muted-looking frames, Instagram's own controls). One run showed the video already moving when the page appeared; another showed the play button; treat autoplay as Instagram's choice, not ours.
- Instagram's embed page is taller than the video (header and footer), so the player area is mostly the embed with white below it; acceptable, nothing is drawn over it.
- A removed or invalid id does NOT fail the page load: Instagram answers 200 with a "The link to this photo or video may be broken" page (`.EmbedBrokenMedia`). So load errors alone are not enough; an injected check 2 s after load looks for the video (`.EmbedVideo`, `.EmbeddedMedia`, `video`) and anything else (broken page, login wall, blank) shows the preview card. The class names are Instagram's markup, not a contract; if they change, every reel falls back to the card, which is the safe direction.
- Card verified on the made-up id (log `card:noVideoOnPage`). One timeout case (`card:timeout`) occurred right after a Fast Refresh while the app was reloading; it did not repeat on a fresh mount.
- "Open in Instagram" opened Chrome (the emulator has no Instagram app), back returned to the app.
- Choice: a card is not a failure. The reel stays on its page (not skipped) and the 3-failures counter is untouched, because the card still offers "Open in Instagram".
- No thumbnail: feed items carry no image URL, so the card has label, a short reason and the button.
- Mistake to avoid: one extra tap landed on the Marriage tab's action buttons after the app reloaded (a Fast Refresh went back to Marriage). No other Marriage or chat screen was used.

### Owner results (phone)
To be filled by the owner: steps are in `context.md`, Before shipping, "Owner device checks for 18.F6.3". Record for two hand-picked reels: embed plays / login wall / card.

## 2026-12-13 18.F7.1 owner checklist

Written by the 18.F7.1 subagent. The story stays OPEN until every box below has a result: the owner records pass/fail on the `Result:` lines (or tells the main agent, who records them here and in `context.md`). Any failure becomes a fix on the phase branch `feat/phase-18-major-features` before the phase is marked done.

### Agent part (done 2026-12-13)

**Release APK.** `cd android` then `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a` (the same flags as the EAS `preview` profile and the 63 MB baseline). The build must run with `TEMP`/`TMP` pointed at an empty folder: the release step starts its own Metro and clears `%TEMP%\metro-cache`, which collides with a Metro that is already running (first attempt failed with `ENOTEMPTY ... metro-cache`). Built 4 min 40 s.

| build | bytes | MB (decimal) | MiB |
|-------|------:|------:|----:|
| baseline `builds/knotify-arm64-step2-webp.apk` (2026-12-10) | 63,216,474 | 63.2 | 60.3 |
| phase 18 `builds/knotify-arm64-phase18-f7.apk` | 64,863,173 | 64.9 | 61.9 |
| growth | +1,646,699 | +1.65 (+2.6 %) | +1.57 |

Under the 5 MB limit, so no action. Where the 1.65 MB went (uncompressed sizes from `unzip -l`): +29 avatar WebP files, about +1.0 MB (bundled WebP 0.82 -> 1.83 MB); a fifth dex file `classes5.dex` 0.69 MB (react-native-webview, `androidx.browser`, `androidx.webkit`, document picker, web-browser module); Hermes bundle `index.android.bundle` 6.79 -> 7.02 MB (+0.23 MB: Social, photos, Google, identity document); no new `.so` files for arm64. The APK is signed with the debug key (as the baseline), so it installs over a dev build without uninstalling. It is arm64 only: it does not run on the x86_64 emulator, so the emulator smoke pass below used the dev build.

**Smoke pass on the emulator** (dev build, dev backend, Metro untouched, signed in as the existing dev account "Emad Syed"; open and scroll only, no swipes, likes, sends or Undo):
- Deck: opened, photo, name, About me, action buttons visible. PASS.
- Friends (Explore -> Friends): two friends listed with photos. PASS.
- Requests/Bookmarks/Blocked sub-tabs: Bookmarks opened, empty state. PASS.
- Chat: list with two rooms; one room opened (messages and composer drawn), nothing sent. PASS.
- Social -> Kashmir News: lead card (picture arrived after about 3 s), rows with source, age and thumbnails, scroll works, rows without an image use the full width. PASS.
- Social -> International News: lead card and rows with thumbnails. PASS.
- Social -> Reels: with dev now holding reels (about 994), the first reel played (YouTube Short with title, channel, Open in YouTube, Mute, Next, Data saver). PASS. While the Gradle release build was running on the same host the first load showed "Reels won't play" (three 10 s timeouts) and Android raised "System UI / Process system isn't responding" dialogs; after the build finished, Try again worked at once. This is host load, not an app fault.
- Menu -> My profile -> Edit (scrolled to the end): Gallery section with six empty slots, "Show my photos to everyone/friends" switches off, hint texts, Account section with Log out and Delete account. PASS (no switch touched).
- Registration with photos / with an avatar / with neither: NOT RUN. The wizard needs the e-mail confirmation code (Page 3) and the phone page, a camera selfie and an identity document; an agent has no mailbox, and the AWS credentials on this machine are expired so `admin-confirm-sign-up` could not be used. No test account was created. These runs are in the owner's checklist (D1 to D3); a registration under a new e-mail uses the real inbox.
- Odd things seen: (1) after the machine became busy the app twice went back to the Marriage tab by itself (the same thing 18.F6.3 noted after a Fast Refresh); six taps meant for the Reels Next button then landed on the deck's action buttons. The bookmark list is empty afterwards, no request, like or pass was sent (the star is a local toggle on the signed-in account and the tap count was even); (2) one `ApiError: Internal Server Error` (HTTP 500, code UNKNOWN) was logged by the app at 21:08 and not traced to a screen; (3) the first news lead picture showed a grey box for about 3 s before the image arrived.
- Test accounts created: none.

**Mock-only clean-up.** Removed: the `setFaceSelfieUri(uri)` write in `Page31FaceCaptureScreen` (context.md step 6a), the hook method `setFaceSelfieUri`, and the draft field `faceSelfieUri` (nothing read it: Page 32 gets the URI through the route param, the real value is `selfie_key`). Tests adjusted (draft fixtures, hook, schema, Page 29/30/31/32, the persistence guard). Left in place, with reasons, in `context.md`: `resolveDummyPhoto` and the dummy deck/profile fixtures (still used by `deckFixtures.test.ts` and the `Dummy*` types that other UI imports; not part of the photo pipeline), the remaining registration-mock surfaces (`OnboardingCompletionProvider`, `RootNavigator`, `httpClient` mock branch, `mockRequest.ts`, `secureStorage`), which are not photo surfaces and wait for the backend teardown.

### How to use this checklist

Devices: the PHONE (physical, Android, arm64) runs the release APK; the EMULATOR runs a second account. Install on the phone:
`adb -s <phone-serial> install -r C:\Users\syede\Claude-Master\knotify-frontend\builds\knotify-arm64-phase18-f7.apk`
(`-r` keeps data; it is signed with the same debug key as your dev build). Sections A, B, C and E need Metro logs, so run them with the DEV build on the phone (`cd android` then `$env:NODE_ENV="development"; .\gradlew.bat app:installDebug -PreactNativeArchitectures=arm64-v8a`, with `adb -s <phone-serial> reverse tcp:8081 tcp:8081`). Section D is the release run. Dev backend only. Use two real dev accounts: **Account A** (the account under test) and **Account B** (signed in on the emulator, a friend of A for the friend rows). Write results as `PASS`, `FAIL: <what happened>` or `N/A: <why>`.

### A. Google sign-in (real Google account, dev build, Metro logs lines starting `[googleSignIn] level=WARN`)

A1 (18.F1.1 linking text). Use a Google account whose e-mail already has a confirmed password account in the dev pool. Tap Continue with Google on Page 1. The first try fails once and retries by itself. Copy the exact `message=` text from Metro. If it does not contain `already found an entry` (any case), tighten `LINKING_RETRY_PATTERN` in `src/services/auth/googleSignIn.ts`. Paste the text into frontend `context.md`, backend `context.md` and the docstring of `cognito_pre_sign_up/handler.py` in `knotify-backend`.
Result: ____  Text: ____
A2 (18.F1.1 rejection arrival). Trigger a `PreSignUp failed with error <CODE>.` rejection (a Google account whose e-mail matches a dev account that is not linkable, `EMAIL_ACCOUNT_NOT_LINKABLE`). Record how it arrived (full stop or not, encoded or not) and that the app showed the matching message.
Result: ____  Arrival: ____
A3 (18.F1.1 cancel). Open Google sign-in, close the browser tab. The app is back on the same screen with no error text and the button works again.
Result: ____
A4 (18.F1.1 sign-out and chooser). Sign out of a Google account (a browser tab opens briefly and returns), tap Continue with Google again: Google shows its account chooser. If it signs straight back in with the same account, write that down.
Result: ____
A5 (18.F1.2 new Google user). Page 1 -> Continue with Google with an account that has no Knotify account: the app lands on Page 4 (Get started), not Page 2 or 3. Page 6 (name) is empty. The progress bar from Page 5 reads like an e-mail user's.
Result: ____
A6 (returning, complete profile). Sign out, Continue with Google with the same account: the app opens on the tabs.
Result: ____
A7 (returning, unfinished profile). Register with Google, answer through Page 14, close the app, reopen, sign out if needed, Continue with Google again: it resumes at Page 15.
Result: ____
A8 (account switch). With an unfinished account still holding a draft, sign out and Continue with a different Google account: Page 4, empty answers.
Result: ____
A9 (error code, if reproducible). `EMAIL_ACCOUNT_NOT_LINKABLE` as in A2, or e-mail sign-up on Page 2 with an address that belongs to a Google profile (`EMAIL_USES_GOOGLE`, expected "This email is registered with Google. Continue with Google."). Copy the exact message shown.
Result: ____  Message: ____
A10 (login screen). Log in -> Continue with Google behaves as on Page 1; e-mail + password still logs in. Look at Urdu (right-to-left) and the dark theme on Page 1 and Login.
Result: ____
A11 (final wording). Send the final EN/UR text for the `auth.google.errors.*` messages (list in `context.md`, "Owner copy to finalise"), or accept the suggested text.
Result: ____

### B. Photos, avatars, privacy toggles (two accounts, dev build)

B1 (18.F2.5 gallery). A: Menu -> My profile -> Edit. Add a photo, make a second photo the main one, remove one, add until 6 and confirm no empty slot is left in the middle.
Result: ____
B2 (18.F2.5 toggles). Switch "Show my photos to everyone" on: a confirmation appears once. Switch it off and on again: no second confirmation. "Show my photos to friends" shows on and disabled while "everyone" is on.
Result: ____
B3 (18.F2.5 avatar). With an avatar chosen at registration: the avatar switch and thumbnail show. Switch on: toast, both photo switches go off and disabled, the Preview tab shows the avatar. Switch off: photos come back blurred for others, not clear.
Result: ____
B4 (18.F2.5 offline). Network off, flip a switch: it goes back and an error toast shows.
Result: ____
B5 (18.F2.5 friend after avatar). On B (a friend of A): after B3 the A photos are blurred even for the friend.
Result: ____
B6 (18.F2.6 per-friend switch). In a chat room with a friend, tap the three dots. A sheet opens with "Show my photos to {name}" first, then Unfriend and Block. Switch on: stays on; on the friend's device the profile shows clear photos after it refreshes on focus. Off: blurred again.
Result: ____
B7 (18.F2.6 disabled reasons). With "everyone" or "friends" on in My profile -> Edit, the chat switch shows on and disabled with a reason. With the avatar on: off and disabled with a reason. With no photos: off and disabled with a reason.
Result: ____
B8 (18.F2.6 offline and unfriend). Network off, flip the switch: it goes back with an error toast. Unfriend or block from the other side: reopen the menu, the switch is gone; Unfriend and Block still confirm.
Result: ____
B9 (18.F2.6 Urdu). Urdu: label, hint and reasons read right and the sheet is right-to-left; check light and dark.
Result: ____
B10 (18.F2.7 friend and request views). A has photos and everything off. On B (friend): profile hero blurred, no Photos section. A switches "Show my photos to friends" on, B reopens the profile: clear hero and a Photos section.
Result: ____
B11 (18.F2.7 viewer). Tap a picture in the Photos section: full screen on that picture, swipe left and right pages through all pictures with the counter following, the close button returns.
Result: ____
B12 (18.F2.7 requests). A sends B a connection request; B opens it: hero only, never a Photos section, even when A shows photos to friends. With "everyone" on the hero is clear; off, blurred.
Result: ____
B13 (18.F2.7 avatar). A switches the avatar on: B sees the avatar in the hero, no Photos section (friend and request).
Result: ____
B14 (18.F2.7 own views). A's Preview and Edit tabs show A's own clear photos in the hero and the Photos section; the badge "Others see this blurred" shows on the hero while "everyone" is off, disappears when it is on or the avatar is active.
Result: ____
B15 (18.F2.7 expiry). Leave a profile open past the signed-URL expiry (about 15 minutes), then open a picture: it reloads or falls back to the default picture, never a broken image. Check Urdu and dark theme.
Result: ____

### C. Identity document (dev build, a dev account mid-registration, a real camera and PDFs)

Walk registration to Page 30.
C1 (18.F3.1 upload). Take a photo of a document, then pick one from the library: spinner (no percentage), then "Document uploaded"; Continue unlocks only then. A large phone photo is sent as a JPEG with the longest side 2400 px and text stays readable.
Result: ____
C2 (PDF and wrong files). Pick a PDF under 10 MB: its name shows. A PDF over 10 MB, a `.docx` and an image renamed `.pdf`: each shows its own message and Continue stays off.
Result: ____
C3 (offline). Network off during an upload: the error shows with Try again; network on and retry succeeds.
Result: ____
C4 (resume). Kill the app after "Document uploaded" and reopen at Page 30: it shows uploaded and Continue is on; Replace lets you choose another file.
Result: ____
C5 (selfie guard, needs `require_identity_document` on in dev). Reach the selfie with no document: the app returns to Page 30 with the notice. Also confirm no copy of the document remains in the app cache after upload.
Result: ____
C6 (progress and look). Pages 29 -> 30 -> 31 -> 32: the progress bar moves forward only. Urdu and dark theme look right.
Result: ____
C7 (release actions, owner only). (a) Switch on the backend flag `require_identity_document` only after the app version with this page is released. (b) List identity documents in the Play Store and App Store privacy forms. (c) Replace the placeholder wording `onboarding.idDocument.purpose`, `acceptedTypes`, `privacy` (EN and UR) with the final legal text.
Result: ____

### D. Device checks required by 18.F7.1 (release APK on the phone, second account on the emulator)

**D1. Register four ways.** On the phone (release APK, uninstall nothing; use Menu -> Log out first if an account is signed in) register four NEW dev accounts, one by one, each on the phone while the emulator is signed in as Account B (a friend/non-friend as needed):
 1. with Google (Continue with Google on Page 1, a Google account with no Knotify account), finishing every page including photos or avatar as you choose;
 2. with e-mail, adding photos on the photo page (at least 2, one set as main);
 3. with e-mail, choosing an avatar instead of photos;
 4. with e-mail, adding neither photos nor an avatar (skip).
After each registration the app opens on the tabs. Then, from B on the emulator, open each new account's profile from the deck.
Expected: account 4 shows the default picture; account 3 shows the avatar; accounts 1 and 2 show a BLURRED hero (photos stay blurred until the owner switches them on).
Result: D1.1 ____  D1.2 ____  D1.3 ____  D1.4 ____

**D2. Walk the visibility table in both directions.** Use account 2 (photos) as A and the emulator account as B. For every row below, set A's state, refresh B's view (pull to refresh or reopen the profile), and check what B sees. Then swap roles (B has photos, A views) and repeat the rows.
| row | viewer sees | owner's state | viewer should see |
|-----|-------------|---------------|-------------------|
| 1 | deck and friend (and request) | avatar active | the avatar in the hero, no Photos section |
| 2 | deck, request and friend | no photo and no avatar | the default picture, no Photos section |
| 3 | deck and request (not a friend) | photos on, "everyone" off | blurred hero (card size), no Photos section |
| 4 | deck and request (not a friend) | "everyone" on | clear hero, no Photos section |
| 5 | friend | photos on, everything off | blurred hero, no Photos section |
| 6 | friend | "friends" on | clear hero and Photos section |
| 7 | friend | per-friend switch on in the chat menu | clear hero and Photos section for that friend only |
| 8 | friend | "everyone" on | clear hero and Photos section |
| 9 | the owner's own Preview and Edit | own photo (even with the avatar active) | clear hero and own Photos section |
| 10 | the owner's own Preview | no photo, avatar active | the avatar, no Photos section |
Write any row that differs. (The same ten rows are covered by `__tests__/features/profile-sections/visibilityDecisionTable.test.tsx`; this is the real-device pass. Rows 9 and 10 are checked on the owner's own screens, so for them "swap roles" means looking at your own Preview on each device.)
Result: rows 1 to 10, A views B: ____  B views A: ____

**D3. Toggle with the other device open.** Keep B's view of A's profile open on the emulator. On the phone switch, one at a time: "everyone" on/off, "friends" on/off, avatar on/off, and the per-friend switch in the chat menu. After each switch, refresh on the emulator (pull to refresh or leave and reopen). B must show the change after a refresh and never before the server has it.
Result: everyone ____  friends ____  avatar ____  per-friend ____

**D4. Proxy capture: no clear URL to a viewer who should see blurred.** File names tell blurred and clear apart: blurred files are `blur_thumb.webp` and `blur_card.webp` (no `full`); clear files are `thumb.webp`, `card.webp`, `full.webp`.
Method 1 (no proxy, exact and enough): get B's Cognito ID token (Metro log or `aws cognito-idp initiate-auth --auth-flow USER_PASSWORD_AUTH --client-id 6kl07e1j0djddm6jh8jfopm474 --auth-parameters USERNAME=<b-email>,PASSWORD=<pw> --region eu-central-1` if that flow is enabled; otherwise copy the token from a Metro debug log). Then call, with A in a state where B must see blurred (rows 3 and 5 above):
`curl -s -H "Authorization: Bearer <token>" https://d1q0ybua37gukq.cloudfront.net/v1/match/deck`
`curl -s -H "Authorization: Bearer <token>" https://d1q0ybua37gukq.cloudfront.net/v1/profiles/<A-user-id>`
`curl -s -H "Authorization: Bearer <token>" https://d1q0ybua37gukq.cloudfront.net/v1/friends`
In every response, every `urls` value for A must contain `/blur_`; there must be no `full` key and no URL ending in `/thumb.webp`, `/card.webp` or `/full.webp`; `gallery` must be absent or empty for deck and request views. Then switch A to a clear state (rows 4 and 6) and confirm the clear URLs now appear (proves the check can fail).
Method 2 (real proxy): mitmproxy on the PC, phone Wi-Fi proxy `<pc-ip>:8080`. Android apps trust only system certificates (the manifest has no `networkSecurityConfig`), so the mitmproxy CA must be installed as a system CA on the emulator (a writable-system AVD) or a debug network-security-config added to a throwaway build; user-installed certificates are not enough. Filter the flow list for `cloudfront.net` and `.webp`, open each image request made by B's app while A is in a blurred state: every path must contain `/blur_`.
Also record whether the signed URL for a blurred image can be changed to its clear name (replace `blur_card` with `card` in the URL): it must return 403.
Result: Method used ____  Deck ____  Profile ____  Friends ____  Rewrite to clear name returns 403: ____
(The backend also has its end-to-end privacy test, `16.F7.2`; its dev run is recorded in the backend `context.md`.)

**D5. Account deletion for a Google account, and register again.** On the phone sign in with the Google account from D1.1 (Continue with Google). Menu -> My profile -> Edit -> scroll to the end -> Delete account -> confirm. Wait for the deletion status to finish (the screen polls; on "still working" check back later). Expected: the app returns to Page 1. Then tap Continue with Google with the SAME Google account: the app lands on Page 4 (a brand-new account, empty answers, no earlier photos). In the backend, the old user must be gone from the dev pool and database (backend owner: `aws cognito-idp list-users` filtered by the e-mail shows only the new user; the deck must not list the deleted profile).
Result: deletion finished ____  re-register reached Page 4 ____  old data gone ____

### E. Social tab on the phone

E1 (18.F5.2 news). Kashmir News and International News each show a large first card, then rows with source, headline, age ("3 h ago") and a thumbnail at the end. About half of the Kashmir rows have no image: they use the full width, no grey box.
Result: ____
E2 (paging). Scroll to the end: more headlines load with a spinner and nothing repeats. Pull down: a new order appears and the list jumps to the top.
Result: ____
E3 (open). Tap a headline: the in-app browser (Custom Tab) opens; back returns to the same spot.
Result: ____
E4 (cache). Scroll down, switch to Reels and back within 10 minutes: same list, same position. After more than 10 minutes the list reloads from the top.
Result: ____
E5 (offline). Airplane mode with a loaded list: the list stays with the "You're offline" notice. Airplane mode on a cold start: the offline screen with Try again; turn it off and retry loads.
Result: ____
E6 (Urdu). Urdu: an English headline stays left-to-right and left-aligned, an Urdu headline reads right-to-left, the thumbnail sits at the start side of the mirrored row. Dark theme looks right.
Result: ____
E7 (18.F6.1 phone numbers). Repeat the four prototype checks on the real Reels screen: swipe ON the video (5 tries, yes/no each), sound by itself, time to play (target 1 s; `adb -s <phone-serial> logcat -s ReactNativeJS:I | findstr "[reels]"` prints `ready` and `playing` with `sinceMountMs`, send about 10 values), memory flat over 30 reels (`adb -s <phone-serial> shell dumpsys meminfo com.knotify.app`, TOTAL PSS at reel 1, 10, 20, 30). Emulator: no swipe on video, sound on, about 3 s, flat memory. The phone result wins.
Result: swipe ____  sound ____  time (values) ____  PSS ____
E8 (18.F6.2 reels). 1) First reel plays by itself with sound (volume up) 1 to 3 s after settling. 2) A swipe on the dark strip under the video or anywhere outside the video changes the reel; Next changes it. 3) Title, channel, Open in YouTube, Mute (stays off on the next reel, Unmute restores), all below the picture, nothing over the video. 4) Leave and come back (other tab, Menu, Home, lock the screen, open a notification): sound stops at once, a fresh player starts on return, no background audio. 5) Airplane mode: "You're offline" with Try again; turn off, video resumes; Wi-Fi to mobile data still starts by itself. 6) Data saver on: the video stops, Play appears, nothing loads until tapped, each new reel waits; switch it off again. 7) Next 30 times (about 5 s apart): smooth, no "Knotify isn't responding". 8) After 12 reels close the app and reopen Reels: seen reels not shown again. 9) A removed or private video is skipped without a pause; three bad ones in a row show "Reels won't play" with Try again. 10) Urdu and dark theme: strip and buttons right, no clipped text.
Result: 1 ____ 2 ____ 3 ____ 4 ____ 5 ____ 6 ____ 7 ____ 8 ____ 9 ____ 10 ____
E9 (18.F6.3 Instagram). Needs at least two hand-picked Instagram reels in the dev feed (`python scripts/add_reel.py https://www.instagram.com/reel/<id>/` in `knotify-backend`). 1) When an Instagram reel comes up: Instagram's own player with its play button (no autoplay), the label "Instagram" and "Open in Instagram" below, no title/channel unless you typed them. 2) Tap Instagram's play button on TWO different reels: plays, or login wall, or the "won't play here" card? 3) If the card appears, "Open in Instagram" opens the Instagram app or the browser. 4) Go from an Instagram reel to a YouTube Short and back: Instagram's sound stops when you leave; only one video is alive. Record both reels' results here: reel 1 ____ reel 2 ____ (if a login wall shows on the phone, the card is the fallback but tell the agent: the fix needs a design change).
Result: ____

### Where results go

When every line has a result, paste the filled section back (or tell the main agent). The main agent records the results in this file under `### Owner results (18.F7.1)` and in `context.md` Recent changes, flips 18.F7.1 `done: true`, ticks it in PR #228, closes issue #227 and flips the phase `done` in the index. A `FAIL` line becomes a fix commit on `feat/phase-18-major-features` first.

### Owner results (18.F7.1)
To be filled by the owner.
