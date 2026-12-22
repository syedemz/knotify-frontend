/**
 * Story 18.F1.2 — "Continue with Google" on Page 1 and the login screen.
 *
 * The real draft provider runs (so account ownership is real); only the auth
 * state, secure storage and navigation are replaced.
 */

import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { GoogleSignInError, GOOGLE_REJECTION_CODES } from '@/services/auth/googleSignIn';
import type { GoogleSignInOutcome } from '@/services/auth/googleSignIn';
import { createEmptyDraft } from '@/features/onboarding/draftSchema';
import type { OnboardingDraft } from '@/features/onboarding/draftSchema';
import { t } from '@/labels';

let mockStoredDraft: string | null = null;
const mockSetStoredDraft = jest.fn();
jest.mock('@/services/auth/secureStorage', () => ({
  secureStorage: {
    getOnboardingDraft: () => Promise.resolve(mockStoredDraft),
    setOnboardingDraft: (value: string) => {
      mockSetStoredDraft(value);
      return Promise.resolve();
    },
    clearOnboardingDraft: () => Promise.resolve(),
  },
}));

const mockAuth: {
  userSub: string | null;
  signInWithGoogle: jest.Mock<Promise<GoogleSignInOutcome>, []>;
} = { userSub: null, signInWithGoogle: jest.fn() };
jest.mock('@/state/auth/AuthProvider', () => ({
  useAuth: () => mockAuth,
}));

import {
  OnboardingDraftProvider,
  useOnboardingDraft,
} from '@/features/onboarding/hooks/useOnboardingDraft';
import { useGoogleContinue } from '@/features/onboarding/hooks/useGoogleContinue';

const navigation = { reset: jest.fn() };

/** Mirrors OnboardingStack: ties the draft to the signed-in account. */
function useHarness() {
  const draft = useOnboardingDraft();
  const { claimFor, isLoading } = draft;
  const { userSub } = mockAuth;
  React.useEffect(() => {
    if (!isLoading && userSub !== null) claimFor(userSub);
  }, [isLoading, userSub, claimFor]);
  return { google: useGoogleContinue(navigation), draft };
}

function wrapper({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <OnboardingDraftProvider>{children}</OnboardingDraftProvider>;
}

function storedDraft(overrides: Partial<OnboardingDraft>): string {
  return JSON.stringify({ ...createEmptyDraft(), ...overrides });
}

/** The sign-in succeeds: the account becomes the signed-in one. */
function signInAs(sub: string): void {
  mockAuth.signInWithGoogle.mockImplementation(() => {
    mockAuth.userSub = sub;
    return Promise.resolve('signedIn');
  });
}

async function renderAndStart() {
  const hook = renderHook(() => useHarness(), { wrapper });
  await waitFor(() => expect(hook.result.current.draft.isLoading).toBe(false));
  await act(async () => {
    hook.result.current.google.start();
  });
  // Re-render so the new signed-in sub reaches the harness (the real
  // AuthProvider re-renders consumers when its state changes).
  hook.rerender({});
  return hook;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStoredDraft = null;
  mockAuth.userSub = null;
});

