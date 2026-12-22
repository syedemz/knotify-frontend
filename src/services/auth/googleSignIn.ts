/**
 * Pure helpers for Google sign-in through the Cognito hosted domain.
 *
 * No `aws-amplify` import here: `cognitoClient` owns the Amplify calls and uses
 * these helpers to read what came back. Values and error codes come from the
 * backend doc `knotify-backend/docs/GOOGLE_SIGN_IN.md`.
 *
 * @module services/auth/googleSignIn
 */

/** Codes the backend pre sign-up trigger raises (`PreSignUp failed with error <CODE>.`). */
export const GOOGLE_REJECTION_CODES = [
  'GOOGLE_EMAIL_NOT_VERIFIED',
  'GOOGLE_EMAIL_INVALID',
  'EMAIL_ACCOUNT_NOT_LINKABLE',
  'EMAIL_USES_GOOGLE',
  'UNSUPPORTED_SIGN_UP',
  'SIGN_UP_UNAVAILABLE',
] as const;

export type GoogleRejectionCode = (typeof GOOGLE_REJECTION_CODES)[number];

/** How a Google sign-in attempt ended without an error. */
export type GoogleSignInOutcome = 'signedIn' | 'cancelled';

/**
 * A Google sign-in failure the screens can show.
 *
 * `code` is the backend rejection code when the failure was a pre sign-up
 * rejection, otherwise `null` (network, browser or unknown errors).
 */
export class GoogleSignInError extends Error {
  readonly code: GoogleRejectionCode | null;

  constructor(message: string, code: GoogleRejectionCode | null) {
    super(message);
    this.name = 'GoogleSignInError';
    this.code = code;
  }
}

/**
 * The first Google login after account linking fails once on the Cognito side
 * (re:Post reports "Already found an entry for username"). The exact text is
 * not yet confirmed on a real run, so match loosely.
 */
const LINKING_RETRY_PATTERN = /already found an entry/i;

/** Amplify reports a closed browser as "canceled" or "User cancelled OAuth flow." */
const CANCEL_PATTERN = /cancel/i;

const REJECTION_PATTERN = /PreSignUp failed with error\s+([A-Z_]+)/;

/** True for the one error that the first login after linking produces. */
export function isLinkingRetryMessage(message: string): boolean {
  return LINKING_RETRY_PATTERN.test(message);
}

/** True when the user closed the browser instead of finishing. */
export function isCancelMessage(message: string): boolean {
  return CANCEL_PATTERN.test(message);
}

function decodeIfEncoded(text: string): string {
  const spaced = text.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(spaced);
  } catch {
    return spaced;
  }
}

/**
 * Reads the backend rejection code out of an `error_description`.
 *
 * Accepts the code with or without the trailing full stop, and the text
 * URL-encoded or not. Returns `null` when no known code is present.
 */
export function parseGoogleRejectionCode(message: string): GoogleRejectionCode | null {
  const match = REJECTION_PATTERN.exec(decodeIfEncoded(message));
  const found = match?.[1];
  return GOOGLE_REJECTION_CODES.find((code) => code === found) ?? null;
}

/** Logs the full error text in dev builds only (never tokens) so first real runs are captured. */
export function logGoogleSignInError(stage: string, message: string): void {
  if (__DEV__) {
    console.warn(`[googleSignIn] level=WARN stage=${stage} message=${JSON.stringify(message)}`);
  }
}
