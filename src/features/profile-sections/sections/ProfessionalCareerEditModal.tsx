/**
 * ProfessionalCareerEditModal — edits professional career fields.
 *
 * Fields:
 * - `professional_category` — dropdown from `options.professionalCategory` (post-F1.1 split).
 * - `job_title` — free-text input.
 * - `employer_name` — free-text input.
 * - `employment_type` — dropdown from `options.employmentType`.
 * - `office_address` — free-text input.
 * - `salary_range` — dropdown from `options.salaryRange`.
 *
 * Sends only the changed fields (diff) in the PATCH body. The `dirty` flag
 * is true when ANY field differs from its cached value.
 *
 * @module features/profile-sections/sections/ProfessionalCareerEditModal
 */

import React, { useState, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { EditModal } from '@/components/catalog/EditModal';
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
 * Props for `ProfessionalCareerEditModal`.
 */
export interface ProfessionalCareerEditModalProps {
  /** Whether the modal is visible. */
  visible: boolean;
  /** Called when the modal should close (after Save succeeds or Cancel). */
  onClose: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function toSelectOptions(list: readonly string[]): SelectOption[] {
  return list.map((v) => ({ value: v, label: v }));
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-screen edit modal for the "Professional career" section.
 *
 * All six career fields are editable. Submits a partial diff of only the
 * fields that have changed.
 *
 * @example
 * ```tsx
 * <ProfessionalCareerEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function ProfessionalCareerEditModal({
  visible,
  onClose,
}: ProfessionalCareerEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { profile } = useOwnProfile();

  const currentCategory = profile?.professional_category ?? undefined;
  const currentJobTitle = profile?.job_title ?? '';
  const currentEmployer = profile?.employer_name ?? '';
  const currentEmploymentType = profile?.employment_type ?? undefined;
  const currentOfficeAddress = profile?.office_address ?? '';
  const currentSalaryRange = profile?.salary_range ?? undefined;

  const [category, setCategory] = useState<string | undefined>(currentCategory);
  const [jobTitle, setJobTitle] = useState<string>(currentJobTitle);
  const [employer, setEmployer] = useState<string>(currentEmployer);
  const [employmentType, setEmploymentType] = useState<string | undefined>(
    currentEmploymentType,
  );
  const [officeAddress, setOfficeAddress] = useState<string>(currentOfficeAddress);
  const [salaryRange, setSalaryRange] = useState<string | undefined>(
    currentSalaryRange,
  );

  // Reset draft when modal opens.
  React.useEffect(() => {
    if (visible) {
      setCategory(profile?.professional_category ?? undefined);
      setJobTitle(profile?.job_title ?? '');
      setEmployer(profile?.employer_name ?? '');
      setEmploymentType(profile?.employment_type ?? undefined);
      setOfficeAddress(profile?.office_address ?? '');
      setSalaryRange(profile?.salary_range ?? undefined);
    }
  }, [visible, profile]);

  const dirty =
    category !== currentCategory ||
    jobTitle !== currentJobTitle ||
    employer !== currentEmployer ||
    employmentType !== currentEmploymentType ||
    officeAddress !== currentOfficeAddress ||
    salaryRange !== currentSalaryRange;

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  const handleSave = async () => {
    // Build the diff using a mutable plain-object type to avoid readonly constraint.
    const patch: {
      professional_category?: string | null;
      job_title?: string | null;
      employer_name?: string | null;
      employment_type?: string | null;
      office_address?: string | null;
      salary_range?: string | null;
    } = {};
    if (category !== currentCategory) patch.professional_category = category ?? null;
    if (jobTitle !== currentJobTitle) patch.job_title = jobTitle || null;
    if (employer !== currentEmployer) patch.employer_name = employer || null;
    if (employmentType !== currentEmploymentType) patch.employment_type = employmentType ?? null;
    if (officeAddress !== currentOfficeAddress) patch.office_address = officeAddress || null;
    if (salaryRange !== currentSalaryRange) patch.salary_range = salaryRange ?? null;
    await mutation.mutateAsync(patch);
    onClose();
  };

  const categoryOptions = useMemo(
    () => toSelectOptions(options.professionalCategory),
    [],
  );
  const employmentTypeOptions = useMemo(
    () => toSelectOptions(options.employmentType),
    [],
  );
  const salaryRangeOptions = useMemo(
    () => toSelectOptions(options.salaryRange),
    [],
  );

  return (
    <EditModal
      title={t('profileEdit.professionalCareer.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <View style={styles.fields}>
        <FormField label={t('profileEdit.professionalCareer.categoryLabel')}>
          <Select
            options={categoryOptions}
            value={category}
            onChange={setCategory}
            placeholder={t('profileEdit.professionalCareer.categoryPlaceholder')}
            accessibilityLabel={t('profileEdit.professionalCareer.categoryLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.professionalCareer.jobTitleLabel')}>
          <TextInput
            value={jobTitle}
            onChangeText={setJobTitle}
            placeholder={t('profileEdit.professionalCareer.jobTitlePlaceholder')}
            accessibilityLabel={t('profileEdit.professionalCareer.jobTitleLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.professionalCareer.employerLabel')}>
          <TextInput
            value={employer}
            onChangeText={setEmployer}
            placeholder={t('profileEdit.professionalCareer.employerPlaceholder')}
            accessibilityLabel={t('profileEdit.professionalCareer.employerLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.professionalCareer.employmentTypeLabel')}>
          <Select
            options={employmentTypeOptions}
            value={employmentType}
            onChange={setEmploymentType}
            placeholder={t('profileEdit.professionalCareer.employmentTypePlaceholder')}
            accessibilityLabel={t('profileEdit.professionalCareer.employmentTypeLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.professionalCareer.officeAddressLabel')}>
          <TextInput
            value={officeAddress}
            onChangeText={setOfficeAddress}
            placeholder={t('profileEdit.professionalCareer.officeAddressPlaceholder')}
            accessibilityLabel={t('profileEdit.professionalCareer.officeAddressLabel')}
          />
        </FormField>

        <FormField label={t('profileEdit.professionalCareer.salaryRangeLabel')}>
          <Select
            options={salaryRangeOptions}
            value={salaryRange}
            onChange={setSalaryRange}
            placeholder={t('profileEdit.professionalCareer.salaryRangePlaceholder')}
            accessibilityLabel={t('profileEdit.professionalCareer.salaryRangeLabel')}
          />
        </FormField>

        {toastMsg !== null && (
          <FormField error={toastMsg}>
            {null}
          </FormField>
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
