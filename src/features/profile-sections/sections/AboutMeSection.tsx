/**
 * AboutMeSection — renders the free-text bio plus marital status and
 * children status chips.
 *
 * Field bindings:
 * - `preferences.about_me` — bio text; hides if missing or blank.
 * - `marital_status` — chip; hides if null.
 * - `has_children` — chip; hides if null.
 *
 * Section hides if the bio and both chips are all absent.
 *
 * @module features/profile-sections/sections/AboutMeSection
 */

import React, { useMemo } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import type { PublicProfile } from '@/types/api/UserProfile';
import type { DummyOverlay } from '@/types/DummyOverlay';
import { hasBoolean, hasText } from '../hasValue';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AboutMeSectionProps {
  readonly profile: PublicProfile & DummyOverlay;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AboutMeSection({ profile }: AboutMeSectionProps): React.ReactElement | null {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const rawAboutMe = profile.preferences?.about_me;
  const aboutMe = typeof rawAboutMe === 'string' ? rawAboutMe.trim() : '';
  const hasAboutMe = aboutMe !== '';
  const hasMaritalStatus = hasText(profile.marital_status);
  const hasChildren = hasBoolean(profile.has_children);

  if (!hasAboutMe && !hasMaritalStatus && !hasChildren) {
    return null;
  }

  return (
    <View style={styles.section} testID="about-me-section">
      <RNText style={styles.title}>🙋 About me</RNText>
      {hasAboutMe && (
        <RNText style={styles.aboutText} testID="about-me-text">
          {aboutMe}
        </RNText>
      )}
      <View style={styles.chipRow}>
        {hasMaritalStatus && (
          <View style={styles.chip} testID="about-marital-chip">
            <RNText style={styles.chipLabel}>{profile.marital_status}</RNText>
          </View>
        )}
        {hasChildren && (
          <View style={styles.chip} testID="about-children-chip">
            <RNText style={styles.chipLabel}>
              {profile.has_children === true ? 'Has children' : 'No children'}
            </RNText>
          </View>
        )}
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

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
    aboutText: {
      ...textStyles.body.md,
      color: theme.colors.text.secondary,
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
