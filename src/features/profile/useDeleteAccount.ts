/**
 * Soft-deletes the signed-in account (`DELETE /profile/me`) and, once the
 * backend has accepted the deletion, ends the local session.
 *
 * Local teardown reuses `useAuth().signOut()` (Cognito sign-out, secure-store
 * wipe, TanStack Query cache clear; `OwnProfileProvider` clears its cached
 * profile on the resulting `unauthenticated` status). The backend already
 * disabled the Cognito user and removes the push tokens itself, so no
 * push-token unregister call is made. A failing remote sign-out is expected
 * here and must not turn a successful deletion into an error.
 *
 * @module features/profile/useDeleteAccount
 */

import { useCallback, useState } from 'react';

import { profileApi } from '@/services/api/endpoints';
import { useAuth } from '@/state/auth/AuthProvider';
import { showToast } from '@/state/toast/toastBus';
import { t } from '@/labels';

/** Return shape of {@link useDeleteAccount}. */
export interface UseDeleteAccountResult {
  /** Starts the deletion. Outcome is reported via toast; never throws. */
  readonly deleteAccount: () => void;
  /** True from the request being sent until the local sign-out finishes. */
  readonly isDeleting: boolean;
}

/**
 * @returns `deleteAccount` action and its in-flight flag.
 */
export function useDeleteAccount(): UseDeleteAccountResult {
  const { signOut } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);

  const deleteAccount = useCallback(() => {
    setIsDeleting(true);
    void (async () => {
      try {
        await profileApi.deleteAccount();
      } catch (err) {
        console.warn('[useDeleteAccount] deletion failed', err);
        showToast(t('menu.myProfile.editTab.account.deleteError'), 'error');
        setIsDeleting(false);
        return;
      }
      try {
        await signOut();
      } catch (err) {
        // Expected when the Cognito user is already disabled; local state is
        // cleared by signOut regardless.
        console.warn('[useDeleteAccount] remote sign-out failed after deletion', err);
      }
      showToast(t('menu.myProfile.editTab.account.deleteSuccess'), 'success');
      setIsDeleting(false);
    })();
  }, [signOut]);

  return { deleteAccount, isDeleting };
}
