/**
 * Typed error for the photo-upload pipeline.
 *
 * Thrown by {@link uploadPhoto} when any step of the presign → S3 PUT pipeline
 * fails. The `code` discriminator lets callers branch on the failure mode
 * without string-matching the message.
 *
 * @module types/PhotoUploadError
 */

/**
 * Discriminator for the failure modes in the upload pipeline.
 *
 * - `sex_not_configured` — presign 400: the backend has no `sex` stored for the
 *                      user, so it cannot pick a bucket.
 * - `image_conversion_failed` — the local image could not be re-encoded as JPEG.
 * - `presign_failed` — the backend presign POST returned a non-2xx status.
 * - `s3_put_failed`  — the S3 PUT returned a non-2xx status (other than 413),
 *                      or a network error occurred during the PUT.
 * - `file_too_large` — S3 returned HTTP 413 (payload exceeds the bucket policy
 *                      or the presigned-URL content-length cap).
 * - `invalid_image`  — the server could not use the photo (not a usable image,
 *                      or over 40 megapixels). Choose another photo.
 * - `photo_limit_reached` — the user already has 6 photos.
 * - `processing_failed` — the server failed unexpectedly while processing
 *                      (`processing_failed`, `upload_missing`) or could not start
 *                      the job (`processing_unavailable`). Trying again may work.
 * - `document_required` — selfie presign 409: the identity document is missing, so
 *                      the user goes back to the document step.
 * - `processing_timeout` — still processing when the app gave up (60 s) or the
 *                      server reported `processing_timeout`.
 */
export type PhotoUploadErrorCode =
  | 'presign_failed'
  | 's3_put_failed'
  | 'file_too_large'
  | 'sex_not_configured'
  | 'image_conversion_failed'
  | 'invalid_image'
  | 'photo_limit_reached'
  | 'processing_failed'
  | 'processing_timeout'
  | 'document_required';

/**
 * Error thrown by the photo-upload service when any step of the presign →
 * blob-read → S3 PUT pipeline fails.
 *
 * @example
 * ```ts
 * try {
 *   const key = await uploadPhoto(file, 'selfie');
 * } catch (err) {
 *   if (err instanceof PhotoUploadError) {
 *     switch (err.code) {
 *       case 'file_too_large': showFileSizeToast(); break;
 *       case 'presign_failed': showPresignErrorToast(); break;
 *       case 's3_put_failed':  showS3ErrorToast(); break;
 *       // ...remaining codes
 *     }
 *   }
 * }
 * ```
 */
export class PhotoUploadError extends Error {
  /** Discriminator for the failure mode — allows exhaustive switch without string matching. */
  readonly code: PhotoUploadErrorCode;

  /**
   * The underlying error that caused this failure, when available.
   * May be an {@link ApiError}, a native `fetch` rejection, or a network error.
   */
  readonly cause: unknown;

  /**
   * @param code    - Which step of the upload pipeline failed.
   * @param message - Human-readable description of the failure.
   * @param cause   - The original error, if any.
   */
  constructor(code: PhotoUploadErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'PhotoUploadError';
    this.code = code;
    this.cause = cause;
  }
}
