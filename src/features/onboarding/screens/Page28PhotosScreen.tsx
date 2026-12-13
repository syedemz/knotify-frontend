/**
 * Page 28 — Profile photos with S3 upload integration.
 *
 * Renders a 6-tile flex-wrap grid. Each tile is a `PhotoTile` component that
 * is overlaid with upload-state chrome (spinner, retry button) managed via
 * per-tile `TileState`.
 *
 * Per-tile state machine:
 * - `empty`     — no image selected; tap opens picker.
 * - `uploading` — image picked; upload in-flight; tile shows spinner overlay.
 * - `uploaded`  — upload succeeded; `objectKey` persisted in draft.
 * - `failed`    — upload failed; tile shows the local image + retry button;
 *                 errorCode drives a toast message.
 *
 * Continue gate: disabled while ANY tile is `uploading` or `failed`.
 *
 * Draft integration:
 * - On upload success  → push `objectKey` into `draft.profile_image_keys`.
 * - On tile removal    → splice the `objectKey` from `draft.profile_image_keys`.
 * - `photoPreviewUris` is kept in sync for display (unchanged behaviour).
 * - No S3 delete call on removal — orphaned keys are GC'd by lifecycle rule F1.4.
 *
 * @module features/onboarding/screens/Page28PhotosScreen
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { Button, Heading, Screen, Text, Toast, WizardFooter, WizardHeader } from '@/components';
import { t } from '@/labels';
import { requestMediaLibraryPermission } from '@/services/permissions';
import { uploadPhoto } from '@/services/uploads/photoUpload';
import { PhotoUploadError } from '@/types/PhotoUploadError';
import type { PhotoUploadErrorCode } from '@/types/PhotoUploadError';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import { useOnboardingDraft } from '../hooks/useOnboardingDraft';
import { PhotoTile } from '../components/PhotoTile';
import { SexSaveStatus } from '../components/SexSaveStatus';
import { useEnsureSexSaved } from '../hooks/useEnsureSexSaved';
import type { OnboardingStackParamList } from '@/navigation/types';

// ── Constants ─────────────────────────────────────────────────────────────────

/** Total number of photo tiles to render in the grid. */
const TILE_COUNT = 6;

/** Size of each tile in logical pixels. 3 tiles per row on standard widths. */
const TILE_SIZE = 108;

/** Image picker options per AC. */
const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: 'images' as ImagePicker.MediaType,
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.8,
};

// ── Types ─────────────────────────────────────────────────────────────────────

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Page28PhotosScreen'>;

/**
 * Per-tile upload state discriminated union.
 *
 * - `empty`     — no image selected.
 * - `uploading` — image picked and upload is in-flight; `processing` is `true`
 *   once the bytes are with the server and it is making the final files.
 * - `uploaded`  — upload succeeded; `objectKey` is the S3 key.
 * - `failed`    — upload failed; `errorCode` identifies the failure mode.
 */
export type TileState =
  | { kind: 'empty' }
  | { kind: 'uploading'; localUri: string; processing: boolean }
  | { kind: 'uploaded'; localUri: string; objectKey: string }
  | { kind: 'failed'; localUri: string; errorCode: PhotoUploadErrorCode };

/** Initial value for every tile slot. */
const EMPTY_TILE: TileState = { kind: 'empty' };

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Maps a `PhotoUploadErrorCode` to a user-facing toast message string.
 *
 * @param code - The upload error code from `PhotoUploadError`.
 * @returns The localised error message.
 */
