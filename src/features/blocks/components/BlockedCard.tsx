/**
 * BlockedCard — portrait image card for the Blocked grid on ExploreHomeScreen.
 *
 * Displays a blocked {@link BlockedUser} as a 3:4 portrait card with a
 * full-bleed background image and a flat semi-opaque scrim at the bottom
 * showing the profile's name and age / job title.
 *
 * **Visual parity with `BookmarkCard`:** This component deliberately mirrors
 * the visual style of `src/features/bookmarks/components/BookmarkCard.tsx`
 * (portrait aspect, full-bleed image, flat scrim, accent border, sm shadow).
 * It is intentionally a separate file — per user decision 2026-12-03 (C2 Option 2
 * in `QA/concerns.txt`) the two components coexist as siblings until a third
 * grid surface appears and the rule-of-three extraction is warranted.
 * **Do NOT merge, wrap, or extract shared logic from `BookmarkCard.tsx`.**
 *
 * **Scrim:** Plain `View` with `backgroundColor: 'rgba(0,0,0,0.55)'` spanning
 * the bottom ~28% of the card. NO `LinearGradient`, NO `expo-linear-gradient`.
 *
 * **Image source:** Resolved via `resolvePhotoOrGenderPlaceholder()` from
 * `src/assets/dummyPhotoRegistry.ts` — prefers `photo_url`, falls back to
 * a gender-appropriate placeholder (Male1.png / Female3.png) when
 * `photo_url` is null. The solid `theme.colors.bg.surface` background is a
 * last-resort fallback when both inputs are missing.
 *
 * **Border / shadow:** 3px border in `theme.colors.accent.primary` (brand pink)
 * paired with `theme.shadows.sm` to give a clean raised-card look consistent
 * with the Bookmarks grid.
 *
 * @module features/blocks/components/BlockedCard
 */

import React, { useMemo } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { Column, Heading, Text } from '@/components';
import { useTheme } from '@/theme';
import {
  resolvePhotoOrGenderPlaceholder,
  type Sex,
} from '@/assets/dummyPhotoRegistry';
import type { BlockedUser } from '@/services/api/endpoints';
import type { Theme } from '@/theme/theme';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for the `BlockedCard` component.
 */
export interface BlockedCardProps {
  /**
   * The blocked-user record to display.
   *
   * Requires at minimum `user_id`. When the backend phase-15 F4.1 profile
   * snapshot fields (`first_name`, `last_name`, `photo_url`, `age`, `job_title`)
   * are present they are displayed; otherwise the card falls back gracefully
   * (using `user_id` as the name and a solid bg.surface background).
   */
  readonly profile: BlockedUser;

  /**
   * Called when the whole card is pressed.
   * Callers show an unblock confirmation dialog on press.
   */
  readonly onPress: () => void;

