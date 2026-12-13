/**
 * Identity-document upload — check, convert, presigned POST, `complete`.
 *
 * Flow (`api-phase-16.md`, "Identity document"):
 *  1. {@link prepareDocument} checks the type and size on the phone. A photo is
 *     re-encoded as JPEG with the longest side 2400 px (so small print stays
 *     readable); a PDF is sent as it is.
 *  2. {@link uploadPreparedDocument}: `POST /profile/identity-document`
 *     (type + exact size), multipart POST of the file to S3 (file last), then
 *     `POST .../{documentId}/complete`, where the server checks the size and the
 *     first bytes.
 *  3. {@link discardDocument} deletes the temporary copies the flow left in the
 *     cache. The caller decides when: after success, or when the user gives up.
 *
 * Nothing about the document is stored beyond the upload: no path, no name, no
 * preview survives in the draft or in device storage.
 *
 * @module services/uploads/documentUpload
 */

import { identityDocumentApi } from '@/services/api/endpoints';
import { ApiError } from '@/services/api/errors';
import type { IdentityDocumentContentType } from '@/types/api/IdentityDocument';
import { convertToUploadJpeg, DOCUMENT_MAX_DIMENSION } from './convertToJpeg';
import { deleteLocalFile, localFileSize } from './localFiles';
import { postFileToS3, S3PostError } from './s3FormPost';

/** Smallest file the backend accepts (1 KB). */
export const DOCUMENT_MIN_BYTES = 1024;

/** Largest file the backend accepts (10 MB). */
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

const JPEG_TYPE: IdentityDocumentContentType = 'image/jpeg';
const PDF_TYPE: IdentityDocumentContentType = 'application/pdf';

/** What the user picked. */
export type DocumentSource =
  | { readonly kind: 'image'; readonly uri: string }
  | {
      readonly kind: 'pdf';
      readonly uri: string;
      readonly name: string;
      /** Size reported by the picker; read from the file when missing. */
      readonly sizeBytes?: number;
      /** MIME type reported by the picker. */
      readonly mimeType?: string;
    };

/** A checked file, ready to upload. */
export interface PreparedDocument {
  /** `file://` URI of the bytes that will be sent. */
  readonly uri: string;
  readonly contentType: IdentityDocumentContentType;
  readonly sizeBytes: number;
  /** Name shown to the user ("passport.pdf"; photos are "Photo of document"). */
  readonly displayName: string | null;
  /** True for a photo, so the screen can show a preview. */
  readonly isImage: boolean;
  /** Every temporary copy that {@link discardDocument} removes. */
  readonly temporaryUris: readonly string[];
}

/** Where an upload is. `fetch` cannot report byte progress, so there is no percentage. */
export type DocumentUploadPhase = 'uploading' | 'confirming';

/**
 * - `unsupported_type` — not a PDF or an image the phone can decode.
 * - `too_large` / `too_small` — outside 1 KB to 10 MB (checked on the phone, by S3 and by the server).
 * - `conversion_failed` — a photo could not be turned into a JPEG.
 * - `network` — no answer from the backend or S3.
 * - `request_failed` — the backend refused the request (not one of the cases below).
 * - `upload_failed` — S3 refused the file.
 * - `upload_missing` — the server did not find the file after the upload.
 * - `invalid_document` — the server rejected the file (size or first bytes do not match the type).
 */
export type DocumentUploadErrorCode =
  | 'unsupported_type'
  | 'too_large'
  | 'too_small'
  | 'conversion_failed'
  | 'network'
  | 'request_failed'
  | 'upload_failed'
  | 'upload_missing'
  | 'invalid_document';

/** Thrown by the identity-document upload helpers. */
export class DocumentUploadError extends Error {
  readonly code: DocumentUploadErrorCode;
  readonly cause: unknown;

  constructor(code: DocumentUploadErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'DocumentUploadError';
    this.code = code;
    this.cause = cause;
  }
}

function checkSize(sizeBytes: number): void {
  if (sizeBytes > DOCUMENT_MAX_BYTES) {
    throw new DocumentUploadError('too_large', `Document is ${sizeBytes} bytes; the limit is ${DOCUMENT_MAX_BYTES}.`);
  }
  if (sizeBytes < DOCUMENT_MIN_BYTES) {
    throw new DocumentUploadError('too_small', `Document is ${sizeBytes} bytes; the minimum is ${DOCUMENT_MIN_BYTES}.`);
  }
}

