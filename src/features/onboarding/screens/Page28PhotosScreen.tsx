/**
 * Page 28 — Photos or avatar.
 *
 * Everything shown here comes from the server (`GET /profile/gallery` and
 * `GET /profile/photo-settings`), so closing and reopening the app restores
 * the page. The draft stores nothing about photos.
 *
 * Rules:
 * - Up to 6 photos, one marked "Main profile photo". Two visibility toggles sit
 *   under the grid, both off.
 * - Instead of photos the user may choose an avatar. Choosing one while photos
 *   exist asks first, because the server then deletes the photos (during
 *   registration the same `PATCH /profile/photo-settings` call does both).
 *   Uploading a photo while an avatar is chosen clears the avatar (server side,
 *   when the photo is completed).
 * - Continue is allowed with photos, an avatar or neither. It is blocked only
 *   while an upload is running or failed, or the server is saving a change.
 * - Photos and avatars both need the sex saved on the server first.
 *
 * @module features/onboarding/screens/Page28PhotosScreen
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Button, Heading, Screen, Text, Toast, WizardFooter, WizardHeader } from '@/components';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { OnboardingStackParamList } from '@/navigation/types';
import type { PhotoSettingsPatch } from '@/types/api/DisplayPhoto';
import {
  useDeletePhotoMutation,
  useGalleryQuery,
  usePhotoSettingsQuery,
  useSetMainPhotoMutation,
  useUpdatePhotoSettingsMutation,
} from '@/features/photos/api';
import { AvatarPickerGrid } from '@/features/photos/components/AvatarPickerGrid';
import { PhotoGrid } from '@/features/photos/components/PhotoGrid';
import { PhotoVisibilityToggles } from '@/features/photos/components/PhotoVisibilityToggles';
import { useEnsureMainPhoto } from '@/features/photos/useEnsureMainPhoto';
import { usePhotoUploader } from '@/features/photos/usePhotoUploader';
import { SexSaveStatus } from '../components/SexSaveStatus';
import { useEnsureSexSaved } from '../hooks/useEnsureSexSaved';
import { useOnboardingDraft } from '../hooks/useOnboardingDraft';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Page28PhotosScreen'>;

/**
 * Onboarding page 28: photo grid, visibility toggles and avatar choice.
 */
