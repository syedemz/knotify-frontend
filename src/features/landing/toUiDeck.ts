/**
 * Adapter from a backend deck-style row to the UI-side `DummyDeckProfile`
 * shape expected by `DeckCard`, `BookmarkCard` and `BookmarkDeckViewScreen`.
 *
 * @module features/landing/toUiDeck
 */

import type { DeckRow } from '@/types/api/DeckProfile';
import type { DummyDeckProfile } from '@/types/DummyDeckProfile';

/**
 * Adapts a backend deck-style row to `DummyDeckProfile`. Frontend-extension
 * fields (gallery photos, faceSelfieUri, education / employment blocks,
 * `__dummy_display_only`) are filled with safe defaults so dependent sections
 * hide gracefully until the backend extends the row.
 *
 * **Fixture-friendly**: when the input already carries the extension fields
 * (e.g. a `DummyDeckProfile` passed through the real code path in tests),
 * those are preserved via the `b.* ?? default` pattern.
 */
export function toUiDeck(backend: DeckRow): DummyDeckProfile {
  // Spread the input first so any extra fields the caller carries (test
  // fixtures include relation / religious_level / subsect / siblings /
  // created_at / updated_at — fields declared on neighbouring types but not
  // DummyDeckProfile) ride through untouched. Then overwrite with the
  // backend fields + extension defaults.
  const b = backend as unknown as DummyDeckProfile & Record<string, unknown>;
  return {
    ...b,
    user_id: backend.user_id,
    first_name: backend.first_name,
    last_name: backend.last_name,
    sex: backend.sex,
    age: backend.age,
    display_photo: backend.display_photo,
    current_residence_city: backend.current_residence_city,
    current_residence_country: backend.current_residence_country,
    resident_country_code: backend.resident_country_code,
    religion: backend.religion ?? '',
    job_title: backend.job_title,
    username: backend.username,
    profile_complete_verified: backend.profile_complete_verified,
    marital_status: backend.marital_status ?? null,
    marriage_time: backend.marriage_time ?? null,
    // Frontend-extension fields — not served by the backend yet.
    photos: b.photos ?? [],
    faceSelfieUri: b.faceSelfieUri ?? null,
    has_children: b.has_children ?? null,
    meet_time: b.meet_time ?? null,
    professional_category: b.professional_category ?? null,
    employer_name: b.employer_name ?? null,
    employment_type: b.employment_type ?? null,
    office_address: b.office_address ?? null,
    salary_range: b.salary_range ?? null,
    highest_degree: b.highest_degree ?? null,
    education_level: b.education_level ?? null,
    college_name: b.college_name ?? null,
    graduation_year: b.graduation_year ?? null,
    higher_secondary: b.higher_secondary ?? null,
    higher_secondary_passing_year: b.higher_secondary_passing_year ?? null,
    high_school: b.high_school ?? null,
    high_school_passing_year: b.high_school_passing_year ?? null,
    __dummy_display_only: b.__dummy_display_only ?? {
      is_active_today: false,
      membership_tier: null,
      has_unread_notifications: false,
    },
  };
}
