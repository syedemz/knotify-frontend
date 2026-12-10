/**
 * SexSaveStatus — inline status for the early "save sex to backend" step.
 *
 * Shown above the photo grid (Page 28) and the camera footer (Page 31) while
 * uploads are blocked: a spinner while saving, or the error message with a
 * Retry button when the save failed. Renders nothing once saved.
 *
 * @module features/onboarding/components/SexSaveStatus
 */

import React, { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { SexSaveStatus as SexSaveStatusValue } from '../hooks/useEnsureSexSaved';

export interface SexSaveStatusProps {
  /** Current save state; nothing is rendered for `'saved'`. */
  status: SexSaveStatusValue;
  /** Failure message shown when `status === 'error'`. */
  errorMessage: string | null;
  /** Called when the user taps Retry. */
  onRetry: () => void;
  /**
   * Text contrast: `'primary'` on light surfaces, `'inverse'` over the camera
   * preview. Defaults to `'primary'`.
   */
  textColor?: 'primary' | 'inverse';
}

/**
 * Spinner or error-with-retry block for the early sex save.
 */
export function SexSaveStatus({
  status,
  errorMessage,
  onRetry,
  textColor = 'primary',
}: SexSaveStatusProps): React.JSX.Element | null {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  if (status === 'saved') return null;

  if (status === 'saving') {
    return (
      <View style={styles.row} testID="sex-save-saving">
        <ActivityIndicator size="small" color={theme.colors.text[textColor]} />
        <Text variant="body.sm" color={textColor}>
          {t('onboarding.sexSave.saving')}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.column} testID="sex-save-error">
      <Text variant="body.sm" color={textColor} align="center">
        {errorMessage ?? t('onboarding.sexSave.failed')}
      </Text>
      <Button
        label={t('onboarding.sexSave.retry')}
        variant="secondary"
        size="sm"
        fullWidth={false}
        onPress={onRetry}
        testID="sex-save-retry"
      />
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.sm,
      paddingVertical: theme.spacing.sm,
    },
    column: {
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingVertical: theme.spacing.sm,
    },
  });
}
