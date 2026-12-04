/**
 * UnreadPill — a small inline pill showing an unread message count.
 *
 * Used in `ChatListRow` to indicate per-room unread message counts.
 * Styled identically to `TabCountBadge` (same `notification.dot` background,
 * white text) but rendered inline (not absolutely positioned) so it
 * occupies space in the row's flex layout.
 *
 * Returns `null` when `count` is `0`.
 *
 * @module components/catalog/UnreadPill
 */

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for {@link UnreadPill}.
 */
export interface UnreadPillProps {
  /**
   * The unread count to display.
   *
   * When `0` or below, the pill is hidden. Capped at `99+`.
   */
  readonly count: number;
  /**
   * Accessibility label for screen readers.
   *
   * @default `${count} unread messages`
   */
  readonly accessibilityLabel?: string;
  /** Test ID for the outer `View`. */
  readonly testID?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Inline unread-count pill for chat list rows.
 *
 * Renders nothing (`null`) when `count <= 0`. Uses `notification.dot` background
 * and inverse (white) text to match the tab count badge aesthetics.
 *
 * @param props - {@link UnreadPillProps}
 */
export function UnreadPill({ count, accessibilityLabel, testID }: UnreadPillProps): React.JSX.Element | null {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  if (count <= 0) {
    return null;
  }

  const displayText = count > 99 ? '99+' : String(count);
  const a11yLabel = accessibilityLabel ?? `${count} unread messages`;

  return (
    <View
      style={styles.pill}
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
    pill: {
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: theme.colors.notification.dot,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.xs,
    },
    text: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.colors.text.inverse,
      lineHeight: 14,
      includeFontPadding: false,
    },
  });
}
