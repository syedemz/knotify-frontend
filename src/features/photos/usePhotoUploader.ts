/**
 * Picks pictures from the library and uploads them to the own gallery.
 *
 * Holds only what the server cannot know yet: pictures that are being
 * uploaded or whose upload failed. Finished photos come from
 * `useGalleryQuery`, so a pending entry is dropped once the refreshed gallery
 * has arrived.
 *
 * @module features/photos/usePhotoUploader
 */

import { useCallback, useRef, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { useQueryClient } from '@tanstack/react-query';

import { t } from '@/labels';
import { requestMediaLibraryPermission } from '@/services/permissions';
import { PhotoUploadError } from '@/types/PhotoUploadError';
import type { PhotoUploadErrorCode } from '@/types/PhotoUploadError';
import { GALLERY_QUERY_KEY, useUploadPhotoMutation } from './api';

/** Picker options: square crop, light compression before the app resizes it. */
const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: 'images' as ImagePicker.MediaType,
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.8,
};

/** One picture that is not a finished gallery photo yet. */
export interface PendingPhoto {
  /** Local id, stable while the entry lives. */
  readonly id: string;
  /** Local `file://` or `content://` URI shown while uploading. */
  readonly uri: string;
  /** `processing` means the bytes are with the server, which makes the final files. */
  readonly status: 'uploading' | 'processing' | 'failed';
}

/** Label for an upload error code. */
export function uploadErrorLabel(code: PhotoUploadErrorCode): string {
  switch (code) {
    case 'presign_failed':
    case 'document_required':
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

/** What {@link usePhotoUploader} gives a screen. */
export interface PhotoUploader {
  /** Uploads in progress and failed uploads, oldest first. */
  readonly pending: readonly PendingPhoto[];
  /** True once the user refused access to the library. */
  readonly permissionDenied: boolean;
  /** Message for the latest failure, or `null`. */
  readonly errorMessage: string | null;
  /** Asks for access, opens the picker and uploads the chosen picture. */
  readonly addPhoto: () => Promise<void>;
  /** Uploads a failed entry again. */
  readonly retry: (id: string) => Promise<void>;
  /** Removes an entry from the list (a failed upload the user gave up on). */
  readonly dismiss: (id: string) => void;
  /** Hides the error message. */
  readonly clearError: () => void;
}

/**
 * Upload orchestration for the own gallery; see module docs.
 */
export function usePhotoUploader(): PhotoUploader {
  const queryClient = useQueryClient();
  const upload = useUploadPhotoMutation();
  const [pending, setPending] = useState<readonly PendingPhoto[]>([]);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const nextId = useRef(0);

  const setStatus = useCallback((id: string, status: PendingPhoto['status']): void => {
    setPending((prev) => prev.map((entry) => (entry.id === id ? { ...entry, status } : entry)));
  }, []);

  const start = useCallback(
    async (id: string, uri: string): Promise<void> => {
      setStatus(id, 'uploading');
      try {
        await upload.mutateAsync({
          uri,
          onPhase: (phase) => {
            if (phase === 'processing') setStatus(id, 'processing');
          },
        });
        await queryClient.invalidateQueries({ queryKey: GALLERY_QUERY_KEY });
        setPending((prev) => prev.filter((entry) => entry.id !== id));
      } catch (err) {
        const code: PhotoUploadErrorCode =
          err instanceof PhotoUploadError ? err.code : 's3_put_failed';
        setStatus(id, 'failed');
        setErrorMessage(uploadErrorLabel(code));
      }
    },
    [queryClient, setStatus, upload],
  );

  const addPhoto = useCallback(async (): Promise<void> => {
    const permission = await requestMediaLibraryPermission();
    if (permission === 'denied') {
      setPermissionDenied(true);
      return;
    }
    if (permission !== 'granted') return;
    setPermissionDenied(false);

    const result = await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset === undefined) return;

    nextId.current += 1;
    const id = `pending-${nextId.current}`;
    setPending((prev) => [...prev, { id, uri: asset.uri, status: 'uploading' }]);
    await start(id, asset.uri);
  }, [start]);

  const retry = useCallback(
    async (id: string): Promise<void> => {
      const entry = pending.find((candidate) => candidate.id === id);
      if (entry === undefined || entry.status !== 'failed') return;
      await start(id, entry.uri);
    },
    [pending, start],
  );

  const dismiss = useCallback((id: string): void => {
    setPending((prev) => prev.filter((entry) => entry.id !== id));
  }, []);

  const clearError = useCallback((): void => setErrorMessage(null), []);

  return { pending, permissionDenied, errorMessage, addPhoto, retry, dismiss, clearError };
}
