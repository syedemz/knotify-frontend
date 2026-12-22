phase: 18
title: Major features — Google sign-in, real photos with blur/avatar privacy, ID document page, Social tab (news + reels)
last_updated: 2026-12-13 (18.F7.1 agent part done, story open: release APK +1.65 MB vs the 63 MB baseline, emulator smoke pass, mock-only Page 31 selfie write removed, architecture.md updated, owner checklist written in the brainstorm file, awaiting owner device checks; earlier: 18.F1.2 done: Continue with Google on Page 1 and LoginScreen via useGoogleContinue (cancel silent, backend rejection codes mapped to EN+UR messages marked TODO(owner-copy), also read from email sign-up and log-in errors), new users to Page 4, returning users to their checkpoint, draft schemaVersion 8 with ownerSub (account switch starts empty), Page 6 not prefilled, progress unchanged; owner checks in context.md; earlier: 18.F1.1 done: Google sign-in plumbing, no new native dependency: backendConfig cognito.domain (dev set, prod empty) + env.cognitoDomain, amplifyConfig OAuth block (code flow, 4 scopes, knotify://callback/ and signout/) only when a domain is set, cognitoClient.signInWithGoogle (signInWithRedirect with prompt SELECT_ACCOUNT, tokens stored like signIn, one automatic retry on /already found an entry/i, closed browser = cancelled, other errors thrown as GoogleSignInError with the parsed PreSignUp code, __DEV__ log, mock tokens in mock mode), AuthProvider.signInWithGoogle never sets loading, linking.ts untouched; local android/ needed a non-clean prebuild for the knotify intent filter; owner checks (linking error text, rejection arrival, cancel, account chooser) in context.md; earlier: 18.F6.3 done: Instagram reels use the official embed page (InstagramReelPlayer, https://www.instagram.com/reel/<id>/embed/) in the same pager page with an Instagram label and Open in Instagram, preview card when the page has no video, fails or times out (15 s); placeholder title/channel hidden; emulator: no login wall, tap-to-play works; owner phone check pending; earlier: 18.F6.2 done: Reels subtab is a full-height pager (ReelsFeed/ReelPage/YouTubeReelPlayer, features/social/reels/*), exactly one WebView mounted for the settled current page and unmounted on tab blur, pushed screen, app background or offline, title/channel/Open in YouTube/Mute/Next/data saver below the player, failures skipped and 3 in a row show Retry, last 500 seen ids on the phone with restart on a new seed, prototype deleted; emulator: about 3 s to play (1 s target NOT met), app memory flat over 30 reels; dev backend returns no reels yet; earlier: 18.F6.1 done: dev-only reels player prototype; emulator: swipe on video does NOT change the reel (strip + Next chosen), sound on by itself, about 2.4 s to play (1 s target not met), memory flat over 30 reels, current+next players together caused ANRs so 18.F6.2 starts with one mounted player; owner phone check pending, phone wins; earlier: 18.F5.2 done: NewsList shared by both news subtabs (lead card + rows with source, headline, "3 h ago" and end thumbnail; infinite query per category kept 10 minutes, scroll offset kept in memory, pull to refresh fetches a new first page with a new seed and swaps it in only on success; expo-web-browser; image missing or broken drops the image; headline direction and font follow the headline's script; loading/empty/error/offline states, cached articles stay with a notice; optional renderInterstitial(index) unused), EN+UR labels, newsApi + News types; earlier: 18.F5.1 done: fifth Social tab between Explore and Chat (Newspaper icon, no badge, bar never collapses), SocialStack + SocialHomeScreen with Kashmir News / International News / Reels subtabs (Explore-style useState, only the active body mounted, placeholder EmptyState bodies for 18.F5.2 and 18.F6.x), EN+UR labels; earlier: 18.F3.1 done: new PageIdDocumentScreen at step 30 (photo via camera/library converted to 2400 px JPEG, or PDF; indeterminate progress; status restored from GET /profile/identity-document; Continue only when the server says uploaded; temp copies deleted), PAGE_MAP and TOTAL_PAGES at 32, draft schemaVersion 7 shifts saved pages from 30 up, selfie document_required returns to the page; earlier: 18.F2.7 done: PhotoBlockSection replaced by ProfileGallerySection + full-screen swipe viewer (friend profile only, from the response's gallery; request and deck never), own preview shows own gallery and the "Others see this blurred" badge, decision-table tests rows 1-10; earlier: 18.F2.6 done: chat room three-dot menu is a BottomSheet with the per-friend "Show my photos to {firstName}" switch (optimistic grant/revoke, disabled with a reason for avatar / toggle 1 / toggle 2 / no photos, hidden once unfriended), Unfriend and Block keep their confirmations; earlier: 18.F2.5 done: GallerySection on the Edit tab above AccountSection (shared PhotoGrid, PhotoVisibilityToggles with a locked state, avatar switch with thumbnail, one-time confirm for toggle 1 kept as a per-account flag), optimistic photo-settings with rollback; earlier: 18.F2.4 done: registration photo page rebuilt on the server gallery + photo-settings (PhotoGrid with main-photo checkbox, PhotoVisibilityToggles, AvatarPickerGrid, usePhotoUploader), draft schemaVersion 6 drops photo fields with a v5 migration; earlier: 18.F2.3 done: UserPhoto on every surface, bookmarks persist ids only (GET/POST/DELETE /v1/bookmarks) with a migration of old whole-profile storage, own-profile cache drops display_photo, focus refetch of friend profiles in the message list, guard test for photo fields and persistence; earlier: 18.F2.2 done: photo types, galleryApi/photoSettingsApi, features/photos/api.ts, UserPhoto + sign-out cache clear, gallery upload with polling, TODO(18.F2.3) compile fixes; earlier: 18.F2.1 done: avatar WebPs + src/config/avatars.ts + native modules + knotify scheme; brainstorm fixes: 18.F7.1 no longer waits on deferred backend:16.F1.4; absolute avatar source path; F2.2 names actor_display_photo + deck/search results; real-phone / real-Google ACs split into subagent (emulator) work + owner checkpoints; legal and error copy shipped as placeholders; require_identity_document flag moved to notes; Google redirect URI confirmed added by owner; earlier same day: 18.F1.1/18.F1.2/18.F6.3 aligned with the backend as built: Cognito domain value, all six pre-sign-up error codes, first-login retry text not yet confirmed (match loosely, record it), Instagram placeholder title/author hidden; created 2026-12-11; 2026-12-13 order follows backend deployment groups, async photo processing, Instagram hand-picked; not started)

context_summary: |
  Phase 18 is the last large phase. Source of requirements:
  `C:\Users\syede\Claude-Master\questions\Final-Large-Phase.txt`. The backend
  half is `knotify-backend/implementationplan/phase-16-major-features.md`. That
  file holds the evidence, the costs and the full visibility rules. Where the two
  disagree, the backend PRD wins on data and privacy, this one on screens.

  Group numbers match across both PRDs:
    F1. Google sign-up and login
    F2. Real photos, blur, avatars, gallery
    F3. Identity document page
    F4. Own email sender — backend only, no frontend story
    F5. Social tab: Kashmir News and International News
    F6. Social tab: Reels (YouTube Shorts + hand-picked Instagram reels)
    F7. Device verification

  Order: F2 → F3 → F5 → F6 → F1 → F7, strictly serial (2026-12-13: matches the
  backend deployment groups — photos, ID documents, news and reels first, Google
  sign-in last). Each group starts after its backend group is on dev
  (`depends_on: [backend:16.x]`). Endpoint shapes come from
  `knotify-backend/docs/architecture/api-phase-16.md`.

  **Golden rule for photos.** The app never decides whether a photo is blurred
  and never blurs one itself. It draws what the backend sends in `display_photo`.
  A clear image the viewer may not see never reaches the phone.

    { kind: 'avatar',  avatar_key }
    { kind: 'photo',   photo_id, blurred, urls: { thumb, card, full? }, expires_at }
    { kind: 'default' }          → Male1.webp / Female3.webp, as today
    gallery?: photo[]            → present only when the viewer may see it

  **What each surface shows** (rules live in the backend PRD):

    | Surface | Follows | Gallery |
    |---|---|---|
    | Deck, bookmarks, blocked list | owner's public setting, even for friends | no |
    | Connection request and the profile opened from it | owner's public setting | never |
    | Friends list, message list, chat header | owner's friend setting | no |
    | Friend's profile | owner's friend setting | only if photos are clear |
    | Own profile, Menu tab | always own clear photo, or the active avatar | yes |

  **Names of the three toggles.** On screen they read as positive actions, so a
  switch that is ON always means "more visible" (or "avatar in use"):

    | Requirement | Label (EN) | Field | Default |
    |---|---|---|---|
    | toggle 1 | Show my photos to everyone | public_photos_visible | off (blurred) |
    | toggle 2 | Show my photos to friends | friends_photos_visible | off (blurred) |
    | toggle 3 | Use my avatar instead | avatar_active | off |
    | chat menu | Show my photos to {firstName} | per-friend grant | off |

    - Toggle 1 on: toggle 2 and the chat toggle show as on and are disabled, with
      the caption "Everyone can already see your photos". Their stored values are
      kept and return when toggle 1 is switched off.
    - Toggle 2 on: the chat toggle shows as on and is disabled.
    - Toggle 3 on: toggles 1 and 2 switch to off and are disabled, every per-friend
      permission is removed, and a toast says so.

  **Decisions taken where the requirements were open or conflicting.**
    1. Photos and avatar are exclusive during registration only. Later, an avatar
       user can add photos and switch with toggle 3. (The two passages in the
       requirements otherwise contradict each other.)
    2. Toggle 2 also appears in the profile gallery section. The requirement only
       lists it at registration, which would leave no way to change it later.
    3. Toggle 3 is hidden for users who never chose an avatar, as specified.
    4. Photos become optional at registration. Today Continue needs one photo.
    5. Owner decision 2026-12-13: new users get BOTH options, "Continue with
       Google" and the existing email + password sign-up. Nothing is hidden or
       switched off. Login likewise offers both.
    6. News opens in an in-app browser. Headlines, short snippets and links only;
       no republished articles.
    7. Users are not asked to log in to YouTube or Instagram. Google blocks its
       login page inside embedded web views, and public Shorts play without it.
       "Open in YouTube / Instagram" covers the exceptions.
    8. The reels player is not full-bleed. YouTube forbids drawing anything over
       it, so text and buttons sit below the video.

  **Native changes** (a new dev build and APK are needed, not a JS reload):
  `@aws-amplify/rtn-web-browser`, `expo-web-browser`, `react-native-webview`,
  `expo-document-picker`, and the `knotify` URL scheme. Install them all in 18.F2.1
  (the first story) so only one rebuild is needed.

  **Non-goals.** Sign in with Apple, adverts, likes or comments on reels, screen
  capture blocking, the settings hub (phase 19).

  **Dev already serves the new photo contract (2026-12-13).** Backend groups A and
  B are deployed to dev. `photo_url` and `chosen_profile_avatar` are no longer
  returned, `actor_photo_url` is now `actor_display_photo`, and `PATCH
  /v1/profile/me` ignores `chosen_profile_avatar`. Until 18.F2.2 and 18.F2.3 land,
  a dev build shows the default picture on every surface. This is expected: do not
  patch it outside those stories.

  **Owner checkpoints.** Subagents can drive the Android emulator, but not a
  physical phone, a second device, or an interactive Google login. Acceptance
  criteria marked `[owner]` are checked by the owner after the story's PR is up.
  The subagent finishes everything else, writes the exact steps for the owner into
  the phase brainstorm file, and the story is not blocked on them. The owner's
  results are appended to the brainstorm file and `context.md`. 18.F7.1 is the gate
  where every `[owner]` item must have passed.

  **Owner-supplied copy.** Where final wording comes from the owner (legal text,
  error messages), the subagent ships the suggested EN + UR text, marked
  `TODO(owner-copy)`, and lists those strings in `context.md` → Before shipping.

  **Every story also requires:** EN + UR labels in parity, both themes checked,
  `tsc`, ESLint and Jest clean, and no raw colours or sizes outside the theme.
  Detailed layout is settled in the `/implement-phase` brainstorm.

stories:

  # ─── F1: GOOGLE SIGN-UP AND LOGIN ─────────────────────────────────────────

  - id: 18.F1.1
    title: Google sign-in plumbing (native modules, URL scheme, Amplify OAuth)
    agent: frontenddeveloper
    done: true
    tracking_issue: 212
    depends_on: [18.F6.3, backend:16.F1.3]
    acceptance_criteria:
      - Uses the native modules and the `knotify` scheme installed in 18.F2.1. No new native dependency, so no extra rebuild.
      - `backendConfig.*.json` and `env.ts` gain the Cognito domain (dev: `knotify-dev.auth.eu-central-1.amazoncognito.com`, the backend Terraform output `cognito_domain`; prod: empty until the backend enables Google there). `amplifyConfig.ts` adds the OAuth block (code flow, scopes `openid email profile aws.cognito.signin.user.admin`, `knotify://callback/`, `knotify://signout/`). Values and error codes: section "Google sign-in" of `knotify-backend/docs/architecture/api-phase-16.md`.
      - `cognitoClient.signInWithGoogle()` wraps `signInWithRedirect({ provider: 'Google' })` and stores tokens the same way `signIn` does. Mock-auth mode returns mock tokens.
      - `AuthProvider` gains `signInWithGoogle`. It does NOT set `status` to `loading`, because that unmounts the onboarding stack.
      - The backend's account-linking step makes the very first login fail once. The text is reported as "Already found an entry for username" but is NOT yet confirmed on a real run, so match it loosely (case-insensitive substring `already found an entry`). That one error is retried automatically, once. Any other error, or a second failure, is shown.
      - Errors are logged in dev builds with their full text (`__DEV__` only, no tokens), so the owner's first real run captures them.
      - "[owner] On the first real dev test of linking, the exact error text received is recorded in `context.md` (frontend and backend) and in the backend handler docstring (`cognito_pre_sign_up/handler.py`); the match is tightened if needed (a small follow-up commit)."
      - Google sign-in rejections come back to the callback with `PreSignUp failed with error <CODE>.` in `error_description`; the code is parsed out and passed to the screens (18.F1.2). The parser accepts the code with or without the trailing full stop and URL-encoded or not.
      - "[owner] On the first real test, how a rejection actually arrives is recorded in `context.md`."
      - Closing the browser is treated as cancel, with no error message.
      - Sign-out works for Google accounts and allows choosing a different account next time.
      - React Navigation does not react to `knotify://callback/`. `linking.ts` is otherwise untouched; phase 19 owns deep links.
      - Tests — success, cancel, retry-once, second failure, mock mode.
    notes: "Uses a system browser tab, so no Play signing fingerprint is needed and Google does not block it. 2026-12-13: owner confirmed the Cognito `idpresponse` redirect URI is added to the Google OAuth client in Google Cloud Console (backend 16.F1.2 owner action done)."

  - id: 18.F1.2
    title: Add Google to registration and login, next to email
    agent: frontenddeveloper
    done: true
    tracking_issue: 213
    depends_on: [18.F1.1]
    acceptance_criteria:
      - Page 1 shows both options: "Continue with Google" (today a no-op, now working) and the existing email sign-up button, which keeps its current flow through Pages 2 and 3. Neither is hidden.
      - Google path — new users go to Page 4, skipping Pages 2 and 3. Users whose profile is complete land in the app.
      - A user who signs in with Google but has not finished registering resumes at their checkpoint.
      - The saved draft is tied to the signed-in account (`ownerSub`). A different account on the same phone starts with an empty draft. `schemaVersion` is bumped.
      - Email sign-up error `EMAIL_USES_GOOGLE` (the email already belongs to a Google account) shows "This email is registered with Google. Continue with Google." on Page 2.
      - LoginScreen offers Google and keeps email + password. Error `EMAIL_USES_GOOGLE` shows "This email is registered with Google. Continue with Google."
      - The other pre-sign-up codes from the backend each get a message (codes arrive as `PreSignUp failed with error <CODE>.`; match on the code): `GOOGLE_EMAIL_NOT_VERIFIED` (verify the address with Google or sign up with email), `GOOGLE_EMAIL_INVALID` (Google sign-in failed, try email), `EMAIL_ACCOUNT_NOT_LINKABLE` (an account with this email exists, log in with the password), `SIGN_UP_UNAVAILABLE` (temporary problem, try again; retry is safe), `UNSUPPORTED_SIGN_UP` (generic error). The backend doc's suggested texts are shipped in EN + UR, marked `TODO(owner-copy)` for the owner's final wording.
      - Page 6 (name) starts empty. The Google display name is not prefilled, because names cannot be changed once saved.
      - The progress bar does not jump backwards for users who skip Pages 2 and 3.
      - Tests — new Google user, new email user (unchanged flow), returning complete user, returning incomplete user, account switch, and one test per sign-up error code.
    notes: ""

  # ─── F2: REAL PHOTOS, BLUR AND AVATARS ────────────────────────────────────

  - id: 18.F2.1
    title: Avatar images and key map
    agent: frontenddeveloper
    done: true
    tracking_issue: 214
    depends_on: []
    acceptance_criteria:
      - Installs the phase's native changes listed in the context summary (`npx expo install` where supported) and sets `"scheme": "knotify"` in `app.json`. Dev build runs on the emulator.
      - The 17 male and 12 female PNGs from `C:\Users\syede\KhandarAppAWS\KhandarApp\KhandarDemo\app\assets\stockImages\Male\` and `...\Female\` (outside this repo) are converted to WebP, 768 px, quality 80, into `assets/Avatars/Male/` and `assets/Avatars/Female/`. No PNG is added. A trial conversion came to about 0.9 MB in total.
      - `src/config/avatars.ts` maps `male1`…`male17` and `female1`…`female12` to `require()` calls, with `AvatarKey` type, `avatarsForSex(sex)` and `avatarSource(key)`. Unknown key → `undefined`, and the caller falls back to the default image.
      - Numbering follows the source file names. Key `male1` is NOT today's `assets/male/Male1.webp` (that picture is source file Male17). The default images stay where they are. A comment in the file says this.
      - Tests — every key resolves, and the key list equals the backend's allowed list: exactly `male1`…`male17` and `female1`…`female12` (`ALLOWED_AVATAR_KEYS_MALE` / `_FEMALE` in `knotify-backend/infrastructure/src/layers/observability/knotify_obs/reference_enums.py`; the test names that file in a comment).
    notes: "The source images are AI-generated. The owner confirms the right to ship them."

  - id: 18.F2.2
    title: Photo types, API client and one UserPhoto component
    agent: frontenddeveloper
    done: true
    tracking_issue: 215
    depends_on: [18.F2.1, backend:16.F2.8]
    acceptance_criteria:
      - Types `DisplayPhoto` and `PhotoSettings` under `src/types/api/`, matching the backend contract exactly. Every response type the backend changed is updated in this story: `display_photo` on deck and search `results[]`, bookmarks, blocks, username lookup, friends, profile by id (plus optional `gallery`) and profile/me (plus `public_photos_visible`, `friends_photos_visible`, `avatar_key`, `avatar_active`); notifications `actor_photo_url` → `actor_display_photo`; `photos_shared_by_me` on friends. `photo_url` and `chosen_profile_avatar` are removed from the types (the compiler then lists every place 18.F2.3 must change).
      - Any registration code that sends `chosen_profile_avatar` in `PATCH /v1/profile/me` now sets the avatar with `PATCH /v1/profile/photo-settings` instead (the backend ignores the old field).
      - `src/features/photos/api.ts` — queries and mutations for photos, settings and per-friend access. Success invalidates own profile, friends and the affected profile.
      - `UserPhoto` component takes `displayPhoto`, `sex`, `size: 'thumb'|'card'|'full'` and is the only component that turns `display_photo` into an image.
      - The image cache key is `photo_id + clear|blur + size`, not the URL, so a renewed signed URL does not download again and a blurred picture never reuses a clear one.
      - When a URL has expired, the owning query is refetched once. After that the default image is shown.
      - While loading it shows a neutral placeholder. It never shows an older picture of the same person.
      - On sign-out the image cache is cleared (`Image.clearMemoryCache()` and `Image.clearDiskCache()` from `expo-image`; a test asserts both are called).
      - Before upload, every photo (registration and profile edit) is resized to at most 1600 px on the longest side and saved as JPEG quality 0.8 on the phone, as `convertToJpeg` does today, so uploads stay small on slow networks. The server then makes the compressed WebP files.
      - `uploadPhoto` moves to `/v1/profile/gallery` — presigned POST, then `complete` (answers at once), then polls the photo's status about once a second until `ready` or `failed`, giving up after 60 s (the backend's processing budget is 50 s). The tile shows "processing" meanwhile. Error codes `invalid_image` and `photo_limit_reached` are mapped to labels.
      - Tests — each kind, blur/clear cache separation, expiry refetch, fallback.
    notes: "Client still sends JPEG (it already converts HEIC and PNG). The backend produces WebP."

  - id: 18.F2.3
    title: Use UserPhoto on every surface
    agent: frontenddeveloper
    done: true
    tracking_issue: 216
    depends_on: [18.F2.2]
    acceptance_criteria:
      - Replaced in — `Avatar`, `CandidateHero`, `HeroBlock`, `BookmarkCard`, `BlockedCard`, `ChatListRow`, `ChatRoomScreen` header, `FriendsListScreen`, `ExploreHomeScreen` (friends and requests), `IncomingRequestModal`, `RequestAcceptedModal`, `NotificationsDropdown`, `MenuHomeScreen`, the Menu tab icon, `MarriageLandingScreen` mapping.
      - `grep` finds no use of `photo_url`, `photos?.[0]` or `resolvePhotoOrGenderPlaceholder` in `src/` outside the mock fixtures.
      - No surface persists a photo URL or `display_photo` to device storage (AsyncStorage, MMKV, a persisted query cache, the onboarding draft). Where a list is persisted (e.g. bookmarks), only user ids are kept and the picture always comes from a fresh backend response, so an old clear photo cannot survive in storage. A test or grep check covers it.
      - The friend query used in the message list refetches when the screen gains focus, so a newly granted or removed permission shows up.
      - Lists request `thumb`, deck and hero `card` (or `full` when clear).
      - Existing screen tests updated. One test per surface for avatar, blurred, clear and default.
    notes: "Bookmarks: only user ids stay on the device (key dummy.bookmarks, old whole-profile values are rewritten as ids on first read and sent to the server once); the list and pictures come from GET /v1/bookmarks, add and remove call POST and DELETE. The cached own profile (profile.me) no longer stores display_photo. Photo expiry refetch is wired where the owning query is at hand (chat, friends, requests, notifications, menu, other profile); deck, bookmark and blocked cards fall back to the default picture after one failed load."

  - id: 18.F2.4
    title: Rebuild the registration photo page
    agent: frontenddeveloper
    done: true
    tracking_issue: 217
    depends_on: [18.F2.3]
    acceptance_criteria:
      - Grid of 6. Each uploaded photo has a checkbox "Main profile photo". The first upload is checked automatically. Exactly one is checked while any photo exists. Removing the main photo selects the next one.
      - Toggles 1 and 2 appear under the grid, both off, with a one-line explanation and the dependency behaviour from the context summary.
      - Below them a collapsed section "Prefer not to use photos? Choose an avatar", showing a scrolling 3-column grid for the user's sex. One avatar can be selected.
      - Choosing an avatar while photos exist asks for confirmation, then deletes the photos on the server and hides the grid and toggles. Cancel changes nothing.
      - Adding a photo while an avatar is selected clears the avatar.
      - The avatar section is hidden while photos exist, behind a small "Use an avatar instead" link.
      - Continue is allowed with photos, with an avatar, or with neither. It is blocked only while an upload is running or failed. With neither, a hint says a default picture will be used.
      - State comes from the server, so leaving and reopening the app restores it. The draft no longer stores photo URIs or keys (bump `schemaVersion`), and the final PATCH no longer sends them.
      - The sex must be saved first (`useEnsureSexSaved`, as today) for photos and avatars alike.
      - Tests for every rule above, including a failed delete when switching to an avatar.
    notes: ""

  - id: 18.F2.5
    title: Gallery section in profile edit
    agent: frontenddeveloper
    done: true
    tracking_issue: 218
    depends_on: [18.F2.4]
    acceptance_criteria:
      - New `GallerySection` on the Edit tab of `MyProfileScreen`, directly above `AccountSection` (logout and delete).
      - Add, remove and choose the main photo, maximum 6, sharing the grid component from 18.F2.4.
      - Toggle 1 and toggle 2, with the note "You can also show your photos to one friend from your chat with them."
      - Toggle 3 with the avatar's thumbnail beside it, shown only when an avatar was chosen.
      - Switching toggle 3 on shows the toast "Avatar in use. Your photos are now hidden from everyone, including friends you had shared them with."
      - Switching toggle 3 off returns to blurred photos, never straight to clear ones. If there are no photos, a hint says the default picture will be shown.
      - Switching toggle 1 on asks for confirmation once. Text near the toggles says hiding photos does not remove pictures people have already seen.
      - Toggles change on tap and go back with an error toast if the save fails.
      - The Preview tab reflects changes immediately.
      - Tests for each toggle combination, limit reached, and save failure.
    notes: ""

  - id: 18.F2.6
    title: Show my photos to this friend (chat room menu)
    agent: frontenddeveloper
    done: true
    tracking_issue: 219
    depends_on: [18.F2.5]
    acceptance_criteria:
      - The three-dot menu in `ChatRoomScreen` becomes a bottom sheet (`BottomSheet` from the catalog), because the current system alert cannot hold a switch. Unfriend and Block keep their behaviour and confirmations.
      - First row is the switch "Show my photos to {firstName}", with "Only {firstName} will see them."
      - Disabled with an explanation when the avatar is active, when toggle 1 or toggle 2 is already on, and when the user has no photos.
      - Hidden once the friendship has ended.
      - Tests — on, off, each disabled reason, save failure, unfriended room.
    notes: ""

  - id: 18.F2.7
    title: Friend and request profile views
    agent: frontenddeveloper
    done: true
    tracking_issue: 220
    depends_on: [18.F2.6]
    acceptance_criteria:
      - Friend profile — hero shows `display_photo`. A gallery section appears only if the response contains `gallery`. Tapping a picture opens it full screen with swipe between pictures.
      - Profile opened from a connection request — hero only, never a gallery, even if the response contained one.
      - `PhotoBlockSection` is replaced by the new gallery section.
      - Own profile preview shows own photos with a small badge "Others see this blurred" when that is the case.
      - Tests for the decision table at the end of the requirements document, row by row.
    notes: ""

  # ─── F3: IDENTITY DOCUMENT ────────────────────────────────────────────────

  - id: 18.F3.1
    title: Identity document page before the selfie
    agent: frontenddeveloper
    done: true
    tracking_issue: 221
    depends_on: [18.F2.7, backend:16.F3.2]
    acceptance_criteria:
      - New `PageIdDocumentScreen` between Page 29 (phone) and Page 30 (face intro). `PAGE_MAP` and `TOTAL_PAGES` become 32 steps. Every hard-coded page number from 30 up is moved, on Pages 29, 30, 31 and in `advance()` calls.
      - Two choices — photo (camera or library) or PDF (`expo-document-picker`). Images are converted to JPEG, longest side 2400 px so text stays readable. Maximum 10 MB.
      - Shows upload progress, then the file name or preview, with Replace.
      - Continue stays disabled until the server confirms the upload. Reopening the app restores the state from the server.
      - Short text says what the document is for, which types are accepted, and that other members never see it. Shipped as placeholder EN + UR copy marked `TODO(owner-copy)`; the owner supplies the final legal wording.
      - Temporary copies on the phone are deleted after upload.
      - If the selfie step receives `document_required`, the user is taken back to this page.
      - Tests — image, PDF, too large, wrong type, network failure and retry, resume.
      - "`context.md` → Before shipping gains two items: switch on the backend flag `require_identity_document` after release, and list identity documents in the Play Store and App Store privacy forms."
    notes: "Play Store and App Store privacy forms must list identity documents before release. After release the backend flag `require_identity_document` is switched on (backend / owner action, not part of this story)."

  # ─── F5: SOCIAL TAB — NEWS ────────────────────────────────────────────────

  - id: 18.F5.1
    title: Social tab with three subtabs
    agent: frontenddeveloper
    done: true
    tracking_issue: 222
    depends_on: [18.F3.1]
    acceptance_criteria:
      - Fifth bottom tab "Social" between Explore and Chat, with `SocialStack` and `SocialHomeScreen`.
      - Subtabs "Kashmir News", "International News" and "Reels", built the same way as the Explore subtabs. Only the visible one is mounted.
      - Five tabs fit on a 360 dp wide screen in English and Urdu.
      - Badges and hiding behaviour on the other tabs are unchanged.
    notes: ""

  - id: 18.F5.2
    title: News lists
    agent: frontenddeveloper
    done: true
    tracking_issue: 223
    depends_on: [18.F5.1, backend:16.F5.2]
    acceptance_criteria:
      - One list component for both news tabs, in a Google News style — a large lead card, then rows with source, headline, time ("3 h ago") and a thumbnail on the right.
      - Endless scrolling. Pull to refresh brings a new order. Returning to the tab within 10 minutes keeps the list and position.
      - Tapping opens the article in the in-app browser (`expo-web-browser`).
      - Missing or broken image → the row uses its full width. No grey box.
      - Headlines are shown in the publisher's language and stay left-to-right in the Urdu layout when they are in English.
      - Loading, empty, error and offline states. If cached articles exist they stay visible.
      - The list accepts an optional `renderInterstitial(index)` so adverts can be added later without rewriting it. It is unused now.
      - Tests — paging, refresh, missing image, open article, error.
    notes: "News is the safest place for future adverts. See the YouTube advert limits in the backend PRD."

  # ─── F6: SOCIAL TAB — REELS ───────────────────────────────────────────────

  - id: 18.F6.1
    title: Prototype the reels player (emulator, then owner check on a real phone)
    agent: frontenddeveloper
    done: true
    tracking_issue: 224
    depends_on: [18.F5.2]
    acceptance_criteria:
      - A throwaway screen plays 10 fixed YouTube Shorts ids in a `react-native-webview` using YouTube's official player, with the app id as the page address (`https://com.knotify.app`); YouTube requires that identification.
      - The subagent runs it on the Android emulator and writes the answers into the phase brainstorm file — does a vertical swipe starting ON the video change the reel; does sound start automatically; how long until playback; memory after 30 reels (`adb shell dumpsys meminfo com.knotify.app`).
      - "[owner] The owner repeats the four checks on the physical phone with a dev build and appends the results to the brainstorm file. If they disagree with the emulator, the phone result wins and 18.F6.2 follows it."
      - If swiping on the video does not work reliably on the emulator, the fallback is chosen here — swiping on the strip below the video plus a "next" button. Nothing may be laid over the player, not even a transparent layer that blocks its controls.
    notes: "The riskiest part of the phase on the frontend. One day at most, before building the real screen."

  - id: 18.F6.2
    title: Reels screen
    agent: frontenddeveloper
    done: true
    tracking_issue: 225
    depends_on: [18.F6.1, backend:16.F6.2]
    acceptance_criteria:
      - Full-height pages, one reel at a time. Swipe up for next, down for previous, with the deck's feel.
      - The portrait player has title, channel name, "Open in YouTube" and mute BELOW it.
      - Exactly one player plays. It starts only when its page is settled and more than half visible. At most the next one is prepared, paused.
      - Playback stops when leaving the tab, opening another screen or sending the app to the background. No background audio.
      - A reel that cannot be played (removed, blocked, asks for login) is skipped automatically. After 3 failures in a row an error state with Retry appears.
      - Seen reels are remembered on the phone (last 500) and left out until everything has been seen, then the feed starts over in a new order.
      - On a metered connection, playback still starts automatically. Data saver on → tap to play.
      - Tests for paging, single active player, skipping, seen list and pausing.
    notes: "OWNER DECISIONS 2026-12-13 (binding): (1) Navigation is the 18.F6.1 fallback: swipe on the strip below the video, a Next button, and the pager pages when a swipe starts anywhere outside the player; swipe on the video is not required here and the native RNCWebView.onTouchEvent patch is deferred (context.md follow-up). Nothing is laid over the player. (2) Sound on by default, mute toggle below the player. (3) Time-to-play target about 1 s: applied the cheap speed-ups, MEASURED about 2.8 to 3.1 s median on the emulator, target NOT met (numbers in the brainstorm file). (4) Memory: ONE WebView only, every other page unmounted; prepare-next is not built (no dev switch) because two players caused ANRs; app PSS flat over 30 reels. (5) Prototype folder, dev entry button, its test deleted. Built: instagram items are left out of the feed without counting as failures (PLAYABLE_SOURCES in reelsPaging.ts, 18.F6.3 adds it plus a ReelPlayer case). Data saver is an in-app switch (NetInfo has no Android Data Saver signal; metered still autoplays). Dev backend GET /v1/reels returned zero reels on 2026-12-13, so the emulator run used a temporary uncommitted mock."

  - id: 18.F6.3
    title: Hand-picked Instagram reels in the same feed
    agent: frontenddeveloper
    done: true
    tracking_issue: 226
    depends_on: [18.F6.2, backend:16.F6.3]
    acceptance_criteria:
      - `source: 'instagram'` items use Instagram's official embed in the same page layout, labelled "Instagram", with "Open in Instagram".
      - Instagram embeds do not start by themselves, so the page shows Instagram's own play button. This difference is accepted.
      - A preview card (thumbnail if available, "Instagram" label, "Open in Instagram") exists and is used when the embed shows a login wall or fails to load. The subagent checks the embed on the emulator and records whether a login wall appears.
      - "[owner] The owner checks two hand-picked Instagram reels on the physical phone and records in the brainstorm file whether the embed plays or shows a login wall."
      - The feed works unchanged when the backend switches Instagram off.
      - Instagram's public embed gives no title or author, so most hand-picked items arrive with the placeholders `title: "Instagram reel"`, `author_name: "Instagram"`, `author_url: "https://www.instagram.com/"`. Treat those as absent: show no title or channel line, only the "Instagram" label and "Open in Instagram". Real values (when the owner supplied them) are shown as usual.
    notes: "Uses the backend's hand-picked list (16.F6.3). Automatic Instagram discovery comes in a later phase. 2026-12-13 built: embed address is the reel embed page loaded by a WebView; no thumbnail exists in the feed items, so the card is label + short reason + Open in Instagram; a card is NOT a failure (reel stays, not skipped, does not count toward the 3 failures); Instagram reels have no mute button; emulator showed NO login wall (results in the brainstorm file)."

  # ─── F7: VERIFICATION ─────────────────────────────────────────────────────

  - id: 18.F7.1
    title: Full check on real devices and clean-up
    agent: frontenddeveloper
    done: false
    tracking_issue: 227
    depends_on: [18.F1.2, 18.F2.7, 18.F3.1, 18.F5.2, 18.F6.3, backend:16.F1.3]
    acceptance_criteria:
      - The subagent builds the release APK, measures its size against the 63 MB baseline (more than 5 MB growth must be explained), and runs a smoke pass on the emulator (register with photos, with an avatar, with neither; open deck, friends, chat, Social).
      - The subagent writes an owner checklist into the phase brainstorm file covering every `[owner]` item from earlier stories plus the four device checks below, with exact steps.
      - "[owner] With the release APK on the phone and a second account on the emulator — register with Google, with photos, with an avatar, and with neither; then walk the visibility table in both directions."
      - "[owner] Each toggle is switched while the other device is open. The other device shows the change after a refresh."
      - "[owner] A proxy capture confirms that no clear image URL is delivered to a viewer who should see a blurred one."
      - "[owner] Account deletion works for a Google account, and the same Google account can register again."
      - The owner's results are recorded in the brainstorm file and `context.md`. Any failure becomes a fix on the phase branch before the phase is marked done.
      - `TODO(mock-only)` photo surfaces listed in `context.md` are removed. `context.md`, `architecture.md` and the index are updated.
    notes: "AGENT PART DONE 2026-12-13 (7913cd6) — awaiting owner device checks (see brainstorm checklist). Release APK 64,863,173 bytes vs 63,216,474 baseline (+1.65 MB, under the 5 MB limit; avatars +1.0 MB, classes5.dex 0.69 MB, bundle +0.23 MB). Emulator smoke pass PASS for deck, friends, chat, Social news and reels, My profile gallery section; registration runs (photos / avatar / neither) not possible for an agent (e-mail code, selfie, ID document; AWS credentials expired) and moved to the owner checklist. Mock-only Page 31 selfie write + draft field removed. architecture.md section 11.11 added. Story stays done: false and the phase stays open until the owner records results. Gate for calling the phase done. 2026-12-13: no longer depends on backend:16.F1.4 (Plus -> Essentials), which the backend owner deferred to LATER; depends on 16.F1.3 (the Google pre-sign-up trigger), which is what this story exercises."
