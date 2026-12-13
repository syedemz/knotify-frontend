/**
 * Onboarding wizard draft schema (schemaVersion 8).
 *
 * Migration policy: stored version-5, version-6 and version-7 drafts are
 * migrated (see {@link migrateDraft}); any other version is discarded and
 * onboarding starts fresh. Photos live on the server and the identity document is never kept
 * on the device, so the draft stores no picture paths, keys or document data.
 *
 * Version history:
 * - v1: initial schema
 * - v2: added `photoPreviewUris`, `notificationPermissionStatus`, `locationPermissionStatus`
 * - v3: added `phone_number` (story 10.2)
 * - v4: added `faceSelfieUri` (story 11.2)
 * - v5: added `selfie_key`, `profile_image_keys` (story 17.F8.4 / 17.F8.5)
 * - v6: removed `photoPreviewUris` and `profile_image_keys`; the registration
 *   photo page reads the gallery and avatar from the server (story 18.F2.4)
 * - v7: no new field; `currentPage` values from 30 up moved by one because the
 *   identity-document page became step 30 (story 18.F3.1)
 * - v8: added `ownerSub`, the account the draft belongs to, so a different
 *   account on the same phone starts empty (story 18.F1.2)
 *
 * @module features/onboarding/draftSchema
 */

import type { UserProfileWritable } from '@/types/api/UserProfile';

/**
 * Draft-local sex type.
 *
 * `UserProfile.sex` is `'Male' | 'Female' | null` (nullable in the DB for
 * API responses). Inside the draft we only ever write `'Male'` or `'Female'`;
 * `null` is not a valid draft value. Using a narrower type here catches any
 * attempt to write `null` to the draft at compile-time.
 */
export type DraftSex = 'Male' | 'Female';

/**
 * Draft-local profile fields shape.
 *
 * Identical to `Partial<UserProfileWritable>` except that `sex` is narrowed
 * from `'Male' | 'Female' | null` (its DB-column type) to `'Male' | 'Female'`
 * (the only values that make sense inside the onboarding wizard draft).
 *
 * This satisfies the phase-3 acceptance criterion that `OnboardingDraft.sex`
 * is typed `'Male' | 'Female' | undefined` — via `Partial<>` the field
 * becomes optional, so the effective type is `'Male' | 'Female' | undefined`.
 */
export type DraftFields = Partial<Omit<UserProfileWritable, 'sex'>> & {
  sex?: DraftSex;
};

/**
 * A single sibling entry captured on page 19 (Page19SiblingsScreen).
 *
 * This is a client-side scaffold — the backend `siblings` table stores
 * additional columns (`sibling_id`, `user_id`, `created_at`). Those are
 * server-assigned and not part of the draft.
 */
export interface SiblingDraft {
  /** Sibling's name. */
  name: string;
  /**
   * Sibling's age in years, or `null` if not provided.
   * NOTE: the DB stores `sibling_age` as TEXT to allow entries like 'late 20s';
   * the draft uses `number | null` while the user is filling the form.
   */
  age: number | null;
  /** Sibling's marital status, or `null` if not provided. */
  maritalStatus: string | null;
  /**
   * Sibling's gender (`'Male'` or `'Female'`), or `null` if not yet selected.
   * Sourced from `options.gender`.
   */
  gender: 'Male' | 'Female' | null;
  /**
   * Sibling's profession, or `null` if not provided.
   * Validated by `isValidProfession` (max 35 chars).
   */
  profession: string | null;
}

/**
 * The in-progress onboarding wizard state, persisted to `expo-secure-store`
 * under the `onboarding.draft` key between app sessions.
 *
 * Shape matches architecture.md §11.2.4.
 *
 * @see useOnboardingDraft for the hook that reads/writes this type.
 */
export interface OnboardingDraft {
  /**
   * Schema version. Always `8` for the current draft shape.
   * Increment this number when the shape changes in a breaking way.
   */
  readonly schemaVersion: 8;

  /**
   * The Cognito `sub` of the account this draft belongs to, or `null` while no
   * account has signed in yet (the email flow fills Page 2 before sign-in).
   * The first signed-in account claims a `null` draft; a different account
   * replaces the draft with an empty one (see `claimFor` in `useOnboardingDraft`).
   */
  ownerSub: string | null;

  /**
   * The furthest checkpoint the user has reached.
   * - `'firstCheckpoint'`  — completed page 8; resumes at page 9.
   * - `'secondCheckpoint'` — completed page 14; resumes at page 15.
   * - `null`               — no checkpoint reached; resumes at page 1.
   *
   * This value NEVER regresses — once set to `'secondCheckpoint'`,
   * back-navigation must not overwrite it with `'firstCheckpoint'` or `null`.
   */
  lastCheckpoint: 'firstCheckpoint' | 'secondCheckpoint' | null;

  /**
   * The wizard page the user is currently on (1–32).
   * Updated on every navigate() call so the app can highlight the right step.
   */
  currentPage: number;