export function Page28PhotosScreen({ navigation }: Props): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { getDraft, advance } = useOnboardingDraft();
  const sex = getDraft().fields.sex ?? null;

  // The server picks the bucket from the stored sex, so photos and avatars
  // stay disabled until the early sex PATCH has succeeded.
  const sexSave = useEnsureSexSaved();
  const serverReady = sexSave.status === 'saved';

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
  const ready = !loading && !loadFailed;
  const avatarActive = settings?.avatar_active === true && settings.avatar_key !== null;
  const avatarKey = avatarActive ? settings.avatar_key : null;
  const hasPhotos = photos.length > 0;

  useEnsureMainPhoto(photos);

  const [avatarOpen, setAvatarOpen] = useState(false);
  const [photosRequested, setPhotosRequested] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (avatarActive) setAvatarOpen(true);
  }, [avatarActive]);

  const showPhotoBlock = !avatarActive || photosRequested;
  const showAvatarSection = serverReady && (sex === 'Male' || sex === 'Female');
  const avatarExpanded = avatarOpen || (avatarActive && !photosRequested);

  const saving = deletePhoto.isPending || setMain.isPending || updateSettings.isPending;
  const continueDisabled = uploader.pending.length > 0 || saving;
  const message = toastMessage ?? uploader.errorMessage;

  const dismissToast = useCallback((): void => {
    setToastMessage(null);
    uploader.clearError();
  }, [uploader]);

  const handleRemove = useCallback(
    (photoId: string): void => {
      deletePhoto.mutate(photoId, {
        onError: () => setToastMessage(t('onboarding.photos.deleteFailed')),
      });
    },
    [deletePhoto],
  );

  const handleSetMain = useCallback(
    (photoId: string): void => {
      setMain.mutate(photoId, {
        onError: () => setToastMessage(t('onboarding.photos.mainFailed')),
      });
    },
    [setMain],
  );

  const handleVisibilityChange = useCallback(
    (patch: PhotoSettingsPatch): void => {
      updateSettings.mutate(patch, {
        onError: () => setToastMessage(t('onboarding.photos.settingsFailed')),
      });
    },
    [updateSettings],
  );

  const applyAvatar = useCallback(
    (key: string): void => {
      updateSettings.mutate(
        { avatar_key: key, avatar_active: true },
        {
          onSuccess: () => setPhotosRequested(false),
          onError: () => setToastMessage(t('onboarding.photos.avatarFailed')),
        },
      );
    },
    [updateSettings],
  );

  const handleSelectAvatar = useCallback(
    (key: string): void => {
      if (key === avatarKey) return;
      if (!hasPhotos) {
        applyAvatar(key);
        return;
      }
      Alert.alert(
        t('onboarding.photos.avatarConfirmTitle'),
        t('onboarding.photos.avatarConfirmMessage'),
        [
          { text: t('onboarding.photos.cancel'), style: 'cancel' },
          {
            text: t('onboarding.photos.avatarConfirmAction'),
            style: 'destructive',
            onPress: () => applyAvatar(key),
          },
        ],
      );
    },
    [avatarKey, hasPhotos, applyAvatar],
  );

  const handleContinue = useCallback((): void => {
    advance(29);
    navigation.navigate('Page29PhoneScreen');
  }, [advance, navigation]);

  const handleOpenSettings = useCallback((): void => {
    void Linking.openSettings();
  }, []);

  const toggleAvatarSection = useCallback((): void => setAvatarOpen((open) => !open), []);

  return (
    <Screen paddingX="lg">
      <WizardHeader currentPage={28} onBack={() => navigation.goBack()} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <Heading variant="display.md" color="primary">
          {t('onboarding.photos.title')}
        </Heading>
        <Text variant="body.md" color="secondary">
          {t('onboarding.photos.subtitle')}
        </Text>

        <SexSaveStatus
          status={sexSave.status}
          errorMessage={sexSave.errorMessage}
          onRetry={sexSave.retry}
        />

        {uploader.permissionDenied && (
          <Button
            label={t('onboarding.photos.openSettings')}
            variant="secondary"
            onPress={handleOpenSettings}
          />
        )}

        {loadFailed && (
          <View style={styles.loadError}>
            <Text variant="body.sm" color="secondary">
              {t('onboarding.photos.loadFailed')}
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
            />
          </View>
        )}

        {loading && <ActivityIndicator color={theme.colors.accent.primary} />}

        {ready && showPhotoBlock && (
          <>
            <PhotoGrid
              photos={photos}
              pending={uploader.pending}
              sex={sex}
              addEnabled={serverReady}
              permissionDenied={uploader.permissionDenied}
              controlsDisabled={saving}
              onAdd={() => void uploader.addPhoto()}
              onRemove={handleRemove}
              onSetMain={handleSetMain}
              onRetry={(id) => void uploader.retry(id)}
              onDismissPending={uploader.dismiss}
              onExpired={galleryQuery.refetch}
            />

            {settings !== undefined && (
              <PhotoVisibilityToggles
                settings={settings}
                disabled={saving}
                onChange={handleVisibilityChange}
              />
            )}
          </>
        )}

        {ready && showAvatarSection && (
          <View style={styles.avatarSection}>
            {avatarActive && !photosRequested ? (
              <Pressable
                onPress={() => setPhotosRequested(true)}
                accessibilityRole="link"
                accessibilityLabel={t('onboarding.photos.avatarUsePhotos')}
              >
                <Text variant="label.md" color="brand">
                  {t('onboarding.photos.avatarUsePhotos')}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={toggleAvatarSection}
                accessibilityRole={hasPhotos ? 'link' : 'button'}
                accessibilityState={{ expanded: avatarExpanded }}
                accessibilityLabel={
                  hasPhotos
                    ? t('onboarding.photos.avatarUseInstead')
                    : t('onboarding.photos.avatarSectionTitle')
                }
                style={styles.avatarHeader}
              >
                <Text variant={hasPhotos ? 'label.md' : 'body.md'} color={hasPhotos ? 'brand' : 'primary'}>
                  {hasPhotos
                    ? t('onboarding.photos.avatarUseInstead')
                    : t('onboarding.photos.avatarSectionTitle')}
                </Text>
                {!hasPhotos &&
                  (avatarExpanded ? (
                    <ChevronUp size={20} color={theme.colors.text.secondary} />
                  ) : (
                    <ChevronDown size={20} color={theme.colors.text.secondary} />
                  ))}
              </Pressable>
            )}

            {avatarExpanded && (sex === 'Male' || sex === 'Female') && (
              <AvatarPickerGrid
                sex={sex}
                selectedKey={avatarKey}
                disabled={saving || uploader.pending.length > 0}
                onSelect={handleSelectAvatar}
              />
            )}
          </View>
        )}

        {ready && !hasPhotos && !avatarActive && uploader.pending.length === 0 && (
          <Text variant="body.sm" color="tertiary" align="center">
            {t('onboarding.photos.noneHint')}
          </Text>
        )}
      </ScrollView>

      <WizardFooter
        onContinue={handleContinue}
        disabled={continueDisabled}
        continueLabel={t('onboarding.photos.continueLabel')}
      />

      <Toast
        visible={message !== null}
        message={message ?? ''}
        tone="error"
        duration={4000}
        onDismiss={dismissToast}
      />
    </Screen>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    content: {
      gap: theme.spacing.lg,
      paddingBottom: theme.spacing.lg,
    },
    loadError: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    avatarSection: {
      gap: theme.spacing.md,
    },
    avatarHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
  });
}
