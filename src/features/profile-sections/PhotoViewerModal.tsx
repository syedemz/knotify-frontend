/**
 * PhotoViewerModal — full-screen viewer for a profile gallery.
 *
 * Opens on the tapped picture and pages sideways between pictures. Each page
 * asks `UserPhoto` for the `full` file; a blurred picture has none and shows
 * its `card` file instead (see `heroPhotoSize`), so a clear file is never
 * requested for a picture the server sent blurred.
 *
 * @module features/profile-sections/PhotoViewerModal
 */

import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Modal as RNModal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { X } from 'lucide-react-native';

import type { Sex } from '@/assets/dummyPhotoRegistry';
import { Text } from '@/components/Text';
import { UserPhoto } from '@/components/UserPhoto';
import { heroPhotoSize } from '@/Helper/photoSource';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { PhotoDisplayPhoto } from '@/types/api/DisplayPhoto';

/** Props of {@link PhotoViewerModal}. */
export interface PhotoViewerModalProps {
  /** The pictures to page through, in gallery order. */
  readonly photos: readonly PhotoDisplayPhoto[];
  /** Index of the picture to open on, or `null` when the viewer is closed. */
  readonly startIndex: number | null;
  /** The person's sex, for the default picture if a file cannot load. */
  readonly sex: Sex | null | undefined;
  /** Close button or the system back gesture was used. */
  readonly onClose: () => void;
  /** Refetches the owning query when a signed URL has expired. */
  readonly onExpired?: () => Promise<unknown>;
}

/** Full-screen, swipeable photo viewer; see module docs. */
export function PhotoViewerModal({
  photos,
  startIndex,
  sex,
  onClose,
  onExpired,
}: PhotoViewerModalProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { width } = useWindowDimensions();
  const [pageIndex, setPageIndex] = useState<number | null>(null);
  const visible = startIndex !== null;
  const current = pageIndex ?? startIndex ?? 0;

  const handleMomentumEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      setPageIndex(Math.round(event.nativeEvent.contentOffset.x / width));
    },
    [width],
  );

  const handleClose = useCallback(() => {
    setPageIndex(null);
    onClose();
  }, [onClose]);

  const pageLabel = (index: number): string =>
    t('profileGallery.viewerPage')
      .replace('{{index}}', String(index + 1))
      .replace('{{total}}', String(photos.length));

  return (
    <RNModal
      visible={visible}
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={styles.root} testID="photo-viewer">
        {visible && (
          <FlatList
            data={photos}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={startIndex}
            getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
            keyExtractor={(photo) => photo.photo_id}
            onMomentumScrollEnd={handleMomentumEnd}
            testID="photo-viewer-list"
            renderItem={({ item, index }) => (
              <View style={[styles.page, { width }]} testID={`photo-viewer-page-${index}`}>
                <UserPhoto
                  displayPhoto={item}
                  sex={sex}
                  size={heroPhotoSize(item)}
                  contentFit="contain"
                  accessibilityLabel={pageLabel(index)}
                  onExpired={onExpired}
                />
              </View>
            )}
          />
        )}
        <View style={styles.topBar} pointerEvents="box-none">
          <View testID="photo-viewer-counter">
            <Text variant="label.md" color="inverse">
              {`${current + 1} / ${photos.length}`}
            </Text>
          </View>
          <Pressable
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel={t('profileGallery.viewerClose')}
            hitSlop={theme.spacing.md}
            style={styles.close}
            testID="photo-viewer-close"
          >
            <X size={22} color={theme.colors.text.inverse} strokeWidth={2.5} />
          </Pressable>
        </View>
      </View>
    </RNModal>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.bg.viewer,
    },
    page: {
      height: '100%',
      justifyContent: 'center',
    },
    topBar: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: theme.spacing.huge,
      paddingHorizontal: theme.spacing.lg,
    },
    close: {
      width: theme.spacing.xxxl,
      height: theme.spacing.xxxl,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.bg.overlay,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
