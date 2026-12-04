# Phase 17 brainstorm — Core feature round-up

## 2026-12-03 16:00 brainstorm

Pre-implementation review of `implementationplan/phase-17-core-features.md` (24 stories across groups F1–F8) against:
- Backend counterpart `knotify-backend/implementationplan/phase-15-core-features.md`
- Design spec `docs/superpowers/specs/2026-11-27-phase-17-core-features-design.md`
- Source-file reality (verified existence + current shape)
- `QA/nextsteps.txt` user directive
- Memory artefacts, package.json, recent git drift

---

### A. CRITICAL — must resolve before dispatch

**A1. `backend:F1.7` is a phantom dependency (story 17.F2.3 only).**
Story 17.F2.3 declares `depends_on: [backend:F1.7]`. The backend phase-15 PRD has no `15.F1.7` story. Lines 187–198 of the backend PRD are a pre-F2.1 explanatory comment stating that the push-tokens Lambda (`infrastructure/src/functions/push_tokens/handler.py`), the DynamoDB `push_devices` table, the `push_fanout` Lambda, and the Secrets-Manager Expo credential (`knotify-prod-expo-push-credential`) were all shipped pre-phase-15 and no new backend story is needed.
- Effect on scheduling: the dependency never resolves because it never existed. A strict topological sort would hold F2.3 forever.
- Fix option 1 (recommended): change `depends_on: [backend:F1.7]` → `depends_on: []` in 17.F2.3, add a note `"POST /v1/push-tokens already live pre-phase-15"`.
- Fix option 2: change to `depends_on: [backend:pre-existing]` as an advisory string; main agent treats as satisfied.

**A2. Page numbering drift in story 17.F8.4.**
AC text says "Page 29 profile-image upload" and references `src/features/onboarding/screens/Page29PhotosScreen.tsx`. The actual file is `Page28PhotosScreen.tsx`. The onboarding flow renumbered at some point (Page 29 is now `Page29PhoneScreen.tsx` — phone capture, not photos).
- Effect: AC references a non-existent file; developer agent will either fail the search or land changes on the wrong screen.
- Fix: s/Page 29/Page 28/ and s/Page29PhotosScreen/Page28PhotosScreen/ throughout 17.F8.4. Verify the F8.5 Page 31 selfie reference is still correct (confirmed: `Page31FaceCaptureScreen.tsx` exists).

**A3. Context.md drift since phase 16.**
`context.md` "Recent changes" stops at 2026-11-17 with phase 16 marked "PR #159 ready for user review + squash-merge." Between then and now (2026-12-03), the following commits landed on `development` without context.md entries:
- `b4ce2fa` Merge PR #168 "placeholder-images-and-logout"
- `c5f6d32` feat(profile): thread fallbackSex through remaining avatar callers
- `cbe94ee` feat(profile): gender placeholder images + logout action
- `17888b3` fix(ci): mock-factory key + UR label parity for logout keys
- `cde9d52` "new major phase"
- Phase 17 PRD was also created (2026-11-27) and index flipped `ready: true` (2026-12-03) without a context.md entry.
- Effect: future session-resume reconciliation will flag "docs say phase 16 WIP but git shows post-phase-16 state."
- Fix: add a reconciliation entry to `context.md` Recent changes summarizing (a) phase 16 merged + tagged (or if untagged, note that explicitly), (b) PR #168 content, (c) phase 17 PRD created and now `ready: true`. Also check `git tag -l 'phase-16-complete'` and apply the tag if missing (per `gitbranching.md`).

---

### B. HIGH — flag to user, non-blocking but should be acknowledged

**B1. New dependencies require pre-authorization.**
Phase 17 adds two npm packages, documented in the PRD but worth user-confirming at kickoff:
- `@miblanchard/react-native-slider` (17.F5.4, dual-thumb age slider). Alternative: check if `@react-native-community/slider` is already present — it's single-thumb, so dual-thumb needs a different library. The PRD leaves a tiny escape hatch ("if an alternative RN-only slider in the existing catalog works, use it instead"). Current `package.json` has neither; `@miblanchard/react-native-slider` is the pragmatic choice.
- `expo-blur` (17.F7.2, EditModal BlurView backdrop). No alternative in the Expo managed workflow; hard requirement. The `rgba(0,0,0,0.4)` fallback is only for platforms where BlurView renders degraded.

**B2. `backend:F1.7` aside, all other backend deps are `done: true`.**
Verified: 15.F1.3, 15.F1.5, 15.F2.2, 15.F4.1, 15.F4.3, 15.F5.2, 15.F7.1 all green. Backend phase 15 is marked complete (last story 15.F8.6 shipped 2026-11-29).

**B3. `wip_deck_backend_wiring.md` still exists; F1.1 housekeeping is real.**
Confirmed at `C:/Users/syede/.claude/projects/C--Users-syede-Claude-Master-knotify-frontend/memory/wip_deck_backend_wiring.md`. MEMORY.md entry at line 4 must be removed in the same commit as the file deletion (per F1.1 AC).

