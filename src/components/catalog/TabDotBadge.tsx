/**
 * TabDotBadge — a small dot overlay for tab bar icons that signals unread
 * activity without showing a count.
 *
 * Uses `theme.colors.notification.dot` as the dot color (identical to the
 * bell dot on `HeaderBar` and the count badge on the Chat tab). Returns
 * `null` when `visible` is `false`.
 *
 * Usage:
 * ```tsx
 * <View>
 *   <CompassIcon />
 *   <TabDotBadge visible={hasActivity} />
 * </View>
 * ```
 *
 * @module components/catalog/TabDotBadge
 */

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for {@link TabDotBadge}.
 */
export interface TabDotBadgeProps {
  /**
   * Whether the dot is currently visible.
   *
   * @default false
   */
  readonly visible: boolean;
  /**
   * Accessibility label for screen readers.
   *
   * @default 'New activity'
   */
  readonly accessibilityLabel?: string;
  /** Test ID passed to the outer `View`. */
  readonly testID?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Small filled dot overlay for a tab bar icon.
 *
 * Returns `null` when `visible` is `false`. Positioned at the top-right of
 * the icon using `position: 'absolute'`.
 *
 * @param props - {@link TabDotBadgeProps}
 */
export function TabDotBadge({ visible, accessibilityLabel, testID }: TabDotBadgeProps): React.JSX.Element | null {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  if (!visible) {
    return null;
  }

  return (
    <View
      style={styles.dot}
      accessibilityLabel={accessibilityLabel ?? 'New activity'}
      testID={testID}
    />
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    dot: {
      position: 'absolute',
      top: -3,
      right: -5,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.notification.dot,
      zIndex: 1,
    },
  });
}
