/**
 * Photo-upload service — presign + byte-read + S3 PUT pipeline.
 *
 * This module is the sole place in the codebase that knows how to upload a
 * user photo to S3. It orchestrates three steps:
 *  1. Backend presign POST — obtains a time-limited PUT URL and object key.
 *  2. Blob read — reads the local `file.uri` as a `Blob` using RN's `fetch`.
 *  3. S3 PUT — uploads the bytes directly to S3 (NOT through the backend HTTP
 *     client, because S3 does not accept knotify JWTs).
 *
 * Every image is first re-encoded to JPEG (see {@link convertToUploadJpeg}),
 * so the presign body and the S3 PUT always declare `image/jpeg`, which is the
 * only content type the backend accepts.
 *
 * On any failure the service throws a typed {@link PhotoUploadError} so callers
 * can branch on the error code without string-matching.
 *
 * @module services/uploads/photoUpload
 */

import { photoPresignApi } from '@/services/api/endpoints';
import { ApiError } from '@/services/api/errors';
import { convertToUploadJpeg } from './convertToJpeg';
import { uploadGalleryPhoto, type UploadPhase } from './galleryUpload';
import { PhotoUploadError } from '@/types/PhotoUploadError';

/** The only content type the backend presign and S3 bucket policy accept. */
const UPLOAD_CONTENT_TYPE = 'image/jpeg';

/**
 * The file descriptor passed to {@link uploadPhoto}.
 *
 * The source may be any image format the device can decode; it is converted to
 * JPEG before upload.
 */
export interface PhotoFile {
  /** `file://` or `content://` URI pointing to the local file. */
  uri: string;
  /** Original filename; its extension is replaced with `.jpg` for the upload. */
  fileName: string;
}

/**
 * Presign error mapping. The backend reports `{"error":"..."}` bodies, which
 * the HTTP client surfaces as the `ApiError` message (code `UNKNOWN`), and
 * `{"code":"..."}` bodies as the `ApiError` code; accept either.
 */
function mapPresignError(err: unknown): PhotoUploadError {
  if (err instanceof ApiError) {
    const identifiers = [err.code, err.message];
    if (identifiers.includes('sex_not_configured')) {
      return new PhotoUploadError(
        'sex_not_configured',
        'Presign rejected: sex is not saved on the profile yet.',
        err,
      );
    }
    if (identifiers.includes('document_required')) {
      return new PhotoUploadError(
        'document_required',
        'Presign rejected: the identity document has not been uploaded yet.',
        err,
      );
    }
    return new PhotoUploadError('presign_failed', `Presign request failed: ${err.message}`, err);
  }
  return new PhotoUploadError('presign_failed', 'Presign request failed with an unexpected error.', err);
}

/** Replaces (or appends) the file extension with `.jpg`. */
function toJpegFileName(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
  return `${stem}.jpg`;
}

/**
 * Discriminates between a registration selfie and a profile gallery image.
 *
 * - `'selfie'`         → `POST /v1/profile/selfie`  → `Selfie/` S3 prefix (presigned PUT).
 * - `'profile_image'`  → `POST /v1/profile/gallery` → presigned POST, then processing
 *   (see {@link uploadGalleryPhoto}).
 */
export type PhotoKind = 'selfie' | 'profile_image';

