/**
 * Frontend view type for the `users` table.
 *
 * Derived from `knotify-backend/db-schema.json` (migrations 0000–0018, §14 of
 * architecture.md). This type mirrors every column the backend exposes in its
 * REST responses — authority is `db-schema.json`, not this file.
 *
 * NOTE: `preference_vector` MUST NOT appear in `UserProfile`. The backend
 * strips it from all API responses (pgvector column, backend-computed only).
 * If a future migration adds a new user column, add it here AND to the
 * db-schema.json type guard in the same PR.
 *
 * @module types/api/UserProfile
 */

import type { DisplayPhoto, GalleryEntry } from './DisplayPhoto';

/**
 * One sibling as returned in `GET /v1/profile/me` → `siblings[]`.
 *
 * `sibling_age` is the wire field (DB TEXT, so it may arrive as a string such
 * as `'24'` or free text such as `'late 20s'`). `age` is the legacy display
 * field used by the phase-12 dummy fixtures; real responses never send it.
 */
export interface ProfileSibling {
  readonly name?: string | null;
  readonly sibling_age?: string | number | null;
  readonly age?: number | null;
  readonly marital_status?: string | null;
  readonly gender?: string | null;
  readonly profession?: string | null;
}

/**
 * The shape of a user row as returned by the REST API.
 *
 * Fields map 1-to-1 to `db-schema.json → tables.users.columns`, with the
 * following exclusions:
 * - `preference_vector` — never exposed by the backend (stripped at the API layer).
 *
 * Nullable DB columns become `string | null` (or the appropriate primitive | null).
 * Non-nullable columns are required.
 *
 * @see UserProfileWritable for the subset safe to send in PATCH bodies.
 */
export interface UserProfile {
  /** Cognito `sub` — the user's immutable UUID primary key. */
  readonly user_id: string;

  /** Verified email address. Non-nullable in DB. */
  readonly email: string;

  /** Optional phone number. */
  readonly phone_number: string | null;

  /**
   * Optional username. Unique case-insensitively. Required at profile
   * completion. Rename is rate-limited to once per 30 days in the API layer.
   */
  readonly username: string | null;

  /** Given name. Immutable after first non-null set. Required at completion. */
  readonly first_name: string | null;

  /** Family name. Immutable after first non-null set. Required at completion. */
  readonly last_name: string | null;

  /** Biological sex. Immutable after set. Required at completion. */
  readonly sex: 'Male' | 'Female' | null;

  /**
   * ISO-8601 date string (YYYY-MM-DD). Immutable after set.
   * Required at completion. Drives the `age` generated column.
   */
  readonly birthday: string | null;

  /**
   * Age in years, computed by the DB from `birthday`.
   * Read-only — never send in PATCH bodies (excluded from {@link UserProfileWritable}).
   */
  readonly age: number | null;

  /** Religion text. Immutable after set. Required at completion. */
  readonly religion: string | null;

  /** Religious subsect. Immutable after set. Required at completion. */
  readonly subsect: string | null;

  /** Personal religious observance level. Required at completion. */
  readonly religious_level: string | null;

  /**
   * The picture to show, decided by the server for this viewer (SELF tier on
   * own profile, FRIEND or PUBLIC on other users). Render it only through
   * `UserPhoto`.
   */
  readonly display_photo: DisplayPhoto;

  /** Own profile only: everyone sees clear photos when `true`. */
  readonly public_photos_visible: boolean;

  /** Own profile only: all friends see clear photos when `true`. */
  readonly friends_photos_visible: boolean;

  /** Own profile only: the chosen avatar key, or `null` when none was chosen. */
  readonly avatar_key: string | null;

  /** Own profile only: the chosen avatar replaces photos everywhere when `true`. */
  readonly avatar_active: boolean;

  /** Name of college or university attended. Required at completion. */
  readonly college_name: string | null;

  /** City of current residence. Required at completion. */
  readonly current_residence_city: string | null;

  /** Country of current residence (full name). Required at completion. */
  readonly current_residence_country: string | null;

  /**
   * ISO 3166-1 alpha-2 country code for current residence.
   * Required at completion.
   */
  readonly resident_country_code: string | null;

  /** District within current residence city. Required at completion. */
  readonly district: string | null;

  /** Highest level of education achieved. Required at completion. */
  readonly education_level: string | null;

  /** Name of current or most recent employer. Required at completion. */
  readonly employer_name: string | null;

  /** Employment type (e.g. full-time, self-employed). Required at completion. */
  readonly employment_type: string | null;

  /** Family's residential address. Required at completion. */
  readonly family_residence_address: string | null;

  /**
   * Whether the father is retired. Stored as TEXT in DB (not boolean).
   * Required at completion.
   */
  readonly father_retired: string | null;

  /** Father's occupation. Required at completion. */
  readonly fathers_job: string | null;

  /** Father's name. Required at completion. */
  readonly fathers_name: string | null;

  /** Year of graduation from highest degree program. Optional. */
  readonly graduation_year: number | null;

  /** Whether the user has children. Required at completion. */
  readonly has_children: boolean | null;

  /**
   * Higher secondary school or college name. Required at completion.
   * (E.g. A-levels institution, 11th–12th grade school.)
   */
  readonly higher_secondary: string | null;

  /** Year of higher secondary completion. Optional. */
  readonly higher_secondary_passing_year: number | null;

  /** Name of highest degree credential. Required at completion. */
  readonly highest_degree: string | null;

