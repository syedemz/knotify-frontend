/**
 * Gallery upload — presigned multipart POST, `complete`, then status polling.
 *
 * Flow (`api-phase-16.md`, "Photo gallery"):
 *  1. `POST /profile/gallery` — photo id and an S3 upload form.
 *  2. Multipart POST of the JPEG to S3 (form fields in the order given, the
 *     file last as `file`).
 *  3. `POST /profile/gallery/{id}/complete` — returns at once; the server
 *     makes the WebP files in the background (budget 50 s).
 *  4. Poll `GET /profile/gallery/{id}` about once a second until `ready` or
 *     `failed`, giving up after {@link POLL_GIVE_UP_MS}.
 *
 * The phone only resizes (longest side 1600 px, JPEG 0.8) before uploading;
 * the compressed WebP files are made by the server.
 *
 * @module services/uploads/galleryUpload
 */

import { galleryApi } from '@/services/api/endpoints';
import { ApiError } from '@/services/api/errors';
import type {
  GalleryFailureReason,
  GalleryPhotoStatusResponse,
} from '@/types/api/DisplayPhoto';
import { PhotoUploadError } from '@/types/PhotoUploadError';
import type { PhotoUploadErrorCode } from '@/types/PhotoUploadError';
import { convertToUploadJpeg } from './convertToJpeg';

/** How often the photo status is requested. */
export const POLL_INTERVAL_MS = 1000;

/** The app stops waiting after this long (the backend's budget is 50 s). */
export const POLL_GIVE_UP_MS = 60_000;

const UPLOAD_CONTENT_TYPE = 'image/jpeg';

/** Where an upload is, so a tile can show "processing". */
export type UploadPhase = 'uploading' | 'processing';

/** A local picture to upload. */
export interface GalleryFile {
  /** `file://` or `content://` URI of the picked image. */
  readonly uri: string;
}

const FAILURE_CODES: Readonly<Record<GalleryFailureReason, PhotoUploadErrorCode>> = {
  invalid_image: 'invalid_image',
  upload_missing: 'processing_failed',
  processing_failed: 'processing_failed',
  processing_timeout: 'processing_timeout',
};

/** Backend `{ error }` codes mapped to upload error codes. Other codes become `fallback`. */
const API_ERROR_CODES: Readonly<Record<string, PhotoUploadErrorCode>> = {
  photo_limit_reached: 'photo_limit_reached',
  sex_not_configured: 'sex_not_configured',
  processing_unavailable: 'processing_failed',
};

function mapApiError(err: unknown, fallback: PhotoUploadErrorCode): PhotoUploadError {
  if (err instanceof ApiError) {
    const code = API_ERROR_CODES[err.code] ?? API_ERROR_CODES[err.message] ?? fallback;
    return new PhotoUploadError(code, `Gallery request failed: ${err.message}`, err);
  }
  return new PhotoUploadError(fallback, 'Gallery request failed with an unexpected error.', err);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postToS3(
  upload: { readonly url: string; readonly fields: Readonly<Record<string, string>> },
  jpegUri: string,
): Promise<void> {
  const form = new FormData();
  for (const [name, value] of Object.entries(upload.fields)) {
    form.append(name, value);
  }
  // React Native's file descriptor; expo's fetch reads the file from `uri`.
  form.append('file', {
    uri: jpegUri,
    name: 'photo.jpg',
    type: UPLOAD_CONTENT_TYPE,
  } as unknown as Blob);

  let response: Response;
  try {
    response = await fetch(upload.url, { method: 'POST', body: form });
  } catch (err) {
    throw new PhotoUploadError('s3_put_failed', 'Network error during S3 upload.', err);
  }
  if (!response.ok) {
    throw new PhotoUploadError(
      response.status === 413 ? 'file_too_large' : 's3_put_failed',
      `S3 upload failed with HTTP ${response.status}.`,
    );
  }
}

function settle(result: GalleryPhotoStatusResponse): string | null {
  if (result.status === 'ready' && result.photo !== undefined) {
    return result.photo.photoId;
  }
  if (result.status === 'failed') {
    const code = result.error === undefined ? 'processing_failed' : FAILURE_CODES[result.error];
    throw new PhotoUploadError(code, `Photo processing failed: ${result.error ?? 'unknown'}.`);
  }
  return null;
}

async function pollUntilSettled(photoId: string, firstAnswer: GalleryPhotoStatusResponse): Promise<string> {
  const settledAtOnce = settle(firstAnswer);
  if (settledAtOnce !== null) return settledAtOnce;

  const startedAt = Date.now();
  while (Date.now() - startedAt < POLL_GIVE_UP_MS) {
    await wait(POLL_INTERVAL_MS);
    let status: GalleryPhotoStatusResponse;
    try {
      status = await galleryApi.getStatus(photoId);
    } catch (err) {
      throw mapApiError(err, 'processing_failed');
    }
    const id = settle(status);
    if (id !== null) return id;
  }
  throw new PhotoUploadError('processing_timeout', 'Gave up waiting for photo processing.');
}

/**
 * Uploads one picture to the gallery and waits until the server has
 * processed it.
 *
 * @param file    - The picked image (any format the device can decode).
 * @param onPhase - Called with `'uploading'` first and `'processing'` once the
 *   bytes are on S3 and the server is working.
 * @returns The new photo's id.
 * @throws {PhotoUploadError} `image_conversion_failed`, `photo_limit_reached`,
 *   `sex_not_configured`, `presign_failed`, `s3_put_failed`, `file_too_large`,
 *   `invalid_image`, `processing_failed` or `processing_timeout`.
 */
export async function uploadGalleryPhoto(
  file: GalleryFile,
  onPhase?: (phase: UploadPhase) => void,
): Promise<string> {
  onPhase?.('uploading');

  let jpegUri: string;
  try {
    jpegUri = await convertToUploadJpeg(file.uri);
  } catch (err) {
    throw new PhotoUploadError(
      'image_conversion_failed',
      'Failed to convert the image to JPEG before upload.',
      err,
    );
  }

  let slot: Awaited<ReturnType<typeof galleryApi.createSlot>>;
  try {
    slot = await galleryApi.createSlot();
  } catch (err) {
    throw mapApiError(err, 'presign_failed');
  }

  await postToS3(slot.upload, jpegUri);

  onPhase?.('processing');
  let completed: GalleryPhotoStatusResponse;
  try {
    completed = await galleryApi.complete(slot.photoId);
  } catch (err) {
    throw mapApiError(err, 'processing_failed');
  }
  return pollUntilSettled(slot.photoId, completed);
}
