/**
 * ProfileGallerySection — the photo gallery of a profile, replacing the old
 * mid-scroll `PhotoBlockSection`. Sits after Siblings with the same title
 * style and background as the other sections.
 *
 * It draws exactly the pictures it is given and never decides who may see
 * them: a friend's profile passes the response's `gallery`, the own preview
 * passes the own clear photos. Without pictures it renders nothing.
 * Tapping a picture opens the full-screen viewer on that picture.
 *
 * @module features/profile-sections/sections/ProfileGallerySection
 */

import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import type { Sex } from '@/assets/dummyPhotoRegistry';
import { UserPhoto } from '@/components/UserPhoto';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import type { PhotoDisplayPhoto } from '@/types/api/DisplayPhoto';
import { PhotoViewerModal } from '../PhotoViewerModal';

/** Props of {@link ProfileGallerySection}. */
export interface ProfileGallerySectionProps {
  /** Pictures to show, main first. Empty or `undefined` hides the section. */
  readonly photos: readonly PhotoDisplayPhoto[] | undefined;
  /** The person's sex, for the default picture if a file cannot load. */
  readonly sex: Sex | null | undefined;
  /** Refetches the owning query when a signed URL has expired. */
  readonly onExpired?: () => Promise<unknown>;
}

/** Thumbnail grid plus full-screen viewer; see module docs. */
export function ProfileGallerySection({
  photos,
  sex,
  onExpired,
}: ProfileGallerySectionProps): React.ReactElement | null {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (photos === undefined || photos.length === 0) {
    return null;
  }

  return (
    <View style={styles.container} testID="profile-gallery-section">
      <RNText style={styles.title}>📷 {t('profileGallery.heading')}</RNText>
      <View style={styles.grid}>
        {photos.map((photo, index) => (
          <Pressable
            key={photo.photo_id}
            style={styles.tile}
            onPress={() => setOpenIndex(index)}
            accessibilityRole="imagebutton"
            accessibilityLabel={t('profileGallery.tileAccessibility')
              .replace('{{index}}', String(index + 1))
              .replace('{{total}}', String(photos.length))}
            testID={`profile-gallery-tile-${index}`}
          >
            <UserPhoto
              displayPhoto={photo}
              sex={sex}
              size="card"
              accessibilityLabel={t('profileGallery.heading')}
              onExpired={onExpired}
            />
          </Pressable>
        ))}
      </View>
      <PhotoViewerModal
        photos={photos}
        startIndex={openIndex}
        sex={sex}
        onClose={() => setOpenIndex(null)}
        onExpired={onExpired}
      />
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    // Same frame and title as the other profile sections (e.g. Future plans).
    container: {
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.xl,
      backgroundColor: theme.colors.bg.surface,
      gap: theme.spacing.md,
    },
    title: {
      ...textStyles.heading.lg,
      color: theme.colors.text.primary,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.sm,
    },
    tile: {
      width: '31%',
      aspectRatio: 1,
      borderRadius: theme.radii.md,
      overflow: 'hidden',
      backgroundColor: theme.colors.bg.muted,
    },
  });
}