  /**
   * Optional test ID forwarded to the `Pressable` root.
   *
   * @default undefined
   */
  readonly testID?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Portrait image card for the 2-column Blocked grid on ExploreHomeScreen.
 *
 * The full card is a single `Pressable` touch target. Pressing triggers
 * `onPress` with a slight opacity reduction (`0.85`) for feedback.
 *
 * Overlay contents (bottom scrim):
 * - Line 1: Full name (`first_name last_name`) when available, otherwise
 *   falls back to the raw `user_id` for identifiability.
 * - Line 2: `age · job_title` in `label.sm`. Guards: if `job_title` is
 *   null/undefined renders age only; if `age` is null/undefined renders
 *   job title only; if both absent, the subtitle row is omitted.
 *
 * There is NO unblock affordance on the card itself — removal is triggered
 * by tapping the card, which opens an `Alert.alert` unblock confirmation.
 *
 * @param props - {@link BlockedCardProps}
 */
export function BlockedCard({ profile, onPress, testID }: BlockedCardProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  // ── Image source ──────────────────────────────────────────────────────────
  // Prefer the backend profile snapshot's photo_url; fall back to the
  // gender-appropriate placeholder (same pattern as DeckCard /
  // CandidateHero / Avatar). Solid bg.surface remains the last-resort
  // fallback when both sex and photo_url are missing.
  // TODO(18.F2.3): render display_photo through UserPhoto; photo_url no longer exists.
  const rawPath: string | undefined = undefined;
  const sex =
    profile.sex === 'Male' || profile.sex === 'Female'
      ? (profile.sex as Sex)
      : undefined;
  const imageSource = resolvePhotoOrGenderPlaceholder(rawPath, sex);

  // ── Display name ──────────────────────────────────────────────────────────
  // Prefer the full name from the enriched profile snapshot; fall back to
  // user_id so the card always shows a non-empty identifier.
  const displayName: string =
    profile.first_name !== undefined && profile.last_name !== undefined
      ? `${profile.first_name} ${profile.last_name}`.trim()
      : profile.first_name ?? profile.last_name ?? profile.user_id;

  // ── Overlay subtitle ──────────────────────────────────────────────────────
  // "age · job_title" with guards for null/undefined on either side.
  const subtitle: string = (() => {
    const age = profile.age;
    const job = profile.job_title;
    if (age != null && job != null) {
      return `${age} · ${job}`;
    }
    if (age != null) {
      return String(age);
    }
    if (job != null) {
      return job;
    }
    return '';
  })();

  // ── Accessibility label ───────────────────────────────────────────────────
  const a11yLabel = [
    displayName,
    profile.age != null ? String(profile.age) : null,
    profile.job_title,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed,
      ]}
      testID={testID}
    >
      {/* Full-bleed background image or solid fallback */}
      {imageSource !== undefined ? (
        <Image
          source={imageSource}
          style={styles.backgroundImage}
          resizeMode="cover"
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      ) : (
        <View style={styles.imageFallback} testID={testID !== undefined ? `${testID}-fallback` : undefined} />
      )}

      {/* Bottom scrim with name + subtitle overlay */}
      <View style={styles.scrim} testID={testID !== undefined ? `${testID}-scrim` : undefined}>
        <Column gap="xs">
          <Heading variant="heading.sm" color="inverse" numberOfLines={1}>
            {displayName}
          </Heading>
          {subtitle.length > 0 && (
            <Text variant="label.sm" color="inverse" numberOfLines={1}>
              {subtitle}
            </Text>
          )}
        </Column>
      </View>
    </Pressable>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    card: {
      // flexBasis 48% pins each cell to half the row regardless of item count.
      // Without an explicit width, the card would collapse to 0×0 (its contents
      // are absoluteFill) — only the 3px pink border would render as a dot.
      // Using flexBasis (not flex:1) means a lone card in an odd-count row
      // still occupies half the width instead of stretching to full-width.
      flexBasis: '48%',
      flexGrow: 0,
      // 4:5 portrait — consistent with BookmarkCard. Softer portrait than 3:4
      // that pairs better with the fixture photos (all 1024×1024 square). At
      // 3:4 `resizeMode="cover"` on a square source crops ~33% of the image;
      // 4:5 drops that to ~20%.
      aspectRatio: 4 / 5,
      borderRadius: theme.radii.lg,
      borderWidth: 3,
      borderColor: theme.colors.accent.primary,
      overflow: 'hidden',
      marginBottom: theme.spacing.md,
      // Shadow — sm tier; md reads too heavy against the thin border.
      ...theme.shadows.sm,
    },
    cardPressed: {
      opacity: 0.85,
    },
    backgroundImage: {
      // Explicit width/height are required here — StyleSheet.absoluteFill
      // (top/left/right/bottom: 0) does not reliably stretch <Image> inside
      // an aspectRatio-sized parent. The image falls back to its intrinsic
      // dimensions anchored top-left, showing only the corner of the photo
      // super-zoomed. width/height percentages work correctly with resizeMode="cover".
      width: '100%',
      height: '100%',
    },
    imageFallback: {
      // Solid bg.surface background when no registered asset is available.
      ...StyleSheet.absoluteFill,
      backgroundColor: theme.colors.bg.surface,
    },
    scrim: {
      // Flat semi-opaque scrim covering the bottom ~28% of the card.
      // position absolute keeps it over the image.
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      // 28% approximated via padding; the Column's content height is dynamic.
      // Using paddingVertical ensures the scrim wraps tightly around the text.
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.md,
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
    },
  });
}
