/**
 * Photo shapes returned by the backend (phase 16, `api-phase-16.md`).
 *
 * The server decides what each viewer may see. The client never chooses a
 * tier and never decides whether a picture is clear: it renders what it is
 * given, through `UserPhoto`.
 *
 * @module types/api/DisplayPhoto
 */

/** Which file sizes a photo offers. `full` exists only on clear photos. */
export interface DisplayPhotoUrls {
  readonly thumb: string;
  readonly card: string;
  readonly full?: string;
}

/** A built-in avatar picked by the owner (`male1`..`male17`, `female1`..`female12`). */
export interface AvatarDisplayPhoto {
  readonly kind: 'avatar';
  readonly avatar_key: string;
}

/** A signed-URL photo, blurred or clear as decided by the server. */
export interface PhotoDisplayPhoto {
  readonly kind: 'photo';
  readonly photo_id: string;
  readonly blurred: boolean;
  readonly urls: DisplayPhotoUrls;
  /** ISO-8601 UTC. Signed URLs stop working at this time. */
  readonly expires_at: string;
}

/** The app shows `Male1` (men) or `Female3` (women). */
export interface DefaultDisplayPhoto {
  readonly kind: 'default';
}

/** The `display_photo` object carried by every profile-like response row. */
export type DisplayPhoto =
  | AvatarDisplayPhoto
  | PhotoDisplayPhoto
  | DefaultDisplayPhoto;

/** One entry of `gallery` (friend and self tiers only). */
export interface GalleryEntry extends PhotoDisplayPhoto {
  readonly is_main: boolean;
}

/** Which of the three file sizes a surface asks for. */
export type PhotoSize = 'thumb' | 'card' | 'full';

/** Own photo-privacy state: `GET`/`PATCH /v1/profile/photo-settings`. */
export interface PhotoSettings {
  readonly public_photos_visible: boolean;
  readonly friends_photos_visible: boolean;
  readonly avatar_key: string | null;
  readonly avatar_active: boolean;
}

/** Body of `PATCH /v1/profile/photo-settings`: any of the four fields, at least one. */
export type PhotoSettingsPatch = Partial<PhotoSettings>;

/** Always clear signed URLs, returned to the owner only. */
export interface OwnGalleryPhoto {
  readonly photoId: string;
  readonly isMain: boolean;
  readonly createdAt: string;
  readonly urls: {
    readonly thumb: string;
    readonly card: string;
    readonly full: string;
  };
}

/** Processing state of one uploaded photo. */
export type GalleryPhotoStatus = 'pending' | 'processing' | 'ready' | 'failed';

/** Why processing failed. */
export type GalleryFailureReason =
  | 'invalid_image'
  | 'upload_missing'
  | 'processing_timeout'
  | 'processing_failed';

/** `POST /v1/profile/gallery` response (201). */
export interface GalleryUploadSlot {
  readonly photoId: string;
  readonly upload: {
    readonly url: string;
    readonly fields: Readonly<Record<string, string>>;
  };
  readonly maxBytes: number;
  readonly expiresAt: string;
}

/** `POST .../complete` and `GET /v1/profile/gallery/{photoId}` response. */
export interface GalleryPhotoStatusResponse {
  readonly status: GalleryPhotoStatus;
  readonly error?: GalleryFailureReason;
  readonly photo?: OwnGalleryPhoto;
}

/** `PUT`/`DELETE /v1/friends/{userId}/photo-access` response. */
export interface PhotoAccessResponse {
  readonly user_id: string;
  readonly photos_shared_by_me: boolean;
}
