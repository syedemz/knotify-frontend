/**
 * "Has a displayable value" checks shared by every profile section.
 *
 * Another user's profile arrives with fields that are `null` (set to nothing),
 * `undefined` (not returned for this relationship), or blank. All three mean
 * "no value" and must never reach the screen as "null" / "undefined" text.
 * Booleans are the exception: `false` is a real answer, only null/undefined
 * are missing.
 *
 * @module features/profile-sections/hasValue
 */

/** True for a string with at least one non-whitespace character. */
export function hasText(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** True for any finite number (0 counts as a value). */
export function hasNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** True for `true` or `false`; false for null/undefined. */
export function hasBoolean(value: boolean | null | undefined): value is boolean {
  return typeof value === 'boolean';
}

/** `"Label (year)"`, or just `"Label"` when the year is missing; null with no label. */
export function labelWithYear(
  label: string | null | undefined,
  year: number | null | undefined,
): string | null {
  if (!hasText(label)) return null;
  return hasNumber(year) ? `${label.trim()} (${year})` : label.trim();
}
