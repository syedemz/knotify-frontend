/**
 * SectionPencil — icon button placed in the top-right corner of an editable
 * profile-section header to trigger inline editing.
 *
 * Renders a `Pencil` icon (20px, `theme.colors.text.secondary`) inside a
 * `Pressable` with an expanded hit area. Used exclusively on `MyProfileScreen`
 * — `OtherProfileScreen` does NOT receive pencil icons.
 *
 * @module components/catalog/SectionPencil
 */

import React, { useMemo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Pencil } from 'lucide-react-native';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for the `SectionPencil` component.
 */
export interface SectionPencilProps {
  /**
   * Callback fired when the pencil is pressed.
   */
  onPress: () => void;
  /**
   * Test identifier forwarded to the underlying `Pressable`.
   * Required so tests can identify which section's pencil was tapped.
   */
  testID: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Small pencil icon button placed at the top-right of an editable section
 * header. 20px `Pencil` icon in `theme.colors.text.secondary`.
 *
 * @example
 * ```tsx
 * <SectionPencil
 *   onPress={() => setOpenModal('aboutMe')}
 *   testID="pencil-about-me"
 * />
 * ```
 */
export function SectionPencil({
  onPress,
  testID,
}: SectionPencilProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        pressed && styles.containerPressed,
      ]}
      hitSlop={theme.spacing.sm}
      accessibilityRole="button"
      accessibilityLabel={t('profileEdit.editSection')}
      testID={testID}
    >
      <Pencil
        size={20}
        color={theme.colors.text.secondary}
        strokeWidth={1.5}
      />
    </Pressable>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    container: {
      padding: theme.spacing.xs,
    },
    containerPressed: {
      opacity: 0.6,
    },
  });
}
