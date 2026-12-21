/**
 * GallerySection — photos and photo privacy on the Edit tab of the own profile.
 *
 * Shares the photo grid and the two visibility switches with the registration
 * photo page and adds the avatar switch:
 * - Add, remove and choose the main photo (maximum 6).
 * - "Show my photos to everyone" asks for confirmation the first time an
 *   account switches it on (remembered per account on the device).
 * - "Use my avatar instead" appears only after an avatar was chosen. Switching
 *   it on hides the photos from everyone (the server also removes every
 *   per-friend access); switching it off returns to blurred photos.
 * - Every switch changes on tap and goes back if the save fails.
 *
 * Messages go to the caller through `onToast`, so the screen draws one toast.
 *
 * @module features/photos/components/GallerySection
 */

import React, { useCallback, useEffect, useMemo } from 'react';
import { ActivityIndicator, Alert, Linking, StyleSheet, Text as RNText, View } from 'react-native';

import { Avatar, Button, Switch, Text } from '@/components';
import type { ToastTone } from '@/components';
import { t } from '@/labels';
import { useOwnProfile } from '@/state/ownProfile/OwnProfileProvider';
import { useTheme } from '@/theme';
import { textStyles } from '@/theme/typography';
import type { Theme } from '@/theme/theme';
import type { PhotoSettingsPatch } from '@/types/api/DisplayPhoto';
import {
  useDeletePhotoMutation,
  useGalleryQuery,
  usePhotoSettingsQuery,
  useSetMainPhotoMutation,
  useUpdatePhotoSettingsMutation,
} from '../api';
import {
  hasConfirmedPublicPhotos,
  markPublicPhotosConfirmed,
} from '../storage/publicPhotosConfirmStorage';
import { useEnsureMainPhoto } from '../useEnsureMainPhoto';
import { usePhotoUploader } from '../usePhotoUploader';
import { PhotoGrid } from './PhotoGrid';
import { PhotoVisibilityToggles } from './PhotoVisibilityToggles';

/** A message for the screen's toast. */
export interface GalleryToast {
  readonly message: string;
  readonly tone: ToastTone;
}

/** Props of {@link GallerySection}. */
export interface GallerySectionProps {
  /** Called with every success or failure message. */
  onToast: (toast: GalleryToast) => void;
}

