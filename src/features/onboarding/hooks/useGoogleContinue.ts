/**
 * "Continue with Google" for Page 1 and the login screen.
 *
 * Starts Google sign-in, then, once the signed-in account owns the onboarding
 * draft, sends a user with an unfinished profile to Page 4 (new) or to their
 * saved checkpoint. A user with a complete profile needs no navigation: the
 * root navigator swaps to the app by itself.
 *
 * - Closing the browser (`'cancelled'`) shows no error.
 * - Failures give a label key; the backend's reason when it sent one.
 *
 * @module features/onboarding/hooks/useGoogleContinue
 */

import { useCallback, useEffect, useState } from 'react';
import type { NavigationProp } from '@react-navigation/native';

import type { LabelKey } from '@/labels';
import { googleSignInErrorLabelKey } from '@/Helper/errorHelper';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useAuth } from '@/state/auth/AuthProvider';
import { useOnboardingDraft } from './useOnboardingDraft';
import { routeAfterGoogleSignIn } from './useCheckpointResume';

export interface UseGoogleContinueReturn {
  /** Opens the Google sign-in browser tab. */
  readonly start: () => void;
  /** `true` from the tap until the attempt ends (or the screen is replaced). */
  readonly loading: boolean;
  /** Label key of the failure to show, or `null`. */
  readonly errorKey: LabelKey | null;
  /** Hides the failure (call when the user edits a field). */
  readonly clearError: () => void;
}

/**
 * @param navigation - The onboarding stack navigation of the calling screen.
 */
export function useGoogleContinue(
  navigation: Pick<NavigationProp<OnboardingStackParamList>, 'reset'>,
): UseGoogleContinueReturn {
  const { signInWithGoogle, userSub } = useAuth();
  const { ownerSub, getDraft } = useOnboardingDraft();

  const [loading, setLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<LabelKey | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  const start = useCallback((): void => {
    setErrorKey(null);
    setLoading(true);
    signInWithGoogle().then(
      (outcome) => {
        if (outcome === 'signedIn') {
          setSignedIn(true);
        } else {
          setLoading(false);
        }
      },
      (err: unknown) => {
        setErrorKey(googleSignInErrorLabelKey(err));
        setLoading(false);
      },
    );
  }, [signInWithGoogle]);

  // Wait until the draft belongs to the signed-in account: a different
  // account's checkpoint must never decide where this user lands.
  useEffect(() => {
    if (!signedIn || userSub === null || ownerSub !== userSub) return;
    setSignedIn(false);
    setLoading(false);
    navigation.reset({
      index: 0,
      routes: [{ name: routeAfterGoogleSignIn(getDraft().lastCheckpoint) }],
    });
  }, [signedIn, userSub, ownerSub, getDraft, navigation]);

  const clearError = useCallback((): void => setErrorKey(null), []);

  return { start, loading, errorKey, clearError };
}
