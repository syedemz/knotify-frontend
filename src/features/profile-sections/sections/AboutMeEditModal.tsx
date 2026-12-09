/**
 * AboutMeEditModal — edits the `preferences.about_me` free-text biography.
 *
 * Renders a single multiline `TextInput` with a 500-character counter below it.
 * Wraps `EditModal` from the component catalog as the sheet shell. Calls
 * `useUpdateProfileMutation()` on Save and closes on success.
 *
 * The `dirty` flag is true only when the draft differs from the cached value,
 * preventing unnecessary PATCH calls.
 *
 * @module features/profile-sections/sections/AboutMeEditModal
 */

import React, { useState, useMemo } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { EditModal } from '@/components/catalog/EditModal';
import { FormField } from '@/components';
import { TextInput } from '@/components';
import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { useUpdateProfileMutation } from '@/features/profile/api';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';

// ── Constants ──────────────────────────────────────────────────────────────────

const ABOUT_ME_MAX_LENGTH = 500;

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `AboutMeEditModal`.
 */
export interface AboutMeEditModalProps {
  /**
   * Whether the modal is visible.
   */
  visible: boolean;
  /**
   * Called when the modal should close (after Save succeeds or Cancel).
   */
  onClose: () => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-screen edit modal for the "About me" section.
 *
 * Reads the current `preferences.about_me` value from `useOwnProfile()`, keeps a local draft for editing, and fires
 * `useUpdateProfileMutation` with `{ preferences: { about_me: draft } }` on Save.
 *
 * @example
 * ```tsx
 * <AboutMeEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function AboutMeEditModal({
  visible,
  onClose,
}: AboutMeEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { profile } = useOwnProfile();

  const currentAboutMe =
    typeof profile?.preferences?.about_me === 'string'
      ? (profile.preferences.about_me as string)
      : '';

  const [draft, setDraft] = useState<string>(currentAboutMe);

  // Reset draft to current cached value whenever the modal becomes visible.
  // This handles the case where the user opens, cancels, then reopens.
  React.useEffect(() => {
    if (visible) {
      setDraft(
        typeof profile?.preferences?.about_me === 'string'
          ? (profile.preferences.about_me as string)
          : '',
      );
    }
  }, [visible, profile]);

  const dirty = draft !== currentAboutMe;

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  const handleSave = async () => {
    // Only this modal's key — useUpdateProfileMutation merges the rest of
    // `preferences` from the latest own profile at save time.
    await mutation.mutateAsync({ preferences: { about_me: draft } });
    onClose();
  };

  return (
    <EditModal
      title={t('profileEdit.aboutMe.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <FormField label={t('profileEdit.aboutMe.fieldLabel')}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          numberOfLines={6}
          maxLength={ABOUT_ME_MAX_LENGTH}
          placeholder={t('profileEdit.aboutMe.placeholder')}
          accessibilityLabel={t('profileEdit.aboutMe.fieldLabel')}
        />
      </FormField>

      <View style={styles.counterRow} testID="about-me-counter">
        <RNText style={styles.counterText}>
          {`${draft.length} / ${ABOUT_ME_MAX_LENGTH}`}
        </RNText>
      </View>

      {toastMsg !== null && (
        <View style={styles.errorRow} testID="about-me-error">
          <RNText style={styles.errorText}>{toastMsg}</RNText>
        </View>
      )}
    </EditModal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    counterRow: {
      alignItems: 'flex-end',
      marginTop: theme.spacing.xs,
    },
    counterText: {
      ...textStyles.body.sm,
      color: theme.colors.text.tertiary,
    },
    errorRow: {
      marginTop: theme.spacing.sm,
      padding: theme.spacing.md,
      backgroundColor: theme.colors.bg.muted,
      borderRadius: theme.radii.md,
    },
    errorText: {
      ...textStyles.body.sm,
      color: theme.colors.status.error,
    },
  });
}
