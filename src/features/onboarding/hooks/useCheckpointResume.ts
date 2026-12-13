/**
 * Hook that returns the correct initial onboarding route on app resume,
 * based on the user's last saved checkpoint.
 *
 * Resume logic per architecture.md §6.3:
 * - `'secondCheckpoint'` → `Page15ResidenceCountryScreen` (completed page 14)
 * - `'firstCheckpoint'`  → `Page09ReligionSubsectScreen`  (completed page 8)
 * - `null`               → `Page01WelcomeScreen`           (no checkpoint)
 *
 * @module features/onboarding/hooks/useCheckpointResume
 */

import type { OnboardingDraft } from '../draftSchema';
import type { OnboardingRouteName } from '../pageMap';

/**
 * Returns the route name the user should resume from based on their
 * last saved checkpoint.
 *
 * @param lastCheckpoint - The `lastCheckpoint` value from the onboarding draft.
 * @returns The {@link OnboardingRouteName} to mount as `initialRouteName`.
 *
 * @example
 * ```tsx
 * const initialRoute = useCheckpointResume(draft.lastCheckpoint);
 * // <Stack.Navigator initialRouteName={initialRoute}>
 * ```
 */
export function useCheckpointResume(
  lastCheckpoint: OnboardingDraft['lastCheckpoint'],
): OnboardingRouteName {
  if (lastCheckpoint === 'secondCheckpoint') {
    return 'Page15ResidenceCountryScreen';
  }
  if (lastCheckpoint === 'firstCheckpoint') {
    return 'Page09ReligionSubsectScreen';
  }
  return 'Page01WelcomeScreen';
}

/**
 * Route for a user who has just signed in with Google and still has a profile
 * to finish. Pages 2 and 3 (email and code) do not apply to them.
 *
 * - a saved checkpoint resumes there (same targets as {@link useCheckpointResume});
 * - no checkpoint (a new user, or an account that has no draft on this phone)
 *   starts at Page 4.
 *
 * @param lastCheckpoint - The `lastCheckpoint` of the draft that belongs to the signed-in account.
 */
export function routeAfterGoogleSignIn(
  lastCheckpoint: OnboardingDraft['lastCheckpoint'],
): OnboardingRouteName {
  return lastCheckpoint === null
    ? 'Page04GetStartedScreen'
    : lastCheckpoint === 'secondCheckpoint'
      ? 'Page15ResidenceCountryScreen'
      : 'Page09ReligionSubsectScreen';
}
