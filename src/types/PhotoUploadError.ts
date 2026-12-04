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
 * Discriminator for the three failure modes in the upload pipeline.
 *
 * - `presign_failed` — the backend presign POST returned a non-2xx status.
 * - `s3_put_failed`  — the S3 PUT returned a non-2xx status (other than 413),
 *                      or a network error occurred during the PUT.
 * - `file_too_large` — S3 returned HTTP 413 (payload exceeds the bucket policy
 *                      or the presigned-URL content-length cap).
 */
export type PhotoUploadErrorCode = 'presign_failed' | 's3_put_failed' | 'file_too_large';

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
