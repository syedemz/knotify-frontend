/**
 * PhotoGrid — the six photo slots of the own gallery.
 *
 * Shared by the registration photo page and the profile editor. Each ready
 * photo has a "Main profile photo" checkbox: exactly one is checked, and
 * unchecking the checked one does nothing (pick another photo to move it).
 * Pictures that are uploading or failed show the local file with a spinner or
 * a Retry button. The remaining slots are tap targets to add a photo.
 *
 * It draws what it is given and calls back; all server work is the caller's.
 *
 * @module features/photos/components/PhotoGrid
 */

import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Camera, X } from 'lucide-react-native';

import type { Sex } from '@/assets/dummyPhotoRegistry';
import { Button, Checkbox, Text } from '@/components';
import { Image } from '@/components/Image';
import { UserPhoto } from '@/components/UserPhoto';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { OwnGalleryPhoto, PhotoDisplayPhoto } from '@/types/api/DisplayPhoto';
import type { PendingPhoto } from '../usePhotoUploader';

/** Number of photos a user may have. */
export const MAX_PHOTOS = 6;

/** Side of one tile in logical pixels; three tiles fit a row on standard widths. */
const TILE_SIZE = 108;

/** Props of {@link PhotoGrid}. */
export interface PhotoGridProps {
  /** Ready photos, main first, as the server lists them. */
  photos: readonly OwnGalleryPhoto[];
  /** Uploads in progress and failed uploads. */
  pending: readonly PendingPhoto[];
  /** The person's sex, for the default picture if a photo cannot load. */
  sex: Sex | null;
  /** When false the empty tiles do nothing (for example while the sex is not saved yet). */
  addEnabled: boolean;
  /** True after the library permission was refused; empty tiles then show a hint. */
  permissionDenied: boolean;
  /** Disables remove and main controls while the server is changing the gallery. */
  controlsDisabled: boolean;
  /** An empty tile was pressed. */
  onAdd: () => void;
  /** The × badge of a ready photo was pressed. */
  onRemove: (photoId: string) => void;
  /** An unchecked "Main profile photo" box was checked. */
  onSetMain: (photoId: string) => void;
  /** Retry was pressed on a failed upload. */
  onRetry: (pendingId: string) => void;
  /** The × badge of a failed upload was pressed. */
  onDismissPending: (pendingId: string) => void;
  /** Refetches the gallery when a signed URL has expired. */
  onExpired?: () => Promise<unknown>;
}

/** An own photo has only clear signed URLs; wrap it in the shape `UserPhoto` draws. */
function toDisplayPhoto(photo: OwnGalleryPhoto): PhotoDisplayPhoto {
  return {
    kind: 'photo',
    photo_id: photo.photoId,
    blurred: false,
    urls: photo.urls,
    expires_at: '',
  };
}

