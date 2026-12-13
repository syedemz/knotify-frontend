/**
 * Identity document shapes (`api-phase-16.md`, "Identity document").
 *
 * The backend never returns the file, a URL or an object key; the app only
 * writes the document and reads its status.
 *
 * @module types/api/IdentityDocument
 */

/** Content types the backend accepts for an identity document. */
export type IdentityDocumentContentType = 'application/pdf' | 'image/jpeg';

/** Request body of `POST /profile/identity-document`. */
export interface IdentityDocumentSlotRequest {
  readonly contentType: IdentityDocumentContentType;
  /** Exact size of the file in bytes (1 KB to 10 MB). */
  readonly sizeBytes: number;
}

/** Response of `POST /profile/identity-document` (201). */
export interface IdentityDocumentSlot {
  readonly documentId: string;
  /** Presigned multipart form; valid for 5 minutes. */
  readonly upload: {
    readonly url: string;
    readonly fields: Readonly<Record<string, string>>;
  };
  readonly minBytes: number;
  readonly maxBytes: number;
  readonly expiresAt: string;
}

/**
 * `none` — never started, `pending` — a form was issued but no accepted file
 * yet, `uploaded` — an accepted document exists.
 */
export type IdentityDocumentStatus = 'none' | 'pending' | 'uploaded';

/** Response of `GET /profile/identity-document` and `.../complete`. */
export interface IdentityDocumentStatusResponse {
  readonly status: IdentityDocumentStatus;
}
