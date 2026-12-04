/**
 * Photo-upload service — presign + blob-read + S3 PUT pipeline.
 *
 * This module is the sole place in the codebase that knows how to upload a
 * user photo to S3. It orchestrates three steps:
 *  1. Backend presign POST — obtains a time-limited PUT URL and object key.
 *  2. Blob read — reads the local `file.uri` as a `Blob` using RN's `fetch`.
 *  3. S3 PUT — uploads the blob directly to S3 (NOT through the backend HTTP
 *     client, because S3 does not accept knotify JWTs).
 *
 * On any failure the service throws a typed {@link PhotoUploadError} so callers
 * can branch on the error code without string-matching.
 *
 * @module services/uploads/photoUpload
 */

import { photoPresignApi } from '@/services/api/endpoints';
import { ApiError } from '@/services/api/errors';
import { PhotoUploadError } from '@/types/PhotoUploadError';

/**
 * The file descriptor passed to {@link uploadPhoto}.
 *
 * Mirrors the shape produced by `expo-image-picker` and the camera capture
 * result so callers can pass those results directly without mapping.
 */
export interface PhotoFile {
  /** `file://` or `content://` URI pointing to the local file. */
  uri: string;
  /** MIME type, e.g. `'image/jpeg'` or `'image/png'`. */
  contentType: string;
  /** Original filename, used by the backend to build the S3 key prefix. */
  fileName: string;
}

/**
 * Discriminates between a registration selfie and a profile gallery image.
 *
 * - `'selfie'`         → `POST /v1/profile/selfie`  → `Selfie/` S3 prefix.
 * - `'profile_image'`  → `POST /v1/profile/photos`  → `ProfileImages/` S3 prefix.
 */
export type PhotoKind = 'selfie' | 'profile_image';

/**
 * Uploads a photo file to S3 via the backend presign pipeline.
 *
 * Steps:
 * 1. POST to the backend presign endpoint for the given `kind` to obtain
 *    `{ uploadUrl, objectKey, expiresAt }`.
 * 2. Read `file.uri` as a `Blob` using RN's global `fetch`.
 * 3. PUT the blob to `uploadUrl` with the required S3 headers.
 * 4. Return `objectKey` on success.
 *
 * @param file       - The local file descriptor (uri, contentType, fileName).
 * @param kind       - Whether this is a `'selfie'` or a `'profile_image'`.
 * @param onProgress - Optional progress callback. Stubbed — RN `fetch` does
 *   not expose upload progress reliably. The parameter is accepted so callers
 *   can be wired up without a code change once a streaming solution is
 *   available. // TODO(progress): implement once a reliable RN upload-progress
 *   API is available (e.g. via XMLHttpRequest or a native module).
 * @returns The S3 object key — persist this in the draft profile.
 * @throws {PhotoUploadError} When any step of the pipeline fails:
 *   - `'presign_failed'` — backend presign POST returned non-2xx.
 *   - `'file_too_large'` — S3 returned HTTP 413.
 *   - `'s3_put_failed'`  — S3 returned any other non-2xx, or a network error
 *                          occurred during the PUT.
 */
export async function uploadPhoto(
  file: PhotoFile,
  kind: PhotoKind,
  // TODO(progress): wire up once RN exposes upload progress reliably.
  onProgress?: (fraction: number) => void,
): Promise<string> {
  // Suppress unused-variable lint warning for the stubbed parameter.
  void onProgress;

  // ── Step 1: Backend presign ──────────────────────────────────────────────
  let uploadUrl: string;
  let objectKey: string;

  try {
    const presignBody = { contentType: file.contentType, fileName: file.fileName };
    const presignResponse =
      kind === 'selfie'
        ? await photoPresignApi.presignSelfie(presignBody)
        : await photoPresignApi.presignPhoto(presignBody);

    uploadUrl = presignResponse.uploadUrl;
    objectKey = presignResponse.objectKey;
  } catch (err) {
    throw new PhotoUploadError(
      'presign_failed',
      err instanceof ApiError
        ? `Presign request failed: ${err.message}`
        : 'Presign request failed with an unexpected error.',
      err,
    );
  }

  // ── Step 2: Read local file as a Blob ────────────────────────────────────
  // RN's `fetch` supports `file://` and `content://` URIs and returns the file
  // as a Blob when `.blob()` is called on the response.
  let blob: Blob;
  try {
    const localResponse = await fetch(file.uri);
    blob = await localResponse.blob();
  } catch (err) {
    throw new PhotoUploadError(
      's3_put_failed',
      'Failed to read the local file as a Blob before upload.',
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
      body: blob,
      headers: {
        'Content-Type': file.contentType,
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
    throw new PhotoUploadError(
      errorCode,
      `S3 PUT failed with HTTP ${s3Response.status}.`,
    );
  }

  return objectKey;
}
