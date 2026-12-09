/**
 * PersonalityEditModal — edits `preferences.personalityTraits`.
 *
 * Renders a scrollable multiselect grid of personality-trait pills. Each option
 * is sourced from `options.preferences1` (57 traits including 16 MBTI types).
 * Selected traits are stored in `preferences.personalityTraits`.
 *
 * Uses `PillPickOneGroup` semantics extended to multiselect via local toggle
 * logic — traits are toggled in and out of the selection array. No maximum
 * selection limit is imposed (the section only displays them as chips).
 *
 * @module features/profile-sections/sections/PersonalityEditModal
 */

import React, { useState, useMemo } from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import { EditModal } from '@/components/catalog/EditModal';
import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';
import { useUpdateProfileMutation } from '@/features/profile/api';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import { options } from '@/config/options';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `PersonalityEditModal`.
 */
export interface PersonalityEditModalProps {
  /** Whether the modal is visible. */
  visible: boolean;
  /** Called when the modal should close (after Save succeeds or Cancel). */
  onClose: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function getCurrentTraits(preferences: Record<string, unknown> | null | undefined): string[] {
  const raw = preferences?.personalityTraits;
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === 'string');
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((v, i) => v === sortedB[i]);
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Full-screen edit modal for the "Personality" section.
 *
 * Shows a chip-grid of all personality traits from `options.preferences1`.
 * Selected chips are highlighted in `accent.primary`. Tapping a chip toggles
 * it in/out of the draft selection array.
 *
 * @example
 * ```tsx
 * <PersonalityEditModal visible={open} onClose={() => setOpen(false)} />
 * ```
 */
export function PersonalityEditModal({
  visible,
  onClose,
}: PersonalityEditModalProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const { profile } = useOwnProfile();

  const currentTraits = useMemo(
    () => getCurrentTraits(profile?.preferences),
    [profile?.preferences],
  );

  const [selectedTraits, setSelectedTraits] = useState<string[]>(currentTraits);

  // Reset draft when modal opens.
  React.useEffect(() => {
    if (visible) {
      setSelectedTraits(getCurrentTraits(profile?.preferences));
    }
  }, [visible, profile]);

  const dirty = !arraysEqual(selectedTraits, currentTraits);

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const mutation = useUpdateProfileMutation({
    onError: (msg) => setToastMsg(msg),
  });

  const handleToggle = (trait: string) => {
    setSelectedTraits((prev) =>
      prev.includes(trait)
        ? prev.filter((t) => t !== trait)
        : [...prev, trait],
    );
  };

  const handleSave = async () => {
    // Only this modal's key — useUpdateProfileMutation merges the rest of
    // `preferences` from the latest own profile at save time.
    await mutation.mutateAsync({
      preferences: { personalityTraits: selectedTraits },
    });
    onClose();
  };

  return (
    <EditModal
      title={t('profileEdit.personality.title')}
      visible={visible}
      onSave={handleSave}
      onCancel={onClose}
      saving={mutation.isPending}
      dirty={dirty}
    >
      <View style={styles.chipGrid} testID="personality-chip-grid">
        {options.preferences1.map((trait) => {
          const selected = selectedTraits.includes(trait);
          return (
            <Pressable
              key={trait}
              onPress={() => handleToggle(trait)}
              style={[styles.chip, selected && styles.chipSelected]}
              accessibilityRole="button"
              accessibilityLabel={trait}
              accessibilityState={{ selected }}
              testID={`personality-chip-${trait}`}
            >
              <RNText
                style={[styles.chipLabel, selected && styles.chipLabelSelected]}
              >
                {trait}
              </RNText>
            </Pressable>
          );
        })}
      </View>

      {toastMsg !== null && (
        <View style={styles.errorRow} testID="personality-error">
          <RNText style={styles.errorText}>{toastMsg}</RNText>
        </View>
      )}
    </EditModal>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    chipGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.sm,
    },
    chip: {
      borderRadius: theme.radii.pill,
      paddingVertical: theme.spacing.xs,
      paddingHorizontal: theme.spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border.strong,
      backgroundColor: theme.colors.bg.surface,
    },
    chipSelected: {
      backgroundColor: theme.colors.accent.primary,
      borderColor: theme.colors.accent.primary,
    },
    chipLabel: {
      ...textStyles.label.md,
      color: theme.colors.text.secondary,
    },
    chipLabelSelected: {
      color: theme.colors.text.inverse,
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
