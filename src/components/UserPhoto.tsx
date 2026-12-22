import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Image as ExpoImage } from 'expo-image';

import { resolveGenderPlaceholder, type Sex } from '@/assets/dummyPhotoRegistry';
import { avatarSource } from '@/config/avatars';
import { photoCacheKey, pickPhotoFile } from '@/Helper/photoSource';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { DisplayPhoto, PhotoDisplayPhoto, PhotoSize } from '@/types/api/DisplayPhoto';

/**
 * Props for {@link UserPhoto}.
 */
export interface UserPhotoProps {
  /** The server-decided `display_photo` object, rendered exactly as given. */
  displayPhoto: DisplayPhoto;
  /**
   * The person's sex. Picks the default picture (`Male1` / `Female3`) when
   * the photo is `default`, unknown, or could not be loaded. When `undefined`
   * or `null` the neutral placeholder stays in place of a default picture.
   */
  sex: Sex | null | undefined;
  /**
   * Which file to load: `thumb` (200 px), `card` (800 px) or `full`
   * (1440 px). A blurred photo has no `full`, so `card` is used instead.
   */
  size: PhotoSize;
  /** Screen-reader description of the picture. */
  accessibilityLabel: string;
  /**
   * Called once per picture when its signed URL no longer loads. Pass the
   * owning query's `refetch`; resolve when the new data has arrived. If the
   * picture still does not load afterwards, the default picture is shown.
   * Without it, a failed picture goes straight to the default picture.
   *
   * @default undefined
   */
  onExpired?: () => Promise<unknown>;
  /**
   * How the picture fills its parent. `contain` shows the whole picture (the
   * full-screen viewer); `cover` crops it to fill (everywhere else).
   *
   * @default 'cover'
   */
  contentFit?: 'cover' | 'contain';
}

/**
 * The only component that turns `display_photo` into an image.
 *
 * - `avatar` shows the bundled avatar, `default` the bundled default picture.
 * - `photo` loads the signed URL through `expo-image`, cached by photo id,
 *   clear or blur, and size (not by URL), so a renewed URL does not download
 *   again and a blurred picture never reuses a clear one.
 * - While loading, a neutral placeholder is shown. A different photo, a blur
 *   change or a size change remounts the image, so the previous picture of
 *   the same person is never shown in its place.
 *
 * It fills its parent; the caller sizes and clips the parent.
 *
 * @example
 * ```tsx
 * <UserPhoto displayPhoto={item.display_photo} sex={item.sex} size="card"
 *   accessibilityLabel={name} onExpired={refetch} />
 * ```
 */
export function UserPhoto({
  displayPhoto,
  sex,
  size,
  accessibilityLabel,
  onExpired,
  contentFit = 'cover',
}: UserPhotoProps): React.JSX.Element {
  const defaultSource = resolveGenderPlaceholder(sex);

  if (displayPhoto.kind === 'avatar') {
    const source = avatarSource(displayPhoto.avatar_key) ?? defaultSource;
    return <StaticPicture source={source} label={accessibilityLabel} />;
  }
  if (displayPhoto.kind === 'default') {
    return <StaticPicture source={defaultSource} label={accessibilityLabel} />;
  }

  const file = pickPhotoFile(displayPhoto, size);
  const cacheKey = photoCacheKey(displayPhoto.photo_id, displayPhoto.blurred, file.size);
  return (
    <SignedPhoto
      key={cacheKey}
      photo={displayPhoto}
      uri={file.uri}
      cacheKey={cacheKey}
      defaultSource={defaultSource}
      label={accessibilityLabel}
      onExpired={onExpired}
      contentFit={contentFit}
    />
  );
}

interface StaticPictureProps {
  source: ImageSourcePropType | undefined;
  label: string;
}

function StaticPicture({ source, label }: StaticPictureProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (source === undefined) {
    return <View style={styles.placeholder} accessibilityLabel={label} accessibilityRole="image" />;
  }
  return (
    <ExpoImage
      source={source}
      style={styles.fill}
      contentFit="cover"
      accessibilityLabel={label}
    />
  );
}

interface SignedPhotoProps {
  photo: PhotoDisplayPhoto;
  uri: string;
  cacheKey: string;
  defaultSource: StaticPictureProps['source'];
  label: string;
  onExpired?: () => Promise<unknown>;
  contentFit: 'cover' | 'contain';
}

/**
 * One signed-URL picture. Remounted whenever the cache key changes, so its
 * "refetch once" and "failed" state always belongs to a single picture.
 */
function SignedPhoto({
  photo,
  uri,
  cacheKey,
  defaultSource,
  label,
  onExpired,
  contentFit,
}: SignedPhotoProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [failed, setFailed] = useState(false);
  const refetched = useRef(false);
  const latestUri = useRef(uri);
  latestUri.current = uri;

  if (failed) {
    return <StaticPicture source={defaultSource} label={label} />;
  }

  const handleError = (): void => {
    if (refetched.current || onExpired === undefined) {
      setFailed(true);
      return;
    }
    refetched.current = true;
    const failedUri = uri;
    onExpired()
      .then(() => {
        // Same URL after the refetch: no new load will start, so give up.
        if (latestUri.current === failedUri) setFailed(true);
      })
      .catch(() => setFailed(true));
  };

  return (
    <View style={styles.placeholder}>
      <ExpoImage
        source={{ uri, cacheKey }}
        style={styles.fill}
        contentFit={contentFit}
        transition={0}
        accessibilityLabel={label}
        onError={handleError}
        testID={`user-photo-${photo.photo_id}`}
      />
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    fill: {
      width: '100%',
      height: '100%',
    },
    placeholder: {
      width: '100%',
      height: '100%',
      backgroundColor: theme.colors.bg.muted,
    },
  });
}
