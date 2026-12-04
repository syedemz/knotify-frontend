/**
 * TabCountBadge — a small circular count badge for tab bar icons.
 *
 * Renders a filled circle (using `theme.colors.notification.dot` as the
 * background) with white count text. When `count` is `0` (or not provided),
 * the badge is hidden via `visible={false}` and renders `null`.
 *
 * Designed to be placed inside an absolutely-positioned `View` layered on
 * top of a tab icon:
 *
 * ```tsx
 * <View>
 *   <MyIcon />
 *   <TabCountBadge count={3} />
 * </View>
 * ```
 *
 * @module components/catalog/TabCountBadge
 */

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for {@link TabCountBadge}.
 */
export interface TabCountBadgeProps {
  /**
   * The count value to display.
   *
   * When `0`, the badge is hidden. Capped at `99` in the rendered label
   * (displays `99+` for values above 99).
   */
  readonly count: number;
  /**
   * Accessibility label for screen readers.
   *
   * @default `${count} unread`
   */
  readonly accessibilityLabel?: string;
  /** Test ID passed to the outer `View`. */
  readonly testID?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Small circular count pill for tab bar icon overlays.
 *
 * Returns `null` when `count === 0`. Uses `theme.colors.notification.dot` as
 * the background color and white text, to signal unread message counts.
 *
 * @param props - {@link TabCountBadgeProps}
 */
export function TabCountBadge({ count, accessibilityLabel, testID }: TabCountBadgeProps): React.JSX.Element | null {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  if (count <= 0) {
    return null;
  }

  const displayText = count > 99 ? '99+' : String(count);
  const a11yLabel = accessibilityLabel ?? `${count} unread`;

  return (
    <View
      style={styles.badge}
      accessibilityLabel={a11yLabel}
      testID={testID}
    >
      <Text style={styles.text} numberOfLines={1}>
        {displayText}
      </Text>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    badge: {
      position: 'absolute',
      top: -4,
      right: -8,
      minWidth: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: theme.colors.notification.dot,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 3,
      // Ensure the badge renders on top of the icon.
      zIndex: 1,
    },
    text: {
      fontSize: 9,
      fontWeight: '700',
      color: theme.colors.text.inverse,
      lineHeight: 12,
      includeFontPadding: false,
    },
  });
}
