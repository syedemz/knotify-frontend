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
