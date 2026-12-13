/**
 * PhotoVisibilityToggles — "Show my photos to everyone" and "to friends".
 *
 * A switch that is on always means more visible. While the first one is on,
 * the second shows as on and cannot be changed (its stored value returns when
 * the first goes off). The component only reports the change; the caller sends
 * it to `PATCH /profile/photo-settings`.
 *
 * @module features/photos/components/PhotoVisibilityToggles
 */

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Switch, Text } from '@/components';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { PhotoSettings, PhotoSettingsPatch } from '@/types/api/DisplayPhoto';

/** Props of {@link PhotoVisibilityToggles}. */
export interface PhotoVisibilityTogglesProps {
  /** Current stored state. */
  settings: Pick<PhotoSettings, 'public_photos_visible' | 'friends_photos_visible'>;
  /** Disables both switches while a change is being saved. */
  disabled: boolean;
  /** One switch was flipped. */
  onChange: (patch: PhotoSettingsPatch) => void;
}

/** Two visibility switches with one line of explanation; see module docs. */
export function PhotoVisibilityToggles({
  settings,
  disabled,
  onChange,
}: PhotoVisibilityTogglesProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const everyone = settings.public_photos_visible;

  return (
    <View style={styles.container}>
      <Text variant="body.sm" color="secondary">
        {t('onboarding.photos.toggleExplanation')}
      </Text>

      <View style={styles.row}>
        <View style={styles.label}>
          <Text variant="body.md">{t('onboarding.photos.toggleEveryone')}</Text>
        </View>
        <Switch
          value={everyone}
          disabled={disabled}
          onValueChange={(value) => onChange({ public_photos_visible: value })}
          accessibilityLabel={t('onboarding.photos.toggleEveryone')}
        />
      </View>

      <View style={styles.row}>
        <View style={styles.label}>
          <Text variant="body.md">{t('onboarding.photos.toggleFriends')}</Text>
          {everyone && (
            <Text variant="caption" color="tertiary">
              {t('onboarding.photos.toggleEveryoneCaption')}
            </Text>
          )}
        </View>
        <Switch
          value={everyone || settings.friends_photos_visible}
          disabled={disabled || everyone}
          onValueChange={(value) => onChange({ friends_photos_visible: value })}
          accessibilityLabel={t('onboarding.photos.toggleFriends')}
        />
      </View>
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    container: {
      gap: theme.spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    label: {
      flex: 1,
    },
  });
}