  /**
   * Accumulated profile field values.
   *
   * Typed as {@link DraftFields} rather than `Partial<UserProfileWritable>`
   * so that `sex` is constrained to `'Male' | 'Female' | undefined` — the
   * DB-level `null` is excluded because the wizard never writes `null` for sex.
   * Only fields the user has actually filled are present.
   */
  fields: DraftFields;

  /**
   * Sibling records captured on page 19. Empty array before page 19.
   */
  siblings: SiblingDraft[];

  /**
   * Notification permission status at the time the user responded to the
   * system prompt, or `null` if the prompt has not been shown yet.
   */
  notificationPermissionStatus:
    | 'granted'
    | 'denied'
    | 'undetermined'
    | null;

  /**
   * Location permission status at the time the user responded to the
   * system prompt, or `null` if the prompt has not been shown yet.
   */
  locationPermissionStatus:
    | 'granted'
    | 'denied'
    | 'undetermined'
    | null;

  /**
   * Validated phone number in E.164 format (e.g. `+919812345678`), or `null`
   * if the user has not yet entered a valid phone number on page 29.
   *
   * Written by `Page29PhoneScreen` via `update({ phone_number: … })`.
   * SMS OTP verification is deferred per §17.23.
   */
  phone_number: string | null;

  /**
   * Local device URI of the face selfie captured on page 31, or `null` if the
   * user has not yet completed face capture.
   *
   * Client-only — not sent to the backend as-is (photo upload deferred per §17.14).
   * Written by `Page31FaceCaptureScreen` via `setFaceSelfieUri()`.
   */
  faceSelfieUri: string | null;

  /**
   * S3 object key for the user's registration selfie, or `null` if the selfie
   * has not yet been uploaded.
   *
   * Written by `Page31FaceCaptureScreen` via `setSelfieKey()` on successful
   * upload. Included in the final PATCH body by `buildPatchBody`.
   */
  selfie_key: string | null;

  /**
   * The `sex` value already persisted to the backend by the early
   * `PATCH /v1/profile/me` (see `useEnsureSexSaved`), or absent when it has
   * not been saved yet.
   *
   * The backend picks the S3 bucket for photo/selfie presigns from the stored
   * sex, so it must be saved before the first upload. Once set, sex is
   * write-once server-side: Page 5 locks the selection to this value.
   * Optional so drafts persisted before this field existed still load.
   */
  sexSavedToBackend?: DraftSex;

  /** Timestamps for when the draft was first created and last modified. */
  timestamps: {
    /** ISO-8601 string — when the draft was first created. */
    createdAt: string;
    /** ISO-8601 string — when the draft was last written to secure-store. */
    updatedAt: string;
  };
}

/**
 * Returns a fresh, empty draft for a new onboarding session.
 *
 * @returns A default {@link OnboardingDraft} with schemaVersion 8.
 */
export function createEmptyDraft(): OnboardingDraft {
  const now = new Date().toISOString();
  return {
    schemaVersion: 8,
    ownerSub: null,
    lastCheckpoint: null,
    currentPage: 1,
    fields: {},
    siblings: [],
    notificationPermissionStatus: null,
    locationPermissionStatus: null,
    phone_number: null,
    faceSelfieUri: null,
    selfie_key: null,
    timestamps: {
      createdAt: now,
      updatedAt: now,
    },
  };
}

/** First page whose number moved up by one when the identity-document page was inserted at 30. */
const FIRST_SHIFTED_PAGE = 30;

/**
 * Brings a stored draft to the current schema.
 *
 * - version 8: returned unchanged.
 * - version 7: gains `ownerSub: null` (the first account to sign in claims it).
 * - version 6: the identity-document page was inserted at step 30, so a saved
 *   `currentPage` of 30 or more moves up by one (face intro 30 -> 31, face
 *   capture 31 -> 32). Every answer is kept; `ownerSub` is added as `null`.
 * - version 5: the photo fields are dropped (photos are kept on the server
 *   now), the page shift of version 6 applies, every other answer is kept.
 * - any other version: discarded, onboarding starts fresh.
 *
 * @param stored - The parsed JSON read from secure storage.
 * @returns A draft of the current schema.
 */
export function migrateDraft(stored: { readonly schemaVersion: number }): OnboardingDraft {
  if (stored.schemaVersion === 8) {
    return stored as OnboardingDraft;
  }
  if (stored.schemaVersion === 7) {
    return { ...stored, ownerSub: null, schemaVersion: 8 } as unknown as OnboardingDraft;
  }
  if (stored.schemaVersion === 6 || stored.schemaVersion === 5) {
    const { photoPreviewUris: _uris, profile_image_keys: _keys, ...kept } = stored as unknown as Record<string, unknown>;
    const savedPage = typeof kept['currentPage'] === 'number' ? kept['currentPage'] : 1;
    const currentPage = savedPage >= FIRST_SHIFTED_PAGE ? savedPage + 1 : savedPage;
    return { ...kept, currentPage, ownerSub: null, schemaVersion: 8 } as unknown as OnboardingDraft;
  }
  return createEmptyDraft();
}
