/**
 * InstagramPreviewCard — what stands in for an Instagram reel that cannot be
 * shown here (story 18.F6.3).
 *
 * The feed gives no thumbnail for Instagram items (only links and text), so the
 * card is the "Instagram" label, a short reason and "Open in Instagram".
 *
 * @module features/social/components/InstagramPreviewCard
 */

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Text } from '@/components';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

/** Props of {@link InstagramPreviewCard}. */
export interface InstagramPreviewCardProps {
  readonly onOpenOriginal: () => void;
  readonly testID?: string;
}

/** Preview card for an Instagram reel. */
export function InstagramPreviewCard({ onOpenOriginal, testID }: InstagramPreviewCardProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.card} testID={testID === undefined ? 'instagram-preview-card' : `${testID}-card`}>
      <Text variant="label.lg">
        {t('social.reels.instagram')}
      </Text>
      <Text variant="body.md" color="secondary" align="center">
        {t('social.reels.instagramCardMessage')}
      </Text>
      <Button
        label={t('social.reels.openInInstagram')}
        onPress={onOpenOriginal}
        size="sm"
        fullWidth={false}
        testID="instagram-card-open"
      />
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    card: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.md,
      padding: theme.spacing.xl,
      backgroundColor: theme.colors.bg.primary,
    },
  });
}