function isPdf(source: Extract<DocumentSource, { kind: 'pdf' }>): boolean {
  if (source.mimeType !== undefined) return source.mimeType === PDF_TYPE;
  return source.name.toLowerCase().endsWith('.pdf');
}

async function prepareImage(uri: string): Promise<PreparedDocument> {
  let jpegUri: string;
  try {
    jpegUri = await convertToUploadJpeg(uri, DOCUMENT_MAX_DIMENSION);
  } catch (err) {
    throw new DocumentUploadError('conversion_failed', 'Could not turn the photo into a JPEG.', err);
  }
  const sizeBytes = localFileSize(jpegUri);
  const temporaryUris = [uri, jpegUri];
  try {
    checkSize(sizeBytes);
  } catch (err) {
    temporaryUris.forEach((uri) => deleteLocalFile(uri));
    throw err;
  }
  return { uri: jpegUri, contentType: JPEG_TYPE, sizeBytes, displayName: null, isImage: true, temporaryUris };
}

/**
 * Checks what the user picked and, for a photo, converts it to JPEG.
 *
 * On failure the temporary copies are already deleted.
 *
 * @throws {DocumentUploadError} `unsupported_type`, `too_large`, `too_small`
 *   or `conversion_failed`.
 */
export async function prepareDocument(source: DocumentSource): Promise<PreparedDocument> {
  if (source.kind === 'image') return prepareImage(source.uri);

  try {
    if (!isPdf(source)) {
      throw new DocumentUploadError('unsupported_type', `Not a PDF: ${source.mimeType ?? source.name}.`);
    }
    const sizeBytes = source.sizeBytes ?? localFileSize(source.uri);
    checkSize(sizeBytes);
    return {
      uri: source.uri,
      contentType: PDF_TYPE,
      sizeBytes,
      displayName: source.name,
      isImage: false,
      temporaryUris: [source.uri],
    };
  } catch (err) {
    deleteLocalFile(source.uri);
    throw err;
  }
}

/** Backend `{ error }` codes (carried as the code or the message of an `ApiError`). */
function apiErrorCode(err: ApiError): DocumentUploadErrorCode {
  const identifiers = [err.code, err.message];
  if (identifiers.includes('invalid_document')) return 'invalid_document';
  if (identifiers.includes('upload_missing')) return 'upload_missing';
  if (identifiers.includes('invalid_size')) return 'too_large';
  if (identifiers.includes('unsupported_content_type')) return 'unsupported_type';
  return 'request_failed';
}

function mapRequestError(err: unknown): DocumentUploadError {
  if (err instanceof ApiError) {
    return new DocumentUploadError(apiErrorCode(err), `Identity document request failed: ${err.message}`, err);
  }
  return new DocumentUploadError('network', 'Identity document request did not get an answer.', err);
}

/**
 * Uploads a prepared document and waits until the server has accepted it.
 *
 * Safe to call again after a failure: every call asks for a new upload form.
 *
 * @param prepared - Result of {@link prepareDocument}.
 * @param onPhase  - `'uploading'` first, `'confirming'` once the bytes are on S3.
 * @throws {DocumentUploadError} `network`, `request_failed`, `upload_failed`,
 *   `too_large`, `upload_missing` or `invalid_document`.
 */
export async function uploadPreparedDocument(
  prepared: PreparedDocument,
  onPhase?: (phase: DocumentUploadPhase) => void,
): Promise<void> {
  onPhase?.('uploading');

  let slot: Awaited<ReturnType<typeof identityDocumentApi.createSlot>>;
  try {
    slot = await identityDocumentApi.createSlot({
      contentType: prepared.contentType,
      sizeBytes: prepared.sizeBytes,
    });
  } catch (err) {
    throw mapRequestError(err);
  }

  try {
    await postFileToS3(slot.upload, {
      uri: prepared.uri,
      name: prepared.isImage ? 'document.jpg' : 'document.pdf',
      type: prepared.contentType,
    });
  } catch (err) {
    if (err instanceof S3PostError) {
      const code: DocumentUploadErrorCode =
        err.failure === 'network' ? 'network' : err.failure === 'too_large' ? 'too_large' : 'upload_failed';
      throw new DocumentUploadError(code, err.message, err.cause);
    }
    throw err;
  }

  onPhase?.('confirming');
  try {
    await identityDocumentApi.complete(slot.documentId);
  } catch (err) {
    throw mapRequestError(err);
  }
}

/** Deletes every temporary copy of a prepared document. */
export function discardDocument(prepared: PreparedDocument): void {
  prepared.temporaryUris.forEach((uri) => deleteLocalFile(uri));
}
