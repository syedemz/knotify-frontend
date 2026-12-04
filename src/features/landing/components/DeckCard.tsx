/**
 * DeckCard — condensed profile card for the Marriage-tab deck (story 13.3).
 *
 * Renders a single `DummyDeckProfile` as a vertically stacked card:
 * 1. `CandidateHero` — full-bleed hero image with name / age / bubbles.
 * 2. `AboutMeSection` — marital status + children chips.
 * 3. `MarriageIntentionsSection` — intent timeline.
 * 4. `EducationSection` — degree / college chips.
 * 5. `ProfessionalCareerSection` — career chips.
 *
 * **Block button (story 17.F4.5):**
 * A 36px circular ghost `Pressable` sits absolutely in the bottom-left corner
 * of the hero area (bottom: 12, left: 12 — above the name/age overlay but
 * clear of the chip strip). It carries `hitSlop={8}` so fingers land reliably
 * and `zIndex={20}` beats the ambient scroll-driven Reanimated pan in the
 * parent screen. The button renders a `Ban` icon (lucide-react-native) with
 * no label. Tapping opens the same two-step `Alert.alert` confirm pattern as
 * story 17.F4.4. On confirm, `useBlockUserMutation` fires; on success the
 * caller-supplied `onBlockSuccess` callback is invoked (parent triggers the
 * deck-advance animation).
 *
 * Intentionally omits all other profile sections (photos-block, faith,
 * personality, address, parents, siblings, verified-profile, contact-actions,
 * future-plans, hero-block). The full section catalog is visible when the
 * user navigates to `OtherProfileScreen` (story 13.4).
 *
 * **Cast pattern.** `DummyDeckProfile` does not structurally satisfy
 * `UserProfile & DummyOverlay` (the profile-section components' contract) —
 * the four section components receive a `deck as unknown as UserProfile & DummyOverlay`
 * cast at this boundary (PRD-blessed pattern). `CandidateHero` is the
 * exception: it now accepts `CandidateHeroProfile` directly, no cast needed.
 *
 * @module features/landing/components/DeckCard
 */

import React, { useCallback, useMemo } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Ban } from 'lucide-react-native';

import type { DummyDeckProfile } from '@/types/DummyDeckProfile';
import type { UserProfile } from '@/types/api/UserProfile';
import type { DummyOverlay } from '@/types/DummyOverlay';
import type { Theme } from '@/theme/theme';
import { useTheme } from '@/theme';
import { t } from '@/labels';
import { useBlockUserMutation } from '@/features/blocks/api';

import { CandidateHero } from './CandidateHero';
import { AboutMeSection } from '@/features/profile-sections/sections/AboutMeSection';
import { MarriageIntentionsSection } from '@/features/profile-sections/sections/MarriageIntentionsSection';
import { EducationSection } from '@/features/profile-sections/sections/EducationSection';
import { ProfessionalCareerSection } from '@/features/profile-sections/sections/ProfessionalCareerSection';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface DeckCardProps {
  /** The condensed deck profile to display. */
  readonly deck: DummyDeckProfile;
  /**
   * Called after the block mutation succeeds so the parent can trigger the
   * deck-advance animation before the cache invalidation removes the card.
   * Optional — if omitted the card simply disappears on cache invalidation
   * without an exit animation.
   */
  readonly onBlockSuccess?: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Condensed deck card for the Marriage landing page.
 *
 * Shows only the four most decision-relevant sections. The full profile catalog
 * is available via `OtherProfileScreen` (story 13.4).
 */
export function DeckCard({ deck, onBlockSuccess }: DeckCardProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  // PRD-blessed cast: DummyDeckProfile → UserProfile & DummyOverlay so the
  // section components' prop types are satisfied. CandidateHero is the
  // exception — it now accepts CandidateHeroProfile, which DummyDeckProfile
  // satisfies structurally without any cast.
  const sectionProfile = deck as unknown as UserProfile & DummyOverlay;

  return (
    <View testID="deck-card">
      {/* Hero wrapper — position:relative so the block button can anchor
          absolutely inside the hero bounds without escaping the card. */}
      <View style={styles.heroWrapper}>
        {/* Hero — no cast required; DummyDeckProfile satisfies CandidateHeroProfile */}
        <CandidateHero profile={deck} />

        {/* Block button — bottom-left of the hero, above the name text.
            zIndex:20 ensures it registers a tap before the Reanimated
            scroll/swipe pan in the parent screen. hitSlop gives a generous
            touch target without enlarging the visual circle. */}
        <DeckBlockButton
          userId={deck.user_id}
          onBlockSuccess={onBlockSuccess}
          styles={styles}
          theme={theme}
        />
      </View>

      {/* Four condensed sections — cast applied once at this boundary */}
      <AboutMeSection profile={sectionProfile} />
      <MarriageIntentionsSection profile={sectionProfile} />
      <EducationSection profile={sectionProfile} />
      <ProfessionalCareerSection profile={sectionProfile} />
    </View>
  );
}

// ── DeckBlockButton ───────────────────────────────────────────────────────────

interface DeckBlockButtonProps {
  readonly userId: string;
  readonly onBlockSuccess?: () => void;
  readonly styles: ReturnType<typeof createStyles>;
  readonly theme: Theme;
}

/**
 * Circular ghost icon button positioned in the bottom-left of the hero.
 *
 * Presents a two-step block confirmation (action sheet → destructive confirm)
 * mirroring the pattern in story 17.F4.4 / ContactActionsSection. On confirm,
 * fires `useBlockUserMutation`; calls `onBlockSuccess` on success so the parent
 * can play a deck-advance animation.
 *
 * Uses `hitSlop={8}` and `zIndex: 20` (applied via the outer `blockButtonWrap`
 * style) to ensure reliable tap detection without competing with the ambient
 * pan responder in `MarriageLandingScreen`.
 */
function DeckBlockButton({
  userId,
  onBlockSuccess,
  styles,
  theme,
}: DeckBlockButtonProps): React.ReactElement {
  const blockMutation = useBlockUserMutation();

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
                    blockMutation.mutate(
                      { userId },
                      {
                        onSuccess: () => {
                          // Trigger deck-advance animation in the parent before the
                          // cache invalidation removes the card from the deck array.
                          onBlockSuccess?.();
                        },
                      },
                    );
                  },
                },
              ],
            );
          },
        },
        { text: t('otherProfile.actions.blockConfirmCancel'), style: 'cancel' },
      ],
    );
  }, [blockMutation, onBlockSuccess, userId]);

  return (
    <View style={styles.blockButtonWrap} pointerEvents="box-none">
      <Pressable
        testID="deck-block-button"
        onPress={handlePress}
        style={styles.blockButton}
        accessibilityLabel={t('otherProfile.actions.block')}
        accessibilityRole="button"
        hitSlop={8}
      >
        <Ban size={18} color={theme.colors.text.inverse} strokeWidth={1.8} />
      </Pressable>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    heroWrapper: {
      position: 'relative',
    },
    blockButtonWrap: {
      position: 'absolute',
      // bottom: 72 — sits above the name/age row (which starts at ~paddingBottom:48
      // inside the hero scrim overlay) so it does not collide with text.
      bottom: 72,
      left: theme.spacing.md,
      zIndex: 20,
    },
    blockButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.45)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.3)',
    },
  });
}
