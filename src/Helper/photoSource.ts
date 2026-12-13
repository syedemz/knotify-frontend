/**
 * Pure helpers that turn a server-decided photo into one concrete file.
 *
 * @module Helper/photoSource
 */

import type {
  DisplayPhoto,
  OwnGalleryPhoto,
  PhotoDisplayPhoto,
  PhotoSize,
} from '@/types/api/DisplayPhoto';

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
 * Chooses the file for the wanted size. A blurred photo has no `full` file (and one is
 * never used even if present), so `full` falls back to `card`.
 */
export function pickPhotoFile(photo: PhotoDisplayPhoto, size: PhotoSize): PhotoFile {
  if (size === 'full' && !photo.blurred && photo.urls.full !== undefined) {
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

/**
 * True when the owner's own photo would reach other people blurred: a photo is
 * the picture shown (no active avatar) and "Show my photos to everyone" is
 * off. Friends may still see it clear through their own setting or a per-friend
 * grant, so the badge speaks of "others" in general.
 */
export function ownPhotosBlurredForOthers(
  profile: (OwnPhotoFields & { readonly public_photos_visible?: boolean }) | null | undefined,
): boolean {
  if (ownDisplayPhoto(profile).kind !== 'photo') return false;
  return profile?.public_photos_visible !== true;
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

/** An own photo has only clear signed URLs; wrap it in the shape `UserPhoto` draws. */
export function ownPhotoToDisplayPhoto(photo: OwnGalleryPhoto): PhotoDisplayPhoto {
  return {
    kind: 'photo',
    photo_id: photo.photoId,
    blurred: false,
    urls: photo.urls,
    expires_at: '',
  };
}
