/**
 * Type definitions for the `deck_filter_preferences` JSONB column.
 *
 * This shape is stored server-side in `users.deck_filter_preferences` (added
 * by backend migration 0023 in phase-15 story F1.2) and is returned as-is by
 * `GET /v1/profile/filters` inside the outer {@link FiltersResponse} envelope.
 *
 * All array fields default to `[]` (meaning "no preference — show everyone").
 * Numeric bounds default to `23` / `65` respectively (the full supported range).
 * `min_education_level` defaults to `null` (meaning "no minimum").
 *
 * **Backend field names are authoritative here.** When the frontend sends a
 * PATCH body, these same field names are used verbatim.
 *
 * @module types/api/DeckFilterPreferences
 */

/**
 * Saved deck-filter preferences persisted in the backend JSONB column.
 *
 * Fields match the backend `deck_filter_preferences` JSONB shape exactly
 * (backend phase-15 story F1.2 + F5.1/F5.2 filter semantics).
 *
 * - **Age:** inclusive range; backend validates `age_min >= 23`,
 *   `age_max <= 65`, `age_min <= age_max`.
 * - **religions / sects:** empty array = no filter.
 * - **countries:** ISO 3166-1 alpha-2 codes (e.g. `"GB"`, `"PK"`).
 * - **districts:** Kashmir district names; validated against backend reference
 *   enum `ALLOWED_DISTRICTS`.
 * - **min_education_level:** `null` = no minimum; a non-null value is an
 *   education-level key validated against `ALLOWED_EDUCATION_LEVELS`.
 * - **marital_statuses / professional_categories:** empty = no filter.
 *   `professional_categories` is capped at 3 items by the backend.
 */
export interface DeckFilterPreferences {
  /** Minimum age (inclusive). Backend requires `>= 23`. @default 23 */
  age_min: number;

  /** Maximum age (inclusive). Backend requires `<= 65`. @default 65 */
  age_max: number;

  /**
   * List of religion values the viewer wants to see.
   * Empty array means no religion filter (show all).
   */
  religions: readonly string[];

  /**
   * List of Islamic sub-sect values the viewer wants to see.
   * Empty array means no sect filter (show all).
   */
  sects: readonly string[];

  /**
   * ISO 3166-1 alpha-2 country codes of accepted residence countries.
   * Empty array means no country filter (show all).
   */
  countries: readonly string[];

  /**
   * Kashmir district names the viewer wants to see.
   * Empty array means no district filter (show all).
   */
  districts: readonly string[];

  /**
   * Minimum education level (ordinal-compared by backend).
   * `null` means no minimum education filter.
   */
  min_education_level: string | null;

  /**
   * Acceptable marital-status values.
   * Empty array means no marital-status filter (show all).
   */
  marital_statuses: readonly string[];

  /**
   * Professional-category values to prioritise in the deck.
   * Capped at 3 items — backend returns `400 invalid_filter` above this limit.
   * Empty array means no profession filter.
   */
  professional_categories: readonly string[];
}

/**
 * Full response body returned by `GET /v1/profile/filters` and accepted by
 * `PATCH /v1/profile/filters`.
 *
 * The backend replaces (not merges) all three fields on each PATCH call.
 */
export interface FiltersPayload {
  /** Saved deck-filter criteria. */
  deck_filter_preferences: DeckFilterPreferences;

  /**
   * When `true`, the inbound friend-request profession gate is active:
   * senders whose `professional_category` is not in
   * `inbound_profession_filter_values` will be rejected.
   *
   * @default false
   */
  inbound_profession_filter_enabled: boolean;

  /**
   * Allowlist of `professional_category` values that may send the signed-in
   * user a friend request.
   * Capped at 3 items. Ignored when `inbound_profession_filter_enabled` is
   * `false`.
   *
   * @default []
   */
  inbound_profession_filter_values: readonly string[];
}
