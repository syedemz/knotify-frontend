/**
 * ContactActionsSection — phone number, share button, block action row, and
 * disabled Favourite / Report triad.
 *
 * IMPORTANT role split (contractual):
 * - `viewer === 'self'` → returns `null`. Favourite/Block/Report make no sense
 *   on the self preview; Share is rendered separately by the profile-preview
 *   footer in story 12.5.
 * - `viewer === 'other'` → renders:
 *   1. Phone-number row (hidden if `phone_number` null).
 *   2. `<ShareProfileButton variant="row-link" />` (always shown — Share is
 *      always available).
 *   3. `BlockActionButton` row — rendered only when `source` is `'friend'` or
 *      `'request'`. Hidden when `source === 'deck'` (deck-preview context does
 *      not expose a contact-level block from this section — DeckCard owns that
 *      surface) or when `source` is not provided.
 *   4. Disabled Favourite / Report triad (buttons render at reduced opacity,
 *      no press handlers).
 *
 * Never hides in the other-viewer variant — Share is always available.
 *
 * @module features/profile-sections/sections/ContactActionsSection
 */

import React, { useCallback, useMemo } from 'react';
import { Alert, Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import { Heart, Shield, Flag, Ban } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import type { UserProfile } from '@/types/api/UserProfile';
import type { DummyOverlay, ProfileViewer } from '@/types/DummyOverlay';
import { ShareProfileButton } from '@/features/profile/components/ShareProfileButton';
import { useBlockUserMutation } from '@/features/blocks/api';
import { t } from '@/labels';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Which surface is displaying this profile.
 *
 * - `'friend'`  — the viewed user is an accepted friend of the signed-in user.
 * - `'request'` — the viewed user has sent the signed-in user a friend request.
 * - `'deck'`    — deck-card preview context (block button not shown here; the
 *                 DeckCard component owns the deck-level block surface).
 */
export type ContactActionSource = 'friend' | 'request' | 'deck';

export interface ContactActionsSectionProps {
  readonly profile: UserProfile & DummyOverlay;
  readonly viewer: ProfileViewer;
  /**
   * Which surface is displaying this profile.
   *
   * When provided as `'friend'` or `'request'`, the block action row is shown.
   * When `'deck'` or omitted, the block action row is hidden.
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

  // Contractual: this section is for other-viewer only.
  if (viewer === 'self') {
    return null;
  }

  const showBlockButton = source === 'friend' || source === 'request';

  return (
    <View style={styles.section} testID="contact-actions-section">
      <RNText style={styles.title}>📞 Contact & actions</RNText>

      {/* Phone number row — hidden for request source (prevents phone-number leak
          identified in story 13.4 brainstorm Q13 / S5). Hidden entirely if null. */}
      {source !== 'request' && profile.phone_number !== null && (
        <View style={styles.phoneRow} testID="contact-phone-row">
          <RNText style={styles.phoneLabel}>Phone</RNText>
          <RNText style={styles.phoneValue}>{profile.phone_number}</RNText>
        </View>
      )}

      {/* Share row — hidden for request source (share exposes profile link). */}
      {source !== 'request' && <ShareProfileButton profile={profile} variant="row-link" />}

      {/* Block action row — only for friend or request source */}
      {showBlockButton && (
        <BlockActionButton
          userId={profile.user_id}
          blockMutation={blockMutation}
          navigation={navigation}
          styles={styles}
          theme={theme}
        />
      )}

      {/* Disabled action triad */}
      <View style={styles.actionTriad}>
        <View style={[styles.actionButton, styles.actionButtonDisabled]} testID="contact-favourite-btn">
          <Heart size={22} color={theme.colors.accent.primary} strokeWidth={1.8} />
          <RNText style={styles.actionLabel}>Favourite</RNText>
        </View>
        <View style={[styles.actionButton, styles.actionButtonDisabled]} testID="contact-block-btn">
          <Shield size={22} color={theme.colors.text.tertiary} strokeWidth={1.8} />
          <RNText style={styles.actionLabel}>Block</RNText>
        </View>
        <View style={[styles.actionButton, styles.actionButtonDisabled]} testID="contact-report-btn">
          <Flag size={22} color={theme.colors.status.error} strokeWidth={1.8} />
          <RNText style={styles.actionLabel}>Report</RNText>
        </View>
      </View>
    </View>
  );
}

// ── BlockActionButton ─────────────────────────────────────────────────────────

interface BlockActionButtonProps {
  readonly userId: string;
  readonly blockMutation: ReturnType<typeof useBlockUserMutation>;
  readonly navigation: NativeStackNavigationProp<Record<string, object | undefined>>;
  readonly styles: ReturnType<typeof createStyles>;
  readonly theme: Theme;
}

/**
 * A tappable row that presents a two-step block confirmation:
 *   Step 1 — action sheet asking "Block / Cancel"
 *   Step 2 — destructive confirm dialog "Block this user? / Cancel"
 *
 * On confirm, fires `useBlockUserMutation` and navigates back.
 * Mirrors the identical pattern in OtherProfileScreen's triple-dot menu
 * (story 16.10) so both entry points behave consistently.
 */
function BlockActionButton({
  userId,
  blockMutation,
  navigation,
  styles,
  theme,
}: BlockActionButtonProps): React.ReactElement {
  const handlePress = useCallback(() => {
    // Step 1: action sheet
    Alert.alert(
      t('otherProfile.actions.block'),
      undefined,
      [
        {
          text: t('otherProfile.actions.block'),
          style: 'destructive',
          onPress: () => {
            // Step 2: destructive confirm dialog
            Alert.alert(
              t('otherProfile.actions.blockConfirmTitle'),
              t('otherProfile.actions.blockConfirmBody'),
              [
                { text: t('otherProfile.actions.blockConfirmCancel'), style: 'cancel' },
                {
                  text: t('otherProfile.actions.blockConfirmYes'),
                  style: 'destructive',
                  onPress: () => {
                    blockMutation.mutate({ userId });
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
  }, [blockMutation, navigation, userId]);

  return (
    <Pressable
      onPress={handlePress}
      style={styles.blockRow}
      testID="contact-block-action-button"
      accessibilityLabel={t('otherProfile.actions.block')}
      accessibilityRole="button"
    >
      <Ban size={20} color={theme.colors.status.error} strokeWidth={1.8} />
      <RNText style={styles.blockLabel}>{t('otherProfile.actions.block')}</RNText>
    </Pressable>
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
    blockRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingVertical: theme.spacing.sm,
    },
    blockLabel: {
      ...textStyles.body.md,
      color: theme.colors.status.error,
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
