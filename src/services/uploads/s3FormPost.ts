/**
 * Presigned multipart POST to S3, shared by the gallery and identity-document
 * uploads.
 *
 * The form fields go first, in the order the backend gave them, and the file
 * is the last part. `fetch` cannot report upload progress, so callers show an
 * indeterminate state while this runs.
 *
 * The global `fetch` is Expo's (SDK 56 installs it), and its FormData encoder
 * only takes strings, Blobs or objects with `bytes()`. React Native's
 * `{ uri, name, type }` descriptor fails there with "Unsupported FormDataPart
 * implementation" before any request is sent, so the file goes in as an
 * `expo-file-system` `File`, which reads its bytes from the URI.
 *
 * @module services/uploads/s3FormPost
 */

import { File } from 'expo-file-system';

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
  // An expo-file-system File implements Blob (name, type, bytes()); S3 takes
  // the content type from the `Content-Type` form field, not from this part.
  body.append('file', new File(file.uri) as unknown as Blob);

  let response: Response;
  try {
    response = await fetch(form.url, { method: 'POST', body });
  } catch (err) {
    console.warn('[uploads/s3FormPost] level=WARN message="S3 upload got no response"', String(err));
    throw new S3PostError('network', 'Network error during S3 upload.', err);
  }
  if (!response.ok) {
    // S3 explains a refusal in an XML body; reading it must never mask the refusal itself.
    const detail = await Promise.resolve()
      .then(() => response.text())
      .catch(() => '');
    console.warn(
      `[uploads/s3FormPost] level=WARN message="S3 refused the upload" status=${response.status}`,
      detail.slice(0, 500),
    );
    throw new S3PostError(
      response.status === 413 ? 'too_large' : 'rejected',
      `S3 upload failed with HTTP ${response.status}.`,
    );
  }
}