**B4. Story F4.7 `reason: 'blocked'` copy reveals the block relationship — product decision needed.**
AC 17.F4.7 says: on `can_request: false, reason: 'blocked'`, render body `"This user has blocked you"`. That directly discloses the blocking relationship. Elsewhere in the same AC: "No identity leak."
These conflict. Typical block UX hides the distinction between "blocked" and "doesn't match criteria" (both surface as a generic refusal) so the sender can't reverse-engineer whether they've been blocked.
- Option A (current PRD): expose "You've been blocked" directly. Honest, no ambiguity, but outs the blocker.
- Option B: collapse `blocked` and `criteria_not_met` into a single generic message ("You can't send this request right now"). The backend still returns the distinct reason, the frontend just renders generic copy for both.
- Option C: show "blocked" only to admins/support; show "criteria_not_met" copy to end-users regardless of real reason.
- Recommendation: Option B (aligns with industry pattern + "no identity leak" clause). **User should confirm before F4.7 ships.**

---

### C. MEDIUM — specification clarity, developer should decide at dispatch

**C1. F5 group story-count asymmetry vs backend.**
Frontend has F5.4, F5.5, F5.6, F5.7 (no F5.1–F5.3). Backend has 15.F5.1, 15.F5.2, 15.F5.3. This is intentional — the frontend's F5.1–F5.3 slots don't exist because the "deck Lambda filter application," "GET/PATCH filters endpoints," and "inbound-profession defense-in-depth" are backend-owned. But the asymmetry isn't documented inline, and a reader comparing phase-17 and phase-15 PRDs side-by-side will find it jarring.
- Fix (cosmetic): add a one-line comment in the F5 group header of the frontend PRD: `# F5.1–F5.3 are backend-only. See knotify-backend/phase-15 F5.1–F5.3.`
- Same treatment applies to F2 (frontend starts at F2.3 because F2.1–F2.2 are backend) and F8 (frontend starts at F8.3 because F8.1–F8.2 are backend).

**C2. F4.6 extraction decision is left to the developer.**
Quote from AC: "Replace the existing `BookmarkCard` usage with `ProfileCardTile` (or keep `BookmarkCard` as a thin wrapper — your call)."
This is an API-shape decision that affects downstream callsites. Developer should NOT be left to choose — the decision has grep-ripple-effect.
- Recommendation: specify "replace fully" (delete `BookmarkCard.tsx`, update all callsites to `ProfileCardTile`). A thin wrapper buys nothing and leaves two names for the same thing.

**C3. Non-trivial dependency chain through F5 → F6.**
Topological order derived from `depends_on`:
```
Roots (no in-phase deps):
  17.F1.1, 17.F3.1, 17.F7.2

Depend only on roots or backend:
  17.F2.3 → (after A1 fix)
  17.F4.4, 17.F4.5, 17.F4.6, 17.F4.7
  17.F5.5, 17.F6.1
  17.F7.6, 17.F8.3

Second tier:
  17.F2.4 → F2.3
  17.F5.4 → F1.1 + F5.5
  17.F5.6 → F5.5
  17.F6.2 → F6.1
  17.F7.3, F7.4, F7.5 → F7.2 + F7.6
  17.F8.4, F8.5 → F8.3

Third tier:
  17.F2.5 → F2.4
  17.F5.7 → F5.6 + F6.1

Fourth tier:
  17.F2.6 → F2.5
```
Linear execution order (one valid topological sort): F1.1 → F3.1 → F7.2 → F2.3 → F2.4 → F2.5 → F2.6 → F4.4 → F4.5 → F4.6 → F4.7 → F5.5 → F5.4 → F5.6 → F6.1 → F6.2 → F5.7 → F7.6 → F7.3 → F7.4 → F7.5 → F8.3 → F8.4 → F8.5. Twenty-four serial dispatches.

**C4. F7.5 siblings field name is not pinned.**
AC: "Renders a list of siblings from the current `preferences.siblings` (or wherever phase 7 persisted siblings — honor the existing field name)."
Phase 7 shipped the siblings shape. Developer must grep to find it rather than reading a pinned AC. Minor friction.
- Fix (optional): resolve during dispatch to F7.5. Grep `preferences\.siblings\|siblings:` and bake the correct key into the AC before dispatching.

**C5. F7.6 cross-surface invalidation scope.**
AC lists five invalidation targets on profile mutation success: `['profile','me']`, `['deck']`, `['profile', <any userId>]`, `['friends']`, `['rooms']`. The `['profile', userId]` key was added in phase 16 story 16.FR3 for `useProfileQuery(userId)`. Predicate `q => q.queryKey[0] === 'profile'` matches both `['profile','me']` and `['profile', userId]` — sound. One omission check: should `['can-request', <any userId>]` (introduced in F4.7) also invalidate when a user edits their own profile? If a profile edit affects whether others can request them (e.g. inbound-profession filter via phase-17 F5 — which is also a profile edit), yes.
- Recommendation: add `['can-request']` predicate-match to the invalidation list in F7.6.

