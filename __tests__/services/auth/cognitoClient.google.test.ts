/**
 * Unit tests for cognitoClient.signInWithGoogle (story 18.F1.1):
 * success, cancel, retry-once, second failure, other errors, mock mode.
 */

const mockSignInWithRedirect = jest.fn();
const mockFetchAuthSession = jest.fn();
const mockEnv = { isMockAuth: false };

jest.mock('aws-amplify/auth', () => ({
  signUp: jest.fn(),
  confirmSignUp: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
  signInWithRedirect: (...args: unknown[]) => mockSignInWithRedirect(...args),
  fetchAuthSession: (...args: unknown[]) => mockFetchAuthSession(...args),
}));

jest.mock('@/config/env', () => ({
  get env() {
    return mockEnv;
  },
}));

jest.mock('@/services/amplify/amplifyConfig', () => ({
  ensureAmplifyConfigured: jest.fn(),
}));

const mockSetAccessToken = jest.fn(() => Promise.resolve());
const mockSetRefreshToken = jest.fn(() => Promise.resolve());
const mockSetIdToken = jest.fn(() => Promise.resolve());

jest.mock('@/services/auth/secureStorage', () => ({
  secureStorage: {
    setAccessToken: (...args: unknown[]) => mockSetAccessToken(...(args as [])),
    setRefreshToken: (...args: unknown[]) => mockSetRefreshToken(...(args as [])),
    setIdToken: (...args: unknown[]) => mockSetIdToken(...(args as [])),
    clearAuthTokens: jest.fn(),
  },
}));

import { cognitoClient } from '@/services/auth/cognitoClient';
import { GoogleSignInError } from '@/services/auth/googleSignIn';

const SESSION = {
  tokens: {
    accessToken: { toString: () => 'access-1' },
    idToken: { toString: () => 'id-1' },
  },
};

async function caught(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected the promise to reject');
}

let warnSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockEnv.isMockAuth = false;
  mockFetchAuthSession.mockResolvedValue(SESSION);
  warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  warnSpy.mockRestore();
});

describe('cognitoClient.signInWithGoogle', () => {
  it('given the browser returns a session, when signing in, then tokens are stored and the outcome is signedIn', async () => {
    mockSignInWithRedirect.mockResolvedValue(undefined);

    await expect(cognitoClient.signInWithGoogle()).resolves.toBe('signedIn');

    expect(mockSignInWithRedirect).toHaveBeenCalledWith({
      provider: 'Google',
      options: { prompt: 'SELECT_ACCOUNT' },
    });
    expect(mockSetAccessToken).toHaveBeenCalledWith('access-1');
    expect(mockSetIdToken).toHaveBeenCalledWith('id-1');
  });

  it.each(['canceled', 'User cancelled OAuth flow.'])(
    'given the browser is closed (%s), when signing in, then the outcome is cancelled with no error and no tokens',
    async (message) => {
      mockSignInWithRedirect.mockRejectedValue(new Error(message));

      await expect(cognitoClient.signInWithGoogle()).resolves.toBe('cancelled');

      expect(mockSetAccessToken).not.toHaveBeenCalled();
      expect(mockSignInWithRedirect).toHaveBeenCalledTimes(1);
    },
  );

  it('given the first login after linking fails, when signing in, then it retries once and succeeds', async () => {
    mockSignInWithRedirect
      .mockRejectedValueOnce(new Error('Already found an entry for username Google_123'))
      .mockResolvedValueOnce(undefined);

    await expect(cognitoClient.signInWithGoogle()).resolves.toBe('signedIn');

    expect(mockSignInWithRedirect).toHaveBeenCalledTimes(2);
  });

  it('given the retry also fails, when signing in, then the second error is thrown and no third try happens', async () => {
    mockSignInWithRedirect
      .mockRejectedValueOnce(new Error('already found an entry for username'))
      .mockRejectedValueOnce(new Error('already found an entry for username'));

    const error = await caught(cognitoClient.signInWithGoogle());

    expect(error).toBeInstanceOf(GoogleSignInError);
    expect((error as GoogleSignInError).code).toBeNull();
    expect(mockSignInWithRedirect).toHaveBeenCalledTimes(2);
  });

  it('given the user cancels the retry, when signing in, then the outcome is cancelled', async () => {
    mockSignInWithRedirect
      .mockRejectedValueOnce(new Error('Already found an entry for username'))
      .mockRejectedValueOnce(new Error('canceled'));

    await expect(cognitoClient.signInWithGoogle()).resolves.toBe('cancelled');
  });

  it('given a rejection from the backend, when signing in, then it is not retried and the code is passed on', async () => {
    mockSignInWithRedirect.mockRejectedValue(
      new Error('PreSignUp failed with error EMAIL_ACCOUNT_NOT_LINKABLE.'),
    );

    const error = await caught(cognitoClient.signInWithGoogle());

    expect(error).toBeInstanceOf(GoogleSignInError);
    expect((error as GoogleSignInError).code).toBe('EMAIL_ACCOUNT_NOT_LINKABLE');
    expect(mockSignInWithRedirect).toHaveBeenCalledTimes(1);
  });

  it('given a dev build, when a failure happens, then its full text is logged without tokens', async () => {
    mockSignInWithRedirect.mockRejectedValue(new Error('Network request failed'));

    await caught(cognitoClient.signInWithGoogle());

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Network request failed'));
    expect(warnSpy.mock.calls.flat().join(' ')).not.toContain('access-1');
  });

  it('given mock-auth mode, when signing in, then mock tokens are stored and Amplify is not called', async () => {
    mockEnv.isMockAuth = true;

    await expect(cognitoClient.signInWithGoogle()).resolves.toBe('signedIn');

    expect(mockSignInWithRedirect).not.toHaveBeenCalled();
    expect(mockSetAccessToken).toHaveBeenCalledWith(expect.stringMatching(/^mock\./));
    expect(mockSetRefreshToken).toHaveBeenCalled();
    expect(mockSetIdToken).toHaveBeenCalled();
  });
});
