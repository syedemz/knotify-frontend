/**
 * AvatarPickerGrid — a scrolling three-column grid of the avatars for one sex.
 *
 * One avatar can be selected. The component only reports the choice.
 *
 * @module features/photos/components/AvatarPickerGrid
 */

import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image as ExpoImage } from 'expo-image';

import { avatarsForSex, avatarSource } from '@/config/avatars';
import type { AvatarKey } from '@/config/avatars';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

/** Share of the screen height the grid may take before it scrolls. */
const MAX_HEIGHT_SHARE = 0.4;

/** Props of {@link AvatarPickerGrid}. */
export interface AvatarPickerGridProps {
  /** Which avatars to offer. */
  sex: 'Male' | 'Female';
  /** The avatar in use, or `null`. */
  selectedKey: string | null;
  /** Disables selection (for example while a choice is being saved). */
  disabled: boolean;
  /** An avatar was pressed. */
  onSelect: (key: AvatarKey) => void;
}

/** Avatar grid; see module docs. */
export function AvatarPickerGrid({
  sex,
  selectedKey,
  disabled,
  onSelect,
}: AvatarPickerGridProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { height } = useWindowDimensions();

  return (
    <ScrollView
      nestedScrollEnabled
      style={{ maxHeight: height * MAX_HEIGHT_SHARE }}
      testID="avatar-grid"
    >
      <View style={styles.grid}>
        {avatarsForSex(sex).map((key, index) => {
          const selected = key === selectedKey;
          return (
            <View key={key} style={styles.cell}>
              <Pressable
                onPress={() => onSelect(key)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={t('onboarding.photos.avatarTileAccessibility').replace(
                  '{{index}}',
                  String(index + 1),
                )}
                accessibilityState={{ selected, disabled }}
                style={[styles.avatar, selected && styles.avatarSelected, disabled && styles.dimmed]}
                testID={`avatar-${key}`}
              >
                <ExpoImage
                  source={avatarSource(key)}
                  style={styles.image}
                  contentFit="cover"
                  accessibilityLabel=""
                />
              </Pressable>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    cell: {
      width: '33.3333%',
      padding: theme.spacing.xs,
    },
    avatar: {
      aspectRatio: 1,
      borderRadius: theme.radii.pill,
      overflow: 'hidden',
      borderWidth: 2,
      borderColor: 'transparent',
      backgroundColor: theme.colors.bg.muted,
    },
    avatarSelected: {
      borderColor: theme.colors.accent.primary,
    },
    dimmed: {
      opacity: 0.5,
    },
    image: {
      width: '100%',
      height: '100%',
    },
  });
}
