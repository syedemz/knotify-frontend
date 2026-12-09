/**
 * ProfessionalCareerSection — Muzz-style bubble grid.
 *
 * All fields render as independent, flex-wrapping chips instead of a
 * labelled row stack. Chips pack multiple per line when they fit.
 *
 * Field bindings (each guarded independently):
 * - `professional_category`
 * - `job_title`
 * - `employer_name`
 * - `employment_type`
 * - `office_address`
 * - `salary_range`
 *
 * @module features/profile-sections/sections/ProfessionalCareerSection
 */

import React, { useMemo } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import type { PublicProfile } from '@/types/api/UserProfile';
import type { DummyOverlay } from '@/types/DummyOverlay';
import { hasText } from '../hasValue';

export interface ProfessionalCareerSectionProps {
  readonly profile: PublicProfile & DummyOverlay;
}

export function ProfessionalCareerSection({
  profile,
}: ProfessionalCareerSectionProps): React.ReactElement | null {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const chips: ReadonlyArray<{ testID: string; label: string }> = [
    hasText(profile.professional_category) && {
      testID: 'career-category-chip',
      label: profile.professional_category,
    },
    hasText(profile.job_title) && {
      testID: 'career-job-title-chip',
      label: profile.job_title,
    },
    hasText(profile.employer_name) && {
      testID: 'career-employer-chip',
      label: profile.employer_name,
    },
    hasText(profile.employment_type) && {
      testID: 'career-employment-type-chip',
      label: profile.employment_type,
    },
    hasText(profile.office_address) && {
      testID: 'career-office-address-chip',
      label: profile.office_address,
    },
    hasText(profile.salary_range) && {
      testID: 'career-salary-chip',
      label: profile.salary_range,
    },
  ].filter((c): c is { testID: string; label: string } => c !== false);

  if (chips.length === 0) {
    return null;
  }

  return (
    <View style={styles.section} testID="professional-career-section">
      <RNText style={styles.title}>💼 Professional career</RNText>
      <View style={styles.chipRow}>
        {chips.map((c) => (
          <View key={c.testID} style={styles.chip} testID={c.testID}>
            <RNText style={styles.chipLabel}>{c.label}</RNText>
          </View>
        ))}
      </View>
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    section: {
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.xl,
      backgroundColor: theme.colors.bg.surface,
      gap: theme.spacing.md,
    },
    title: {
      ...textStyles.heading.lg,
      color: theme.colors.text.primary,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.sm,
    },
    chip: {
      backgroundColor: theme.colors.bg.chip,
      borderRadius: theme.radii.pill,
      paddingVertical: theme.spacing.xs,
      paddingHorizontal: theme.spacing.md,
    },
    chipLabel: {
      ...textStyles.label.md,
      color: theme.colors.text.secondary,
    },
  });
}
