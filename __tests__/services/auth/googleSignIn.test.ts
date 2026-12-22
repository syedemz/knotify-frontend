/**
 * Unit tests for src/services/auth/googleSignIn.ts (story 18.F1.1).
 */

import {
  isCancelMessage,
  isLinkingRetryMessage,
  parseGoogleRejectionCode,
} from '@/services/auth/googleSignIn';
import { linking as linkingModule } from '@/navigation/linking';

describe('parseGoogleRejectionCode', () => {
  it.each([
    ['PreSignUp failed with error GOOGLE_EMAIL_NOT_VERIFIED.', 'GOOGLE_EMAIL_NOT_VERIFIED'],
    ['PreSignUp failed with error GOOGLE_EMAIL_NOT_VERIFIED', 'GOOGLE_EMAIL_NOT_VERIFIED'],
    ['PreSignUp%20failed%20with%20error%20EMAIL_ACCOUNT_NOT_LINKABLE.', 'EMAIL_ACCOUNT_NOT_LINKABLE'],
    ['PreSignUp+failed+with+error+EMAIL_USES_GOOGLE.', 'EMAIL_USES_GOOGLE'],
    ['PreSignUp failed with error SIGN_UP_UNAVAILABLE.', 'SIGN_UP_UNAVAILABLE'],
    ['PreSignUp failed with error GOOGLE_EMAIL_INVALID.', 'GOOGLE_EMAIL_INVALID'],
    ['PreSignUp failed with error UNSUPPORTED_SIGN_UP.', 'UNSUPPORTED_SIGN_UP'],
  ])('given %s, when parsed, then the code is %s', (message, expected) => {
    expect(parseGoogleRejectionCode(message)).toBe(expected);
  });

  it('given an unknown code, when parsed, then null', () => {
    expect(parseGoogleRejectionCode('PreSignUp failed with error SOMETHING_NEW.')).toBeNull();
  });

  it('given unrelated text, when parsed, then null', () => {
    expect(parseGoogleRejectionCode('Network request failed')).toBeNull();
  });

  it('given a malformed percent sequence, when parsed, then it still finds the code', () => {
    expect(parseGoogleRejectionCode('100%.PreSignUp failed with error EMAIL_USES_GOOGLE.')).toBe(
      'EMAIL_USES_GOOGLE',
    );
  });
});

describe('isLinkingRetryMessage', () => {
  it('given the reported text in any case, when matched, then true', () => {
    expect(isLinkingRetryMessage('Already found an entry for username Google_123')).toBe(true);
    expect(isLinkingRetryMessage('ALREADY FOUND AN ENTRY for username')).toBe(true);
  });

  it('given another error, when matched, then false', () => {
    expect(isLinkingRetryMessage('PreSignUp failed with error SIGN_UP_UNAVAILABLE.')).toBe(false);
  });
});

describe('isCancelMessage', () => {
  it('given the two texts Amplify uses for a closed browser, when matched, then true', () => {
    expect(isCancelMessage('canceled')).toBe(true);
    expect(isCancelMessage('User cancelled OAuth flow.')).toBe(true);
  });

  it('given a rejection, when matched, then false', () => {
    expect(isCancelMessage('PreSignUp failed with error EMAIL_USES_GOOGLE.')).toBe(false);
  });
});

describe('navigation linking', () => {
  it('given the callback URI, when linking prefixes are read, then none match it', () => {
    const prefixes = (linkingModule.prefixes ?? []) as string[];
    expect(prefixes.some((prefix) => 'knotify://callback/'.startsWith(prefix))).toBe(false);
  });
});