/** Photos, visibility switches and the avatar switch; see module docs. */
export function GallerySection({ onToast }: GallerySectionProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { profile } = useOwnProfile();
  const userId = profile?.user_id ?? '';
  const sex = profile?.sex ?? null;

  const galleryQuery = useGalleryQuery();
  const settingsQuery = usePhotoSettingsQuery();
  const deletePhoto = useDeletePhotoMutation();
  const setMain = useSetMainPhotoMutation();
  const updateSettings = useUpdatePhotoSettingsMutation();
  const uploader = usePhotoUploader();

  const photos = useMemo(() => galleryQuery.data ?? [], [galleryQuery.data]);
  const settings = settingsQuery.data;
  const loading = galleryQuery.isPending || settingsQuery.isPending;
  const loadFailed = galleryQuery.isError || settingsQuery.isError;
  const avatarKey = settings?.avatar_key ?? null;
  const avatarActive = settings?.avatar_active === true && avatarKey !== null;

  useEnsureMainPhoto(photos);

  const toastError = useCallback(
    (message: string): void => onToast({ message, tone: 'error' }),
    [onToast],
  );

  const uploadMessage = uploader.errorMessage;
  useEffect(() => {
    if (uploadMessage === null) return;
    toastError(uploadMessage);
    uploader.clearError();
  }, [uploadMessage, uploader, toastError]);

  const savePatch = useCallback(
    (patch: PhotoSettingsPatch): void => {
      updateSettings.mutate(patch, {
        onSuccess: () => {
          if (patch.avatar_active === true) {
            onToast({ message: t('menu.myProfile.editTab.gallery.avatarInUseToast'), tone: 'info' });
          }
        },
        onError: () => toastError(t('onboarding.photos.settingsFailed')),
      });
    },
    [onToast, toastError, updateSettings],
  );

  const handleVisibilityChange = useCallback(
    async (patch: PhotoSettingsPatch): Promise<void> => {
      if (patch.public_photos_visible !== true || (await hasConfirmedPublicPhotos(userId))) {
        savePatch(patch);
        return;
      }
      Alert.alert(
        t('menu.myProfile.editTab.gallery.everyoneConfirmTitle'),
        t('menu.myProfile.editTab.gallery.everyoneConfirmMessage'),
        [
          { text: t('onboarding.photos.cancel'), style: 'cancel' },
          {
            text: t('menu.myProfile.editTab.gallery.everyoneConfirmAction'),
            onPress: () => {
              void markPublicPhotosConfirmed(userId);
              savePatch(patch);
            },
          },
        ],
      );
    },
    [savePatch, userId],
  );

  const handleRemove = useCallback(
    (photoId: string): void => {
      deletePhoto.mutate(photoId, {
        onError: () => toastError(t('onboarding.photos.deleteFailed')),
      });
    },
    [deletePhoto, toastError],
  );

  const handleSetMain = useCallback(
    (photoId: string): void => {
      setMain.mutate(photoId, {
        onError: () => toastError(t('onboarding.photos.mainFailed')),
      });
    },
    [setMain, toastError],
  );

  const handleOpenSettings = useCallback((): void => {
    void Linking.openSettings();
  }, []);

  const saving = deletePhoto.isPending || setMain.isPending || updateSettings.isPending;
  const showNoPhotosHint = photos.length === 0 && uploader.pending.length === 0 && !avatarActive;

  return (
    <View style={styles.panel} testID="gallery-section">
      {/* Same title style as the other profile sections (e.g. "🌍 Future plans"). */}
      <RNText style={styles.title}>📷 {t('menu.myProfile.editTab.gallery.sectionHeading')}</RNText>
      <Text variant="body.sm" color="secondary">
        {t('menu.myProfile.editTab.gallery.sectionDescription')}
      </Text>

      {loading && <ActivityIndicator color={theme.colors.accent.primary} />}

      {loadFailed && (
        <View style={styles.loadError}>
          <Text variant="body.sm" color="secondary">
            {t('menu.myProfile.editTab.gallery.loadFailed')}
          </Text>
          <Button
            label={t('onboarding.photos.retryLabel')}
            variant="secondary"
            size="sm"
            fullWidth={false}
            onPress={() => {
              void galleryQuery.refetch();
              void settingsQuery.refetch();
            }}
            testID="gallery-retry-btn"
          />
        </View>
      )}

      {uploader.permissionDenied && (
        <Button
          label={t('onboarding.photos.openSettings')}
          variant="secondary"
          onPress={handleOpenSettings}
        />
      )}

      {!loading && !loadFailed && settings !== undefined && (
        <>
          <PhotoGrid
            photos={photos}
            pending={uploader.pending}
            sex={sex}
            addEnabled
            permissionDenied={uploader.permissionDenied}
            controlsDisabled={saving}
            onAdd={() => void uploader.addPhoto()}
            onRemove={handleRemove}
            onSetMain={handleSetMain}
            onRetry={(id) => void uploader.retry(id)}
            onDismissPending={uploader.dismiss}
            onExpired={galleryQuery.refetch}
          />

          {showNoPhotosHint && (
            <Text variant="body.sm" color="tertiary" align="center">
              {t('menu.myProfile.editTab.gallery.noPhotosHint')}
            </Text>
          )}

          <PhotoVisibilityToggles
            settings={settings}
            disabled={saving}
            locked={avatarActive}
            onChange={(patch) => void handleVisibilityChange(patch)}
          />

          {avatarKey !== null && (
            <View style={styles.avatarRow}>
              <Avatar
                displayPhoto={{ kind: 'avatar', avatar_key: avatarKey }}
                sex={sex}
                size="md"
                accessibilityLabel={t('menu.myProfile.editTab.gallery.avatarToggleAccessibility')}
              />
              <View style={styles.avatarLabel}>
                <Text variant="body.md">{t('menu.myProfile.editTab.gallery.avatarToggle')}</Text>
              </View>
              <Switch
                value={avatarActive}
                disabled={saving}
                onValueChange={(value) => savePatch({ avatar_active: value })}
                accessibilityLabel={t('menu.myProfile.editTab.gallery.avatarToggle')}
              />
            </View>
          )}

          <Text variant="caption" color="tertiary">
            {t('menu.myProfile.editTab.gallery.chatNote')}
          </Text>
          <Text variant="caption" color="tertiary">
            {t('menu.myProfile.editTab.gallery.hideNote')}
          </Text>
        </>
      )}
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    panel: {
      padding: theme.spacing.lg,
      gap: theme.spacing.md,
    },
    title: {
      ...textStyles.heading.lg,
      color: theme.colors.text.primary,
    },
    loadError: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    avatarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    avatarLabel: {
      flex: 1,
    },
  });
}
