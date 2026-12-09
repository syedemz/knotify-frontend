/**
 * Mapping helpers between the `GET /v1/profile/me` sibling wire shape
 * (`sibling_age`, DB TEXT) and the shapes the UI works with.
 *
 * @module features/profile-sections/siblings
 */

import type { ProfileSibling } from '@/types/api/UserProfile';
import type { SiblingDraft } from '@/features/onboarding/draftSchema';

/**
 * Returns the sibling's age as a number, or `null` when it is missing or not
 * numeric (e.g. free text such as `'late 20s'`). Reads `sibling_age` (wire),
 * falling back to the legacy `age` (dummy fixtures).
 *
 * @param sibling - A sibling record from the profile.
 */
export function siblingAge(sibling: ProfileSibling): number | null {
  const raw = sibling.sibling_age ?? sibling.age ?? null;
  if (typeof raw === 'number') return raw;
  if (raw === null) return null;
  const trimmed = raw.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/**
 * Converts a profile sibling into the editable `SiblingDraft` used by
 * `SiblingsEditModal`.
 *
 * @param sibling - A sibling record from the profile.
 */
export function siblingToDraft(sibling: ProfileSibling): SiblingDraft {
  return {
    name: sibling.name ?? '',
    age: siblingAge(sibling),
    maritalStatus: sibling.marital_status ?? null,
    gender:
      sibling.gender === 'Male' || sibling.gender === 'Female'
        ? sibling.gender
        : null,
    profession: sibling.profession ?? null,
  };
}