/** Six-slot photo grid; see module docs. */
export function PhotoGrid({
  photos,
  pending,
  sex,
  addEnabled,
  permissionDenied,
  controlsDisabled,
  onAdd,
  onRemove,
  onSetMain,
  onRetry,
  onDismissPending,
  onExpired,
}: PhotoGridProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const emptySlots = Math.max(0, MAX_PHOTOS - photos.length - pending.length);

  return (
    <View style={styles.grid}>
      {photos.map((photo, index) => (
        <View key={photo.photoId} style={styles.slot}>
          <View style={styles.tile} testID={`photo-tile-${photo.photoId}`}>
            <UserPhoto
              displayPhoto={toDisplayPhoto(photo)}
              sex={sex}
              size="card"
              accessibilityLabel={t('onboarding.photos.tileAccessibilityFilled').replace(
                '{{index}}',
                String(index + 1),
              )}
              onExpired={onExpired}
            />
            <Pressable
              onPress={() => onRemove(photo.photoId)}
              disabled={controlsDisabled}
              accessibilityRole="button"
              accessibilityLabel={t('onboarding.photos.removePhotoAccessibility')}
              style={styles.badge}
              hitSlop={theme.spacing.sm}
              testID={`photo-remove-${photo.photoId}`}
            >
              <X size={10} color={theme.colors.text.inverse} strokeWidth={2.5} />
            </Pressable>
          </View>
          <View style={styles.mainRow}>
            <Checkbox
              checked={photo.isMain}
              disabled={controlsDisabled}
              onToggle={(checked) => {
                if (checked) onSetMain(photo.photoId);
              }}
              accessibilityLabel={t('onboarding.photos.mainPhotoAccessibility').replace(
                '{{index}}',
                String(index + 1),
              )}
            />
            <View style={styles.mainLabel}>
              <Text variant="caption" color="secondary">
                {t('onboarding.photos.mainPhotoLabel')}
              </Text>
            </View>
          </View>
        </View>
      ))}

      {pending.map((entry, index) => {
        const position = photos.length + index + 1;
        return (
          <View key={entry.id} style={styles.slot}>
            <View style={styles.tile} testID={`pending-tile-${entry.id}`}>
              <Image
                source={{ uri: entry.uri }}
                width={TILE_SIZE}
                height={TILE_SIZE}
                contentFit="cover"
                accessibilityLabel=""
              />
              <View style={styles.overlay}>
                {entry.status === 'failed' ? (
                  <Button
                    label={t('onboarding.photos.retryLabel')}
                    variant="secondary"
                    size="sm"
                    fullWidth={false}
                    onPress={() => onRetry(entry.id)}
                    accessibilityLabel={t('onboarding.photos.retryUploadAccessibility').replace(
                      '{{index}}',
                      String(position),
                    )}
                    testID={`pending-retry-${entry.id}`}
                  />
                ) : (
                  <View
                    style={styles.progress}
                    accessibilityRole="progressbar"
                    accessibilityLabel={t(
                      entry.status === 'processing'
                        ? 'onboarding.photos.processingAccessibility'
                        : 'onboarding.photos.uploadingAccessibility',
                    ).replace('{{index}}', String(position))}
                    testID={`pending-progress-${entry.id}`}
                  >
                    <ActivityIndicator size="small" color={theme.colors.text.inverse} />
                    {entry.status === 'processing' && (
                      <Text variant="caption" color="inverse">
                        {t('onboarding.photos.processingLabel')}
                      </Text>
                    )}
                  </View>
                )}
              </View>
              {entry.status === 'failed' && (
                <Pressable
                  onPress={() => onDismissPending(entry.id)}
                  accessibilityRole="button"
                  accessibilityLabel={t('onboarding.photos.removePhotoAccessibility')}
                  style={styles.badge}
                  hitSlop={theme.spacing.sm}
                  testID={`pending-dismiss-${entry.id}`}
                >
                  <X size={10} color={theme.colors.text.inverse} strokeWidth={2.5} />
                </Pressable>
              )}
            </View>
          </View>
        );
      })}

      {Array.from({ length: emptySlots }, (_, index) => (
        <View key={`empty-${index}`} style={styles.slot}>
          <Pressable
            onPress={onAdd}
            disabled={!addEnabled || permissionDenied}
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.photos.tileAccessibilityEmpty')}
            accessibilityState={{ disabled: !addEnabled || permissionDenied }}
            style={({ pressed }) => [
              styles.tile,
              styles.emptyTile,
              !addEnabled && styles.dimmed,
              pressed && styles.pressed,
            ]}
          >
            {permissionDenied ? (
              <Text variant="body.sm" color="tertiary" align="center">
                {t('onboarding.photos.grantAccessHint')}
              </Text>
            ) : (
              <Camera size={24} color={theme.colors.text.tertiary} strokeWidth={1.5} />
            )}
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      alignItems: 'flex-start',
      gap: theme.spacing.sm,
    },
    slot: {
      width: TILE_SIZE,
    },
    tile: {
      width: TILE_SIZE,
      height: TILE_SIZE,
      borderRadius: theme.radii.md,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.bg.input,
    },
    emptyTile: {
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: theme.colors.border.strong,
      borderStyle: 'dashed',
      padding: theme.spacing.xs,
    },
    dimmed: {
      opacity: 0.5,
    },
    pressed: {
      opacity: 0.85,
    },
    badge: {
      position: 'absolute',
      top: theme.spacing.xs,
      right: theme.spacing.xs,
      width: 20,
      height: 20,
      borderRadius: theme.radii.pill,
      backgroundColor: theme.colors.bg.overlay,
      alignItems: 'center',
      justifyContent: 'center',
    },
    overlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: theme.colors.bg.overlay,
      alignItems: 'center',
      justifyContent: 'center',
    },
    progress: {
      alignItems: 'center',
      gap: theme.spacing.xs,
    },
    mainRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.xs,
      marginTop: theme.spacing.xs,
    },
    mainLabel: {
      flex: 1,
    },
  });
}