describe('useGoogleContinue', () => {
  it('given a new Google user, then they land on Page 4, skipping Pages 2 and 3', async () => {
    signInAs('sub-new');

    await renderAndStart();

    await waitFor(() =>
      expect(navigation.reset).toHaveBeenCalledWith({
        index: 0,
        routes: [{ name: 'Page04GetStartedScreen' }],
      }),
    );
  });

  it('given a returning user with an unfinished profile and a second checkpoint, then they resume at Page 15', async () => {
    mockStoredDraft = storedDraft({ ownerSub: 'sub-a', lastCheckpoint: 'secondCheckpoint', currentPage: 20 });
    signInAs('sub-a');

    await renderAndStart();

    await waitFor(() =>
      expect(navigation.reset).toHaveBeenCalledWith({
        index: 0,
        routes: [{ name: 'Page15ResidenceCountryScreen' }],
      }),
    );
  });

  it('given a returning user with a first checkpoint, then they resume at Page 9', async () => {
    mockStoredDraft = storedDraft({ ownerSub: 'sub-a', lastCheckpoint: 'firstCheckpoint' });
    signInAs('sub-a');

    await renderAndStart();

    await waitFor(() =>
      expect(navigation.reset).toHaveBeenCalledWith({
        index: 0,
        routes: [{ name: 'Page09ReligionSubsectScreen' }],
      }),
    );
  });

  it('given a different account on the same phone, then the draft starts empty and goes to Page 4', async () => {
    mockStoredDraft = storedDraft({
      ownerSub: 'sub-a',
      lastCheckpoint: 'secondCheckpoint',
      fields: { first_name: 'Sam' },
    });
    signInAs('sub-b');

    const hook = await renderAndStart();

    await waitFor(() => expect(navigation.reset).toHaveBeenCalled());
    expect(navigation.reset).toHaveBeenCalledWith({
      index: 0,
      routes: [{ name: 'Page04GetStartedScreen' }],
    });
    const draft = hook.result.current.draft.getDraft();
    expect(draft.ownerSub).toBe('sub-b');
    expect(draft.fields).toEqual({});
    expect(draft.lastCheckpoint).toBeNull();
  });

  it('given a draft that has no owner yet, then the first account to sign in claims it and keeps the answers', async () => {
    mockStoredDraft = storedDraft({ ownerSub: null, fields: { email: 'a@b.co' } });
    signInAs('sub-a');

    const hook = await renderAndStart();

    await waitFor(() => expect(hook.result.current.draft.ownerSub).toBe('sub-a'));
    expect(hook.result.current.draft.getDraft().fields).toEqual({ email: 'a@b.co' });
  });

  it('given the user closes the Google browser, then no error shows and nothing navigates', async () => {
    mockAuth.signInWithGoogle.mockResolvedValue('cancelled');

    const hook = await renderAndStart();

    expect(hook.result.current.google.errorKey).toBeNull();
    expect(hook.result.current.google.loading).toBe(false);
    expect(navigation.reset).not.toHaveBeenCalled();
  });

  it('given the Google name, then the draft carries no name (Page 6 starts empty)', async () => {
    signInAs('sub-new');

    const hook = await renderAndStart();

    await waitFor(() => expect(navigation.reset).toHaveBeenCalled());
    const { fields } = hook.result.current.draft.getDraft();
    expect(fields.first_name).toBeUndefined();
    expect(fields.last_name).toBeUndefined();
  });

  const MESSAGES: Record<(typeof GOOGLE_REJECTION_CODES)[number], string> = {
    EMAIL_USES_GOOGLE: 'This email is registered with Google. Continue with Google.',
    GOOGLE_EMAIL_NOT_VERIFIED: 'Google has not verified this email address. Verify it with Google, or sign up with email.',
    GOOGLE_EMAIL_INVALID: 'Google sign-in failed. Please try again, or sign up with email.',
    EMAIL_ACCOUNT_NOT_LINKABLE: 'An account with this email already exists. Log in with your password.',
    SIGN_UP_UNAVAILABLE: 'Sign-up is temporarily unavailable. Please try again.',
    UNSUPPORTED_SIGN_UP: 'Something went wrong. Please try again.',
  };

  it.each(GOOGLE_REJECTION_CODES)('given the backend refuses with %s, then its message shows', async (code) => {
    mockAuth.signInWithGoogle.mockRejectedValue(
      new GoogleSignInError(`PreSignUp failed with error ${code}.`, code),
    );

    const hook = await renderAndStart();

    const { errorKey, loading } = hook.result.current.google;
    expect(errorKey).not.toBeNull();
    expect(t(errorKey as NonNullable<typeof errorKey>)).toBe(MESSAGES[code]);
    expect(loading).toBe(false);
    expect(navigation.reset).not.toHaveBeenCalled();
  });

  it('given a failure with no backend code, then a generic Google message shows', async () => {
    mockAuth.signInWithGoogle.mockRejectedValue(new GoogleSignInError('boom', null));

    const hook = await renderAndStart();

    expect(t(hook.result.current.google.errorKey as NonNullable<typeof hook.result.current.google.errorKey>)).toBe(
      t('auth.google.errors.generic'),
    );
  });
});
