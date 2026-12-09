/**
 * ContactActionsSection — phone number, share button, and Favourite / Block /
 * Report action triad.
 *
 * IMPORTANT role split (contractual):
 * - `viewer === 'self'` → returns `null`. Favourite/Block/Report make no sense
 *   on the self preview; Share is rendered separately by the profile-preview
 *   footer in story 12.5.
 * - `viewer === 'other'` → renders:
 *   1. Phone-number row (hidden if `phone_number` null, also hidden when
 *      `source === 'request'` to prevent phone-number leak).
 *   2. `<ShareProfileButton variant="row-link" />` (hidden for 'request').
 *   3. Favourite / Block / Report triad. Favourite + Report are decorative
 *      disabled affordances for future work. **Block is interactive** when
 *      `source === 'friend' | 'request'` — tapping it runs the two-step
 *      confirm and fires `useBlockUserMutation`. For other sources (deck /
 *      undefined) Block renders disabled alongside Favourite + Report.
 *
 * @module features/profile-sections/sections/ContactActionsSection
 */

import React, { useCallback, useMemo } from 'react';
import { Alert, Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import { Heart, Shield, Flag } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import type { PublicProfile } from '@/types/api/UserProfile';
import type { DummyOverlay, ProfileViewer } from '@/types/DummyOverlay';
import { hasText } from '../hasValue';
import { ShareProfileButton } from '@/features/profile/components/ShareProfileButton';
import { useBlockUserMutation } from '@/features/blocks/api';
import { t } from '@/labels';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Which surface is displaying this profile.
 *
 * - `'friend'`  — the viewed user is an accepted friend of the signed-in user.
 * - `'request'` — the viewed user has sent the signed-in user a friend request.
 * - `'deck'`    — deck-card preview context (Block stays disabled).
 */
export type ContactActionSource = 'friend' | 'request' | 'deck';

export interface ContactActionsSectionProps {
  readonly profile: PublicProfile & DummyOverlay;
  readonly viewer: ProfileViewer;
  /**
   * Which surface is displaying this profile.
   *
   * When `'friend'` or `'request'`, the Block action in the triad is
   * interactive. For `'deck'` or omitted, Block remains disabled alongside
   * Favourite and Report.
   */
  readonly source?: ContactActionSource;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ContactActionsSection({
  profile,
  viewer,
  source,
}: ContactActionsSectionProps): React.ReactElement | null {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const blockMutation = useBlockUserMutation();

  const blockEnabled = source === 'friend' || source === 'request';

  const handleBlockPress = useCallback(() => {
    if (!blockEnabled) return;

    Alert.alert(
      t('otherProfile.actions.block'),
      undefined,
      [
        {
          text: t('otherProfile.actions.block'),
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              t('otherProfile.actions.blockConfirmTitle'),
              t('otherProfile.actions.blockConfirmBody'),
              [
                { text: t('otherProfile.actions.blockConfirmCancel'), style: 'cancel' },
                {
                  text: t('otherProfile.actions.blockConfirmYes'),
                  style: 'destructive',
                  onPress: () => {
                    blockMutation.mutate({ userId: profile.user_id });
                    navigation.goBack();
                  },
                },
              ],
            );
          },
        },
        { text: t('otherProfile.actions.blockConfirmCancel'), style: 'cancel' },
      ],
    );
  }, [blockEnabled, blockMutation, navigation, profile.user_id]);

  // Contractual: this section is for other-viewer only.
  if (viewer === 'self') {
    return null;
  }

  return (
    <View style={styles.section} testID="contact-actions-section">
      <RNText style={styles.title}>📞 Contact & actions</RNText>

      {/* Phone number row — hidden for request source (phone-number leak guard
          per 13.4 brainstorm Q13/S5). Hidden entirely if null. */}
      {source !== 'request' && hasText(profile.phone_number) && (
        <View style={styles.phoneRow} testID="contact-phone-row">
          <RNText style={styles.phoneLabel}>Phone</RNText>
          <RNText style={styles.phoneValue}>{profile.phone_number}</RNText>
        </View>
      )}

      {/* Share row — hidden for request source (share exposes profile link). */}
      {source !== 'request' && <ShareProfileButton profile={profile} variant="row-link" />}

      {/* Favourite / Block / Report triad. Block is interactive for
          'friend' + 'request' sources; the other two remain decorative. */}
      <View style={styles.actionTriad}>
        <View style={[styles.actionButton, styles.actionButtonDisabled]} testID="contact-favourite-btn">
          <Heart size={22} color={theme.colors.accent.primary} strokeWidth={1.8} />
          <RNText style={styles.actionLabel}>Favourite</RNText>
        </View>
        <Pressable
          testID="contact-block-btn"
          onPress={handleBlockPress}
          disabled={!blockEnabled}
          style={[styles.actionButton, !blockEnabled && styles.actionButtonDisabled]}
          accessibilityLabel={t('otherProfile.actions.block')}
          accessibilityRole="button"
          accessibilityState={{ disabled: !blockEnabled }}
        >
          <Shield
            size={22}
            color={blockEnabled ? theme.colors.status.error : theme.colors.text.tertiary}
            strokeWidth={1.8}
          />
          <RNText style={styles.actionLabel}>Block</RNText>
        </Pressable>
        <View style={[styles.actionButton, styles.actionButtonDisabled]} testID="contact-report-btn">
          <Flag size={22} color={theme.colors.status.error} strokeWidth={1.8} />
          <RNText style={styles.actionLabel}>Report</RNText>
        </View>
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
    phoneRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: theme.spacing.sm,
    },
    phoneLabel: {
      ...textStyles.label.sm,
      color: theme.colors.text.tertiary,
    },
    phoneValue: {
      ...textStyles.body.md,
      color: theme.colors.text.primary,
    },
    actionTriad: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      marginTop: theme.spacing.sm,
    },
    actionButton: {
      alignItems: 'center',
      gap: theme.spacing.xxs,
      paddingVertical: theme.spacing.sm,
      paddingHorizontal: theme.spacing.lg,
    },
    actionButtonDisabled: {
      opacity: 0.45,
    },
    actionLabel: {
      ...textStyles.caption,
      color: theme.colors.text.secondary,
    },
  });
}
