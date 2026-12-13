/**
 * Pure helpers that turn a server-decided photo into one concrete file.
 *
 * @module Helper/photoSource
 */

import type { DisplayPhoto, PhotoDisplayPhoto, PhotoSize } from '@/types/api/DisplayPhoto';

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

/** What a surface shows while its data has not arrived yet. */
export const DEFAULT_DISPLAY_PHOTO: DisplayPhoto = { kind: 'default' };

/**
 * Hero size: `full` when the picture is clear, `card` otherwise (a blurred
 * photo has no `full`, an avatar or default picture is a bundled image).
 */
export function heroPhotoSize(displayPhoto: DisplayPhoto): PhotoSize {
  return displayPhoto.kind === 'photo' && !displayPhoto.blurred ? 'full' : 'card';
}

/** The fields of the own profile that decide which picture the owner sees. */
export interface OwnPhotoFields {
  readonly display_photo?: DisplayPhoto;
  readonly avatar_active?: boolean;
  readonly avatar_key?: string | null;
}

/**
 * The picture for the owner's own surfaces. `GET /profile/me` always returns
 * the clear photo (SELF tier), so while the avatar is active the app shows the
 * avatar itself.
 */
export function ownDisplayPhoto(profile: OwnPhotoFields | null | undefined): DisplayPhoto {
  if (profile === null || profile === undefined) return DEFAULT_DISPLAY_PHOTO;
  if (profile.avatar_active === true && profile.avatar_key != null) {
    return { kind: 'avatar', avatar_key: profile.avatar_key };
  }
  return profile.display_photo ?? DEFAULT_DISPLAY_PHOTO;
}