function uploadErrorLabel(code: PhotoUploadErrorCode): string {
  switch (code) {
    case 'presign_failed':
      return t('onboarding.photos.uploadError_presign_failed');
    case 's3_put_failed':
      return t('onboarding.photos.uploadError_s3_put_failed');
    case 'file_too_large':
      return t('onboarding.photos.uploadError_file_too_large');
    case 'sex_not_configured':
      return t('onboarding.photos.uploadError_sex_not_configured');
    case 'image_conversion_failed':
      return t('onboarding.photos.uploadError_image_conversion_failed');
    case 'invalid_image':
      return t('onboarding.photos.uploadError_invalid_image');
    case 'photo_limit_reached':
      return t('onboarding.photos.uploadError_photo_limit_reached');
    case 'processing_failed':
      return t('onboarding.photos.uploadError_processing_failed');
    case 'processing_timeout':
      return t('onboarding.photos.uploadError_processing_timeout');
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Onboarding page 28: photo grid (6 tiles) with S3 upload integration.
 *
 * Photos are uploaded immediately on pick. The Continue button is gated until
 * every picked tile is in the `uploaded` state (or `empty`).
 */
export function Page28PhotosScreen({ navigation }: Props): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { getDraft, advance, setPhotoPreviewUris, setProfileImageKeys } = useOnboardingDraft();

  // The presign picks the S3 bucket from the sex stored on the backend, so the
  // pickers stay disabled until the early sex PATCH has succeeded.
  const sexSave = useEnsureSexSaved();
  const uploadsAllowed = sexSave.status === 'saved';

  // ── Local state ──────────────────────────────────────────────────────────────

  /**
   * Per-tile upload state. Array is always exactly `TILE_COUNT` elements.
   * Index maps to tile position (0-based).
   */
  const [tiles, setTiles] = useState<TileState[]>(
    () => Array.from({ length: TILE_COUNT }, () => EMPTY_TILE),
  );

  /**
   * Whether media library permission has been explicitly denied.
   */
  const [permissionDenied, setPermissionDenied] = useState(false);

  /**
   * Toast state: an error message to show, or null when no toast is active.
   */
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // ── Mount-time rehydration ───────────────────────────────────────────────────

  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const draft = getDraft();

    // Rehydrate from draft: map each stored objectKey back to an `uploaded`
    // tile (using the objectKey as a placeholder URI since the real local URI
    // is not persisted across sessions).
    const keys = draft.profile_image_keys;
    if (keys.length > 0) {
      setTiles((prev) => {
        const next = [...prev];
        keys.forEach((objectKey, i) => {
          if (i < TILE_COUNT) {
            // Use objectKey as a stable display URI for rehydrated tiles.
            next[i] = { kind: 'uploaded', localUri: objectKey, objectKey };
          }
        });
        return next;
      });
    } else if (draft.photoPreviewUris.length > 0) {
      // Legacy: draft has local URIs but no object keys (pre-upload era).
      // Treat these as `failed` to force re-upload on this session.
      setTiles((prev) => {
        const next = [...prev];
        draft.photoPreviewUris.forEach((uri, i) => {
          if (i < TILE_COUNT) {
            next[i] = { kind: 'failed', localUri: uri, errorCode: 's3_put_failed' };
          }
        });
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Draft sync helper ────────────────────────────────────────────────────────

  /**
   * Syncs `tiles` to both draft fields:
   * - `photoPreviewUris` — all non-empty localUris (for display).
   * - `profile_image_keys` — only objectKeys from `uploaded` tiles.
   *
   * Called after every tiles mutation.
   *
   * @param nextTiles - The updated tile state array.
   */
  const syncDraft = useCallback(
    (nextTiles: TileState[]): void => {
      const uris = nextTiles
        .filter((t): t is Extract<TileState, { localUri: string }> => t.kind !== 'empty')
        .map((t) => t.localUri);

      const keys = nextTiles
        .filter((t): t is Extract<TileState, { objectKey: string }> => t.kind === 'uploaded')
        .map((t) => t.objectKey);

      setPhotoPreviewUris(uris);
      setProfileImageKeys(keys);
    },
    [setPhotoPreviewUris, setProfileImageKeys],
  );

  /**
   * Set inside `setTiles` updaters when the draft must be re-synced. Updaters
   * run during render, so they must not update the OnboardingDraftProvider
   * themselves (React: "Cannot update a component while rendering a different
   * component"). The effect below performs the sync after the commit instead.
   */
  const draftSyncPendingRef = useRef(false);

  useEffect(() => {
    if (!draftSyncPendingRef.current) return;
    draftSyncPendingRef.current = false;
    syncDraft(tiles);
  }, [tiles, syncDraft]);

  // ── Picker logic ─────────────────────────────────────────────────────────────

  /**
   * Opens the image picker and returns the selected asset, or `null` on cancel.
   */
  const openPicker = useCallback(async (): Promise<ImagePicker.ImagePickerAsset | null> => {
    const result = await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
    if (result.canceled) {
      return null;
    }
    return result.assets[0] ?? null;
  }, []);

  // ── Upload logic ─────────────────────────────────────────────────────────────

  /**
   * Initiates an upload for the asset at `tileIndex`.
   * Sets tile to `uploading`, then `uploaded` or `failed` on completion.
   *
   * @param tileIndex - 0-based index of the tile to upload.
   * @param asset     - The image picker asset whose URI will be uploaded.
   */
  const startUpload = useCallback(
    async (tileIndex: number, asset: ImagePicker.ImagePickerAsset): Promise<void> => {
      const localUri = asset.uri;
      const fileName = asset.fileName ?? `photo_${Date.now()}.jpg`;

      // Transition tile to uploading.
      setTiles((prev) => {
        const next = [...prev];
        next[tileIndex] = { kind: 'uploading', localUri, processing: false };
        return next;
      });

      try {
        // The gallery flow returns the photo id; F2.4 rebuilds this page on it.
        const objectKey = await uploadPhoto({ uri: localUri, fileName }, 'profile_image', (phase) => {
          if (phase !== 'processing') return;
          setTiles((prev) => {
            const next = [...prev];
            next[tileIndex] = { kind: 'uploading', localUri, processing: true };
            return next;
          });
        });

        setTiles((prev) => {
          const next = [...prev];
          next[tileIndex] = { kind: 'uploaded', localUri, objectKey };
          draftSyncPendingRef.current = true;
          return next;
        });
      } catch (err) {
        const errorCode: PhotoUploadErrorCode =
          err instanceof PhotoUploadError ? err.code : 's3_put_failed';

        setTiles((prev) => {
          const next = [...prev];
          next[tileIndex] = { kind: 'failed', localUri, errorCode };
          draftSyncPendingRef.current = true;
          return next;
        });

        setToastMessage(uploadErrorLabel(errorCode));
      }
    },
    [],
  );

  // ── Tile press handlers ───────────────────────────────────────────────────────

  /**
   * Handles a press on a tile body (empty or filled/uploaded).
   *
   * For an **empty** tile: requests permission, opens picker, starts upload.
   * For a **filled** (`uploaded`) tile: opens picker, replaces the existing
   * entry and starts a new upload. The old `objectKey` is removed immediately
   * (the tile transitions through `uploading` before writing a new key).
   *
   * @param index - 0-based tile index.
   */
  const handleTilePress = useCallback(
    async (index: number): Promise<void> => {
      const tile = tiles[index];
      if (tile === undefined) return;
      if (!uploadsAllowed) return;

      // Prevent interaction while uploading.
      if (tile.kind === 'uploading') return;

      const isFilled = tile.kind === 'uploaded';

      if (!isFilled) {
        const status = await requestMediaLibraryPermission();
        if (status === 'denied') {
          setPermissionDenied(true);
          return;
        }
        if (status !== 'granted') {
          return;
        }
      }

      const asset = await openPicker();
      if (asset === null) {
        return;
      }

      await startUpload(index, asset);
    },
    [tiles, uploadsAllowed, openPicker, startUpload],
  );

  /**
   * Handles a tap on the "×" remove badge.
   *
   * Splices the tile back to `empty` and removes the `objectKey` from the draft.
   * No S3 delete — orphaned objects are GC'd by the lifecycle rule in backend F1.4.
   *
   * @param index - 0-based tile index to remove.
   */
  const handleRemove = useCallback(
    (index: number): void => {
      setTiles((prev) => {
        const next = [...prev];
        next[index] = EMPTY_TILE;
        // Compact: shift all subsequent non-empty tiles up to fill the gap.
        const compacted: TileState[] = next.filter((t) => t.kind !== 'empty');
        while (compacted.length < TILE_COUNT) {
          compacted.push(EMPTY_TILE);
        }
        draftSyncPendingRef.current = true;
        return compacted;
      });
    },
    [],
  );

  /**
   * Retries the upload for a tile that is currently in the `failed` state.
   *
   * @param index - 0-based tile index to retry.
   */
  const handleRetry = useCallback(
    async (index: number): Promise<void> => {
      const tile = tiles[index];
      if (tile === undefined || tile.kind !== 'failed' || !uploadsAllowed) return;

      const localUri = tile.localUri;
      await startUpload(index, {
        uri: localUri,
        mimeType: 'image/jpeg',
        fileName: `photo_retry_${Date.now()}.jpg`,
        // ImagePickerAsset minimum shape required by startUpload.
        width: 0,
        height: 0,
        type: 'image',
        base64: null,
        exif: null,
      } as ImagePicker.ImagePickerAsset);
    },
    [tiles, uploadsAllowed, startUpload],
  );

  // ── Continue handler ─────────────────────────────────────────────────────────

  const handleContinue = useCallback((): void => {
    advance(29);
    navigation.navigate('Page29PhoneScreen');
  }, [advance, navigation]);

  /**
   * Opens OS settings for granting photo access.
   */
  const handleOpenSettings = useCallback((): void => {
    setPermissionDenied(false);
    void Linking.openSettings();
  }, []);

  // ── Derived values ───────────────────────────────────────────────────────────

  const hasAnyUploaded = tiles.some((t) => t.kind === 'uploaded');
  const hasUploading = tiles.some((t) => t.kind === 'uploading');
  const hasFailed = tiles.some((t) => t.kind === 'failed');

  /**
   * Continue button is disabled when:
   * - No images are uploaded (nothing to submit).
   * - Any tile is uploading (wait for completion).
   * - Any tile has failed (must retry or remove before proceeding).
   */
  const continueDisabled = !hasAnyUploaded || hasUploading || hasFailed;

  const continueLabel = hasAnyUploaded
    ? t('onboarding.photos.continueLabel')
    : t('onboarding.photos.addPhotosLabel');

  /**
   * Derive the URI array and per-tile states for rendering.
   */
  const tileUris = useMemo(
    (): (string | undefined)[] =>
      tiles.map((tile) =>
        tile.kind === 'empty' ? undefined : tile.localUri,
      ),
    [tiles],
  );

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <Screen paddingX="lg">
      <WizardHeader currentPage={28} onBack={() => navigation.goBack()} />

      <ScrollView showsVerticalScrollIndicator={false}>
        <Heading variant="display.md" color="primary">
          {t('onboarding.photos.title')}
        </Heading>

        <View style={styles.subtitleSpacer} />

        <Text variant="body.md" color="secondary">
          {t('onboarding.photos.subtitle')}
        </Text>

        <SexSaveStatus
          status={sexSave.status}
          errorMessage={sexSave.errorMessage}
          onRetry={sexSave.retry}
        />

        {permissionDenied && (
          <View style={styles.settingsButton}>
            <Button
              label={t('onboarding.photos.openSettings')}
              variant="secondary"
              onPress={handleOpenSettings}
            />
          </View>
        )}

        <View style={styles.grid}>
          {tiles.map((tile, index) => (
            <View key={index} style={styles.tileWrapper}>
              <PhotoTile
                uri={tileUris[index]}
                index={index + 1}
                size={TILE_SIZE}
                onPress={() => { void handleTilePress(index); }}
                onRemove={() => handleRemove(index)}
                permissionDenied={permissionDenied && tile.kind === 'empty'}
              />

              {/* Uploading overlay — spinner centered over tile */}
              {tile.kind === 'uploading' && (
                <View
                  style={styles.tileOverlay}
                  accessibilityLabel={t(
                    tile.processing
                      ? 'onboarding.photos.processingAccessibility'
                      : 'onboarding.photos.uploadingAccessibility',
                  ).replace(
                    '{{index}}',
                    String(index + 1),
                  )}
                  accessibilityRole="progressbar"
                  testID={`tile-uploading-${index}`}
                >
                  <ActivityIndicator
                    size="small"
                    color={theme.colors.text.inverse}
                  />
                  {tile.processing && (
                    <Text variant="caption" color="inverse">
                      {t('onboarding.photos.processingLabel')}
                    </Text>
                  )}
                </View>
              )}

              {/* Failed overlay — retry button centered over tile */}
              {tile.kind === 'failed' && (
                <View
                  style={styles.tileOverlay}
                  testID={`tile-failed-${index}`}
                >
                  <Button
                    label={t('onboarding.photos.retryLabel')}
                    variant="secondary"
                    size="sm"
                    fullWidth={false}
                    onPress={() => { void handleRetry(index); }}
                    accessibilityLabel={t('onboarding.photos.retryUploadAccessibility').replace(
                      '{{index}}',
                      String(index + 1),
                    )}
                    testID={`tile-retry-${index}`}
                  />
                </View>
              )}
            </View>
          ))}
        </View>
      </ScrollView>

      <WizardFooter
        onContinue={handleContinue}
        disabled={continueDisabled}
        continueLabel={continueLabel}
      />

      {/* Error toast — shown on upload failure, auto-dismisses after 4s */}
      <Toast
        visible={toastMessage !== null}
        message={toastMessage ?? ''}
        tone="error"
        duration={4000}
        onDismiss={() => setToastMessage(null)}
      />
    </Screen>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    subtitleSpacer: {
      height: theme.spacing.sm,
    },
    settingsButton: {
      marginTop: theme.spacing.md,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: theme.spacing.sm,
      marginTop: theme.spacing.xxl,
      marginBottom: theme.spacing.lg,
    },
    tileWrapper: {
      position: 'relative',
      width: TILE_SIZE,
      height: TILE_SIZE,
    },
    tileOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: theme.colors.bg.overlay,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: theme.radii.md,
    },
  });
}
