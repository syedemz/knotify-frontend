/**
 * LockedRow — a read-only display row for immutable profile fields.
 *
 * Renders a field label, its current value in muted text, and a `Lock` icon
 * from `lucide-react-native` to signal that the field cannot be edited. When
 * the row is tapped, an inline tooltip note is toggled below the row displaying
 * `t('profileEdit.immutableTooltip')` ("This can't be changed after
 * registration."). Tapping the row again dismisses the tooltip.
 *
 * Usage:
 * ```tsx
 * <LockedRow label="Father's name" value="Ahmad Khan" testID="locked-fathers-name" />
 * ```
 *
 * @module components/catalog/LockedRow
 */

import React, { useState, useMemo } from 'react';
import { StyleSheet, Pressable, View, Text as RNText } from 'react-native';
import { Lock } from 'lucide-react-native';

import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import { t } from '@/labels';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for the `LockedRow` component.
 */
export interface LockedRowProps {
  /**
   * The field label displayed above the value (e.g. "Father's name").
   */
  label: string;
  /**
   * The current field value. If `null` or `undefined`, renders a dash placeholder.
   */
  value: string | null | undefined;
  /**
   * Optional testID for targeting in tests.
   */
  testID?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Read-only display row for an immutable profile field.
 *
 * Shows:
 * - Field label (secondary text weight)
 * - Field value (muted text color: `theme.colors.text.tertiary`)
 * - `Lock` icon (16px, same muted color)
 *
 * On tap, toggles a dismissable inline note with
 * `t('profileEdit.immutableTooltip')`.
 *
 * @example
 * ```tsx
 * <LockedRow label="Father's name" value={profile.fathers_name} testID="locked-fathers-name" />
 * ```
 */
export function LockedRow({
  label,
  value,
  testID,
}: LockedRowProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [tooltipVisible, setTooltipVisible] = useState(false);

  const displayValue = value ?? '—';

  return (
    <Pressable
      onPress={() => setTooltipVisible((v) => !v)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${displayValue}. Locked field.`}
      accessibilityHint={t('profileEdit.immutableTooltip')}
      testID={testID ?? 'locked-row'}
    >
      <View style={styles.row}>
        <View style={styles.textGroup}>
          <RNText style={styles.label}>{label}</RNText>
          <RNText style={styles.value}>{displayValue}</RNText>
        </View>
        <View testID={testID ? `${testID}-lock-icon` : 'locked-row-lock-icon'}>
          <Lock
            size={16}
            color={theme.colors.text.tertiary}
            strokeWidth={2}
          />
        </View>
      </View>

      {tooltipVisible && (
        <View style={styles.tooltip} testID={testID ? `${testID}-tooltip` : 'locked-row-tooltip'}>
          <RNText style={styles.tooltipText}>
            {t('profileEdit.immutableTooltip')}
          </RNText>
        </View>
      )}
    </Pressable>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: theme.spacing.sm,
      paddingHorizontal: theme.spacing.md,
      backgroundColor: theme.colors.bg.muted,
      borderRadius: theme.radii.sm,
    },
    textGroup: {
      flex: 1,
      marginRight: theme.spacing.sm,
      gap: theme.spacing.xxs,
    },
    label: {
      ...textStyles.label.sm,
      color: theme.colors.text.secondary,
    },
    value: {
      ...textStyles.body.md,
      color: theme.colors.text.tertiary,
    },
    tooltip: {
      marginTop: theme.spacing.xs,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      backgroundColor: theme.colors.bg.elevated,
      borderRadius: theme.radii.sm,
      borderLeftWidth: 3,
      borderLeftColor: theme.colors.accent.primary,
    },
    tooltipText: {
      ...textStyles.body.sm,
      color: theme.colors.text.secondary,
    },
  });
}
