/**
 * Guarantees the user's `sex` is persisted on the backend before any photo or
 * selfie upload.
 *
 * The presign endpoints (`POST /v1/profile/photos`, `POST /v1/profile/selfie`)
 * choose the S3 bucket from the `sex` stored in the database, but the main
 * onboarding PATCH only happens on the final page. This hook fires an early
 * partial `PATCH /v1/profile/me { sex }` so presigning works.
 *
 * - Idempotent: the saved value is recorded in the draft
 *   (`sexSavedToBackend`), so remounts and app restarts do not re-send.
 * - Only `sex` is sent. It is the only field the presign needs, and sending
 *   more would lock additional write-once fields (name, birthday) earlier than
 *   necessary.
 * - Mock-auth mode is a no-op (there is no backend to hold the value).
 *
 * @module features/onboarding/hooks/useEnsureSexSaved
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { env } from '@/config/env';
import { t } from '@/labels';
import { profileApi } from '@/services/api/endpoints';
import { ApiError } from '@/services/api/errors';
import { useOnboardingDraft } from './useOnboardingDraft';

/** Lifecycle of the early sex save. Uploads are allowed only in `saved`. */
export type SexSaveStatus = 'saving' | 'saved' | 'error';

export interface UseEnsureSexSavedReturn {
  /** Current state of the save. */
  status: SexSaveStatus;
  /** User-facing failure message when `status === 'error'`, otherwise `null`. */
  errorMessage: string | null;
  /** Re-attempts the save after a failure. */
  retry: () => void;
}

/**
 * Ensures `draft.fields.sex` has been saved to the backend; see module docs.
 *
 * @returns The save status, an error message for the failure state, and `retry`.
 */
export function useEnsureSexSaved(): UseEnsureSexSavedReturn {
  const { getDraft, isLoading, markSexSavedToBackend, sexSavedToBackend } = useOnboardingDraft();
  const [attempt, setAttempt] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const sex = getDraft().fields.sex;
  const alreadySaved = sexSavedToBackend !== null && sexSavedToBackend === sex;

  useEffect(() => {
    if (env.isMockAuth || isLoading || alreadySaved || inFlightRef.current) return;

    if (sex === undefined) {
      setErrorMessage(t('onboarding.sexSave.failed'));
      return;
    }

    inFlightRef.current = true;
    profileApi
      .updateMe({ sex })
      .then(() => {
        markSexSavedToBackend(sex);
      })
      .catch((err: unknown) => {
        setErrorMessage(
          err instanceof ApiError && err.code === 'immutable_field'
            ? t('onboarding.sexSave.conflict')
            : t('onboarding.sexSave.failed'),
        );
      })
      .finally(() => {
        inFlightRef.current = false;
      });
  }, [attempt, isLoading, alreadySaved, sex, markSexSavedToBackend]);

  const retry = useCallback((): void => {
    setErrorMessage(null);
    setAttempt((n) => n + 1);
  }, []);

  if (env.isMockAuth || alreadySaved) {
    return { status: 'saved', errorMessage: null, retry };
  }
  if (errorMessage !== null) {
    return { status: 'error', errorMessage, retry };
  }
  return { status: 'saving', errorMessage: null, retry };
}
