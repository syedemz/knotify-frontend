/**
 * Pure helpers that turn a server-decided photo into one concrete file.
 *
 * @module Helper/photoSource
 */

import type { PhotoDisplayPhoto, PhotoSize } from '@/types/api/DisplayPhoto';

/** One file of a photo: which size was used and the signed URL to load. */
export interface PhotoFile {
  readonly size: PhotoSize;
  readonly uri: string;
}

/**
 * Image cache key: photo id + clear or blur + size. The signed URL is left
 * out on purpose, so a renewed URL does not download the picture again, and a
 * blurred picture can never be served from a clear one's entry.
 */
export function photoCacheKey(photoId: string, blurred: boolean, size: PhotoSize): string {
  return `${photoId}:${blurred ? 'blur' : 'clear'}:${size}`;
}

/**
 * Chooses the file for the wanted size. A blurred photo has no `full` file, so
 * `full` falls back to `card`.
 */
export function pickPhotoFile(photo: PhotoDisplayPhoto, size: PhotoSize): PhotoFile {
  if (size === 'full' && photo.urls.full !== undefined) {
    return { size: 'full', uri: photo.urls.full };
  }
  if (size === 'thumb') {
    return { size: 'thumb', uri: photo.urls.thumb };
  }
  return { size: 'card', uri: photo.urls.card };
}
