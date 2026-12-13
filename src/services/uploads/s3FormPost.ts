/**
 * Presigned multipart POST to S3, shared by the gallery and identity-document
 * uploads.
 *
 * The form fields go first, in the order the backend gave them, and the file
 * is the last part. `fetch` cannot report upload progress, so callers show an
 * indeterminate state while this runs.
 *
 * @module services/uploads/s3FormPost
 */

/** The presigned form returned by the backend. */
export interface S3UploadForm {
  readonly url: string;
  readonly fields: Readonly<Record<string, string>>;
}

/** The local file to send as the last part of the form. */
export interface S3FormFile {
  readonly uri: string;
  readonly name: string;
  readonly type: string;
}

/** Why the POST failed: no response at all, S3 said 413, or any other refusal. */
export type S3PostFailure = 'network' | 'too_large' | 'rejected';

/** Thrown by {@link postFileToS3}; callers map it to their own error type. */
export class S3PostError extends Error {
  readonly failure: S3PostFailure;
  readonly cause: unknown;

  constructor(failure: S3PostFailure, message: string, cause?: unknown) {
    super(message);
    this.name = 'S3PostError';
    this.failure = failure;
    this.cause = cause;
  }
}

/**
 * Sends `file` to S3 with the presigned `form`.
 *
 * @throws {S3PostError} `network` when `fetch` rejects, `too_large` on HTTP
 *   413, `rejected` on any other non-2xx answer.
 */
export async function postFileToS3(form: S3UploadForm, file: S3FormFile): Promise<void> {
  const body = new FormData();
  for (const [name, value] of Object.entries(form.fields)) {
    body.append(name, value);
  }
  // React Native's file descriptor; expo's fetch reads the file from `uri`.
  body.append('file', file as unknown as Blob);

  let response: Response;
  try {
    response = await fetch(form.url, { method: 'POST', body });
  } catch (err) {
    throw new S3PostError('network', 'Network error during S3 upload.', err);
  }
  if (!response.ok) {
    throw new S3PostError(
      response.status === 413 ? 'too_large' : 'rejected',
      `S3 upload failed with HTTP ${response.status}.`,
    );
  }
}
