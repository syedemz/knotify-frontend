/**
 * EducationEditModal — mixed read/write edit modal for the Education section.
 *
 * Locked (immutable) fields displayed read-only:
 * - `college_name`
 * - `higher_secondary` (and `higher_secondary_passing_year`)
 * - `high_school` (and `high_school_passing_year`)
 *
 * Editable fields (sent in the PATCH diff):
 * - `education_level` — dropdown from `options.educationLevel`
 * - `highest_degree` — text input
 * - `graduation_year` — numeric text input (optional)
 *
 * Locked fields are NEVER included in the mutation payload.
 * Save is disabled when no editable field is dirty.
 *
 * @module features/profile-sections/sections/EducationEditModal
 */

import React, { useState, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { EditModal } from '@/components/catalog/EditModal';
import { LockedRow } from '@/components/catalog/LockedRow';
import { FormField, Select, TextInput } from '@/components';
import type { SelectOption } from '@/components/Select';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { useUpdateProfileMutation } from '@/features/profile/api';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import { options } from '@/config/options';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `EducationEditModal`.
 */
export interface EducationEditModalProps {
  /** Whether the modal is visible. */
  visible: boolean;
  /** Called when the modal should close (after Save succeeds or Cancel). */
  onClose: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function toSelectOptions(list: readonly string[]): SelectOption[] {
  return list.map((v) => ({ value: v, label: v }));
}

/** Builds a human-readable locked label including the passing year if present. */
function buildSchoolLabel(name: string | null | undefined, year: number | null | undefined): string | null {
  if (name == null) return null;
  return year != null ? `${name} (${year})` : name;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-screen edit modal for the "Education" section.
 *
 * Locked rows show `college_name`, `higher_secondary` (+ year), and `high_school`
 * (+ year) with a `Lock` icon; tapping them toggles an inline tooltip.
 *
 * Editable fields: `education_level` (dropdown), `highest_degree` (text),
 * `graduation_year` (numeric text, optional).
 * Only the editable diff is sent in the PATCH call — locked fields are never
 * included in the payload.
 *
 * @example
 * ```tsx
 * <EducationEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function EducationEditModal({
  visible,
  onClose,
}: EducationEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { profile } = useOwnProfile();

  const currentEducationLevel = profile?.education_level ?? undefined;
  const currentHighestDegree = profile?.highest_degree ?? undefined;
  // graduation_year is numeric in the type; we work with string in the input.
  const currentGraduationYear =
    profile?.graduation_year != null
      ? String(profile.graduation_year)
      : undefined;

  const [educationLevel, setEducationLevel] = useState<string | undefined>(currentEducationLevel);
  const [highestDegree, setHighestDegree] = useState<string | undefined>(currentHighestDegree);
  const [graduationYear, setGraduationYear] = useState<string | undefined>(currentGraduationYear);

  // Reset draft to cached values whenever the modal becomes visible.
  React.useEffect(() => {
    if (visible) {
      setEducationLevel(profile?.education_level ?? undefined);
      setHighestDegree(profile?.highest_degree ?? undefined);
      setGraduationYear(
        profile?.graduation_year != null
          ? String(profile.graduation_year)
          : undefined,
      );
    }
  }, [visible, profile]);

  const dirty =
    educationLevel !== currentEducationLevel ||
    highestDegree !== currentHighestDegree ||
    graduationYear !== currentGraduationYear;

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  const handleSave = async () => {
    // Only send editable fields — locked fields (college_name, higher_secondary,
    // high_school and their years) are NEVER included.
    const patch: {
      education_level?: string;
      highest_degree?: string;
      graduation_year?: number | null;
    } = {};
    if (educationLevel !== undefined) patch.education_level = educationLevel;
    if (highestDegree !== undefined) patch.highest_degree = highestDegree;
    if (graduationYear !== undefined) {
      const parsed = graduationYear.trim() === '' ? null : Number(graduationYear);
      patch.graduation_year = Number.isNaN(parsed) ? null : parsed;
    }
    await mutation.mutateAsync(patch);
    onClose();
  };

  const educationLevelOptions = useMemo(
    () => toSelectOptions(options.educationLevel),
    [],
  );

  // Build locked display values including passing years.
  const collegeLabel = profile?.college_name ?? null;
  const higherSecondaryLabel = buildSchoolLabel(
    profile?.higher_secondary,
    profile?.higher_secondary_passing_year,
  );
  const highSchoolLabel = buildSchoolLabel(
    profile?.high_school,
    profile?.high_school_passing_year,
  );

  return (
    <EditModal
      title={t('profileEdit.education.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <View style={styles.fields}>
        {/* ── Locked rows ── */}
        <LockedRow
          label={t('profileEdit.education.collegeNameLabel')}
          value={collegeLabel}
          testID="locked-college-name"
        />

        <LockedRow
          label={t('profileEdit.education.higherSecondaryLabel')}
          value={higherSecondaryLabel}
          testID="locked-higher-secondary"
        />

        <LockedRow
          label={t('profileEdit.education.highSchoolLabel')}
          value={highSchoolLabel}
          testID="locked-high-school"
        />

        {/* ── Editable fields ── */}
        <FormField label={t('profileEdit.education.educationLevelLabel')}>
          <Select
            options={educationLevelOptions}
            value={educationLevel}
            onChange={setEducationLevel}
            placeholder={t('profileEdit.education.educationLevelPlaceholder')}
            accessibilityLabel={t('profileEdit.education.educationLevelLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.education.highestDegreeLabel')}>
          <TextInput
            value={highestDegree ?? ''}
            onChangeText={(v) => setHighestDegree(v)}
            placeholder={t('profileEdit.education.highestDegreePlaceholder')}
            accessibilityLabel={t('profileEdit.education.highestDegreeLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.education.graduationYearLabel')}>
          <TextInput
            value={graduationYear ?? ''}
            onChangeText={(v) => setGraduationYear(v)}
            placeholder={t('profileEdit.education.graduationYearPlaceholder')}
            accessibilityLabel={t('profileEdit.education.graduationYearLabel')}
            keyboardType="number-pad"
          />
        </FormField>

        {toastMsg !== null && (
          <View testID="education-error">
            <FormField error={toastMsg}>
              {null}
            </FormField>
          </View>
        )}
      </View>
    </EditModal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    fields: {
      gap: theme.spacing.lg,
    },
  });
}