/**
 * Uploads a photo file to S3 via the backend presign pipeline.
 *
 * Steps:
 * 0. Convert the image to a size-capped JPEG.
 * 1. POST to the backend presign endpoint for the given `kind` to obtain
 *    `{ uploadUrl, objectKey, expiresAt }`.
 * 2. Read `file.uri` as a `Blob` using RN's global `fetch`.
 * 3. PUT the bytes to `uploadUrl` with the required S3 headers.
 * 4. Return `objectKey` on success.
 *
 * For `'profile_image'` the gallery flow runs instead of steps 1-4 and the
 * returned value is the new photo's id (the server already holds the photo;
 * nothing has to be sent in a profile PATCH).
 *
 * @param file    - The local file descriptor (uri, fileName).
 * @param kind    - Whether this is a `'selfie'` or a `'profile_image'`.
 * @param onPhase - Called with `'uploading'`, then `'processing'` while the
 *   server works on a gallery photo. Never called for a selfie.
 * @returns The S3 object key of a selfie, or the photo id of a gallery photo.
 * @throws {PhotoUploadError} When any step of the pipeline fails:
 *   - `'image_conversion_failed'` — the image could not be decoded/re-encoded.
 *   - `'sex_not_configured'` — presign 400: the backend has no sex for the user.
 *   - `'document_required'` — selfie presign 409: no identity document uploaded yet.
 *   - `'presign_failed'` — backend presign POST returned non-2xx.
 *   - `'file_too_large'` — S3 returned HTTP 413.
 *   - `'s3_put_failed'`  — S3 returned any other non-2xx, or a network error
 *                          occurred during the PUT.
 */
export async function uploadPhoto(
  file: PhotoFile,
  kind: PhotoKind,
  onPhase?: (phase: UploadPhase) => void,
): Promise<string> {
  if (kind === 'profile_image') {
    return uploadGalleryPhoto(file, onPhase);
  }

  // ── Step 0: Convert to JPEG ──────────────────────────────────────────────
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

  // ── Step 1: Backend presign ──────────────────────────────────────────────
  let uploadUrl: string;
  let objectKey: string;

  try {
    const presignBody = {
      contentType: UPLOAD_CONTENT_TYPE,
      fileName: toJpegFileName(file.fileName),
    };
    const presignResponse = await photoPresignApi.presignSelfie(presignBody);

    uploadUrl = presignResponse.uploadUrl;
    objectKey = presignResponse.objectKey;
  } catch (err) {
    throw mapPresignError(err);
  }

  // ── Step 2: Read local file as raw bytes ─────────────────────────────────
  // Read the converted JPEG as an ArrayBuffer and send it as a Uint8Array.
  // Do NOT send a Blob: Expo's WinterCG fetch (the global `fetch` in SDK 56)
  // overrides the request Content-Type with `blob.type`, and a Blob read from
  // a local file:// response has an empty type. That breaks the presigned
  // URL's signed `Content-Type: image/jpeg` header and S3 replies 403
  // SignatureDoesNotMatch. A typed-array body keeps our explicit header.
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    const localResponse = await fetch(jpegUri);
    bytes = new Uint8Array(await localResponse.arrayBuffer());
  } catch (err) {
    throw new PhotoUploadError(
      's3_put_failed',
      'Failed to read the local file before upload.',
      err,
    );
  }

  // ── Step 3: S3 PUT ───────────────────────────────────────────────────────
  // The presigned URL already carries the S3 credentials. The only headers
  // required are Content-Type (must match what was used during presign) and
  // the SSE header required by the bucket policy.
  let s3Response: Response;
  try {
    s3Response = await fetch(uploadUrl, {
      method: 'PUT',
      body: bytes,
      headers: {
        'Content-Type': UPLOAD_CONTENT_TYPE,
        // Server-side encryption required by the knotify S3 bucket policy.
        'x-amz-server-side-encryption': 'AES256',
      },
    });
  } catch (err) {
    throw new PhotoUploadError(
      's3_put_failed',
      'Network error during S3 PUT upload.',
      err,
    );
  }

  if (!s3Response.ok) {
    const errorCode: PhotoUploadError['code'] =
      s3Response.status === 413 ? 'file_too_large' : 's3_put_failed';
    const detail = await s3Response.text().catch(() => '');
    throw new PhotoUploadError(
      errorCode,
      `S3 PUT failed with HTTP ${s3Response.status}.${detail ? ` ${detail.slice(0, 300)}` : ''}`,
    );
  }

  return objectKey;
}
