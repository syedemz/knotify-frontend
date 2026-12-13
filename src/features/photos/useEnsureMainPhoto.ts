/**
 * Keeps exactly one main photo while the gallery has photos.
 *
 * The server promotes the next photo when the main one is deleted; this is the
 * safety net for a gallery that arrives without a main photo (for example the
 * very first upload), so the "Main profile photo" checkbox is never missing.
 *
 * @module features/photos/useEnsureMainPhoto
 */

import { useEffect, useRef } from 'react';

import type { OwnGalleryPhoto } from '@/types/api/DisplayPhoto';
import { useSetMainPhotoMutation } from './api';

/**
 * Makes the first photo main when the list has photos but none is main.
 * Tries each photo id once, so a failing request cannot loop.
 */
export function useEnsureMainPhoto(photos: readonly OwnGalleryPhoto[]): void {
  const { mutate } = useSetMainPhotoMutation();
  const attempted = useRef<string | null>(null);
  const first = photos[0];
  const needsMain = first !== undefined && !photos.some((photo) => photo.isMain);

  useEffect(() => {
    if (!needsMain || first === undefined || attempted.current === first.photoId) return;
    attempted.current = first.photoId;
    mutate(first.photoId);
  }, [needsMain, first, mutate]);
}
