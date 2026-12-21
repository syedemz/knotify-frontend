/**
 * ProfileInlinePhoto — one gallery picture shown full width between profile
 * sections (owner request, 2026-12-20): the 2nd picture after Future plans and
 * the 3rd after Parents.
 *
 * Same size as the hero photo at the top, but without the hero's name, chips
 * or scrim. Like the gallery, it never decides who may see a picture: it draws
 * `photos[index]` when the caller passed a gallery that has one, and nothing
 * otherwise (no gallery for this viewer, or fewer pictures). Tapping it opens
 * the full-screen viewer on that picture.
 *
 * @module features/profile-sections/sections/ProfileInlinePhoto
 */

import React, { useMemo, useState } from 'react';
import { Dimensions, Pressable, StyleSheet } from 'react-native';

import type { Sex } from '@/assets/dummyPhotoRegistry';
import { UserPhoto } from '@/components/UserPhoto';
import { heroPhotoSize } from '@/Helper/photoSource';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { PhotoDisplayPhoto } from '@/types/api/DisplayPhoto';
import { PhotoViewerModal } from '../PhotoViewerModal';

/** Matches the hero photo's height (HeroBlock / CandidateHero). */
const INLINE_PHOTO_HEIGHT = Dimensions.get('window').height * 0.55;

/** Props of {@link ProfileInlinePhoto}. */
export interface ProfileInlinePhotoProps {
  /** The gallery, main first. `undefined` (not allowed / not loaded) hides it. */
  readonly photos: readonly PhotoDisplayPhoto[] | undefined;
  /** Which picture to show (0 is the main picture, already in the hero). */
  readonly index: number;
  /** The person's sex, for the default picture if a file cannot load. */
  readonly sex: Sex | null | undefined;
  /** Refetches the owning query when a signed URL has expired. */
  readonly onExpired?: () => Promise<unknown>;
}

/** A full-width gallery picture; see module docs. */
export function ProfileInlinePhoto({
  photos,
  index,
  sex,
  onExpired,
}: ProfileInlinePhotoProps): React.ReactElement | null {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const photo = photos?.[index];
  if (photos === undefined || photo === undefined) {
    return null;
  }

  return (
    <>
      <Pressable
        style={styles.photo}
        onPress={() => setOpenIndex(index)}
        accessibilityRole="imagebutton"
        accessibilityLabel={t('profileGallery.tileAccessibility')
          .replace('{{index}}', String(index + 1))
          .replace('{{total}}', String(photos.length))}
        testID={`profile-inline-photo-${index}`}
      >
        <UserPhoto
          displayPhoto={photo}
          sex={sex}
          size={heroPhotoSize(photo)}
          accessibilityLabel={t('profileGallery.heading')}
          onExpired={onExpired}
        />
      </Pressable>
      <PhotoViewerModal
        photos={photos}
        startIndex={openIndex}
        sex={sex}
        onClose={() => setOpenIndex(null)}
        onExpired={onExpired}
      />
    </>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    photo: {
      width: '100%',
      height: INLINE_PHOTO_HEIGHT,
      overflow: 'hidden',
      backgroundColor: theme.colors.bg.muted,
    },
  });
}