  /** High school (secondary school) name. Required at completion. */
  readonly high_school: string | null;

  /** Year of high school completion. Optional. */
  readonly high_school_passing_year: number | null;

  /** Current or most recent job title. Required at completion. */
  readonly job_title: string | null;

  /** Marital status. Required at completion. */
  readonly marital_status: string | null;

  /**
   * Intended marriage timeline. Defaults to `'Not Provided'` in DB (never NULL
   * for new rows after migration 0012). NOT in `requiredForCompletion`.
   */
  readonly marriage_time: string | null;

  /**
   * Whether the mother is retired. Stored as TEXT in DB (not boolean).
   * Required at completion.
   */
  readonly mother_retired: string | null;

  /** Mother's occupation. Required at completion. */
  readonly mothers_job: string | null;

  /** Mother's name. Required at completion. */
  readonly mothers_name: string | null;

  /** Whether the user is willing to move abroad. Required at completion. */
  readonly move_abroad: boolean | null;

  /** Office or workplace address. Required at completion. */
  readonly office_address: string | null;

  /** Desired partner's religious observance level. Optional. */
  readonly partners_religious_level: string | null;

  /** Professional category (broad occupational grouping). Required at completion. */
  readonly professional_category: string | null;

  /**
   * Whether the profile is complete and verified by the server-side check
   * constraint. Flipped to `true` only when all 34 `requiredForCompletion`
   * fields are non-NULL. Mirrored into the Cognito JWT as
   * `custom:profile_complete`. Server-controlled — never send in PATCH bodies.
   */
  readonly profile_complete_verified: boolean | null;

  /**
   * Type of relationship sought (e.g. marriage, friendship).
   * Required at completion.
   */
  readonly relation: string | null;

  /** Salary range band. Required at completion. */
  readonly salary_range: string | null;

  /**
   * Free-form preferences object. JSONB in DB; sent and received as a plain JS
   * object. GIN-indexed. Optional — defaults to `{}` in DB.
   */
  readonly preferences: Record<string, unknown> | null;

  /**
   * S3 object key for the user's registration selfie.
   * Written by the photo-upload pipeline (story 17.F8.5).
   * `null` until a selfie has been successfully uploaded.
   */
  readonly selfie_key: string | null;

  /**
   * S3 object keys for the user's profile gallery images.
   * Written by the photo-upload pipeline (story 17.F8.4).
   * Empty array until at least one profile image has been uploaded.
   */
  readonly profile_image_keys: string[];

  /**
   * Siblings of the user. Returned by `GET /v1/profile/me` (and the PATCH 200
   * body) as `[]` when none. Written via `PATCH` as a full-replace array of
   * `SerializedSibling` (see `buildPatchBody.ts`). Absent on responses from
   * older backends and on other users' deck-view profiles.
   */
  readonly siblings?: readonly ProfileSibling[];

  /** ISO-8601 timestamp of row creation. Non-nullable in DB. */
  readonly created_at: string;

  /** ISO-8601 timestamp of last update. Non-nullable in DB. */
  readonly updated_at: string;

  /**
   * Soft-delete marker. `null` means the account is live; a timestamp means
   * the account has been soft-deleted.
   */
  readonly deleted_at: string | null;
}

/**
 * How much of another user's profile `GET /v1/profiles/:userId` returned.
 *
 * - `full`    — friend: every profile column plus `phone_number` and `siblings`.
 * - `request` — pending friend request either direction: as `full`, no `phone_number`.
 * - `deck`    — anyone else: the 13 deck-card fields only.
 */
export type ProfileView = 'full' | 'request' | 'deck';

/**
 * A profile as the UI may receive it — own profile (every field present) or
 * another user's profile, where fields outside the returned {@link ProfileView}
 * are absent (`undefined`) rather than `null`. Only `user_id` is guaranteed.
 *
 * Section components accept this so the compiler forces every field read to
 * handle `undefined` as well as `null`.
 */
export type PublicProfile = Pick<UserProfile, 'user_id'> &
  Partial<Omit<UserProfile, 'user_id'>> & {
    readonly view?: ProfileView;
    /**
     * Present only when the viewer may see clear photos at FRIEND tier.
     * Absent (not `[]`) otherwise. The main photo comes first.
     */
    readonly gallery?: readonly GalleryEntry[];
  };

/**
 * The writable subset of {@link UserProfile} — safe to include in
 * `PATCH /profile/me` request bodies.
 *
 * Excludes server-controlled or read-only fields:
 * - `age` — generated column, computed from `birthday`.
 * - `user_id` — immutable primary key.
 * - `created_at` — set at row insertion.
 * - `updated_at` — managed by the DB trigger.
 * - `deleted_at` — managed by the soft-delete API endpoint.
 * - `profile_complete_verified` — server-controlled check-constraint outcome.
 * - `display_photo` and the four photo-setting fields — written through
 *   `PATCH /profile/photo-settings`, never through `PATCH /profile/me`.
 * - `profile_image_keys` — new code uploads through `/profile/gallery`; the
 *   backend keeps accepting the old field only for released app builds.
 */
export type UserProfileWritable = Omit<
  UserProfile,
  | 'display_photo'
  | 'public_photos_visible'
  | 'friends_photos_visible'
  | 'avatar_key'
  | 'avatar_active'
  | 'profile_image_keys'
  | 'age'
  | 'user_id'
  | 'created_at'
  | 'updated_at'
  | 'deleted_at'
  | 'profile_complete_verified'
  | 'siblings'
>;