**C6. F8.5 keeps mock-only secure-store write alive alongside real S3 upload.**
AC: "Retain the existing `TODO(mock-only)` secure-store write — the mock surface lives alongside the real upload until phase-11/12 teardown fully retires the mock pipeline."
This introduces dual-mode persistence during the mock window. The `context.md` "Before shipping" checklist items 6–8 (delete secure-store snapshot, read, migration) will now have a load-bearing coupling to F8.5. Worth cross-referencing: when the user does the pre-production teardown, they must do F8.5's secure-store write deletion AND F8.5's test updates, not just the pre-existing items 6–8.
- Action: at F8.5 completion, append a bullet to the `context.md` "Before shipping" checklist noting the dual-mode coupling and the exact grep gate for teardown.

---

### D. LOW — informational, no action required

**D1. 24 stories, 7 feature slices, serial execution.**
Phase 17 is the largest phase of the project by a wide margin. Even if each story takes half a working day of model time, this is a multi-week dispatch loop. The user should budget accordingly.

**D2. No `crypto-js` needed for F5.6.**
Package.json does not include `crypto-js`. PRD says "prefer `crypto-js` if already in deps, otherwise plain stringify-sort is acceptable." Implementation path: deterministic stringify-sort. No new dep.

**D3. `lucide-react-native@^1.25.0` already installed.**
Used by F4.4/F4.5 (`Ban`), F7.2 (`Pencil`), F7.4 (`Lock`). No add.

**D4. Design spec (2026-11-27) and PRD are internally consistent.**
No contradictions found between the spec and the per-story ACs on the sampled points (professional category split strings, EditModal backdrop treatment, deck exhaustion copy removal, notifications count-badge vs plain-dot, filter sections). Spec has no outstanding `TBD`/`OPEN` markers.

**D5. QA/nextsteps.txt coverage is complete.**
All 7 user directives (expo notifications, chat pagination, blocking UX, filtering, deck shuffle, profile edit, S3 uploads) are captured in the PRD. Nothing from `nextsteps.txt` is orphaned.

**D6. Recent PR #168 (placeholder images + logout) has minimal conflict surface.**
`Avatar.tsx`, `CandidateHero.tsx`, and other avatar callsites got a new `fallbackSex` prop. Phase 17 stories that touch these files (F1.1 overflow audit on `CandidateHero`) will work around it — prop additions are compatible with the overflow styling changes. No merge conflict risk.

---

### Summary — recommended pre-dispatch actions

1. **Must fix in PRD before dispatch:**
   - A1: drop or re-label `backend:F1.7` in 17.F2.3.
   - A2: fix Page 29 → Page 28 references throughout 17.F8.4.
   - A3: add a reconciliation entry to `context.md` capturing phase 16 completion + PR #168 + phase 17 PRD creation; tag `phase-16-complete` if missing.
   - B4: user picks copy policy for F4.7 `reason: 'blocked'` — reveal or collapse.

2. **Should fix in PRD before dispatch (cheap):**
   - C1: add F5/F2/F8 backend-only comment headers.
   - C2: pin F4.6 "replace, don't wrap."
   - C5: add `['can-request']` to F7.6 invalidation list.

3. **Can be handled at per-story dispatch time:**
   - B1: user authorises the two new deps at kickoff.
   - C4: resolve F7.5 siblings field name via grep at F7.5 dispatch.
   - C6: F8.5 dispatch brief should mention the teardown-checklist append.

4. **Pure execution guidance (no PRD edit):**
   - C3 topological order above.
   - D1 scope awareness (24 stories, multi-week).

---

### Question for the user

Address these gaps in the PRD and re-run `/implement-phase 17`, or proceed with the current PRD and absorb the fixes inline during per-story dispatch? [address / proceed]

Recommendation: **address** at minimum items A1, A2, A3, and B4 — these are either broken pointers (A1, A2), stale bookkeeping (A3), or product decisions (B4) that warrant an explicit answer before dispatch. The B/C/D items can be absorbed inline without a re-run.

## 2026-12-03 17:00 brainstorm — re-run after user-resolved concerns

User answered all concerns inline in `QA/concerns.txt`:
- **A1** APPROVE — drop phantom `backend:F1.7` on 17.F2.3; applied.
- **A2** APPROVE — Page29→Page28 fix on 17.F8.4; applied.
- **A3** APPROVE — context.md reconciliation entry + `phase-16-complete` git tag; applied (tag pushed to origin).
- **B4** Option B — collapse `blocked` and `criteria_not_met` reason copy to prevent identity leak; applied.
- **C1** APPROVE — backend-only group-header comments on F2/F5/F8; applied.
- **C2** REJECT original "replace fully" recommendation. User picked a new Option 2 (follow-up): create standalone `BlockedCard.tsx` next to `BookmarkCard.tsx`, visually matching but a sibling — do NOT touch `BookmarkCard.tsx`, no shared extraction. Applied.
- **C5** APPROVE — add `['can-request']` predicate-match to the 17.F7.6 invalidation list; applied.

No new findings in this pass. Proceeding to Step 1 (create 24 tracking issues + bind `tracking_issue:` fields to PRD), then dispatching story 17.F1.1.

