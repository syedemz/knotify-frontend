/**
 * Tests for `useEnsureSexSaved` — the early `PATCH /v1/profile/me {sex}` that
 * must land before the first photo/selfie presign (the backend picks the S3
 * bucket from the stored sex).
 *
 * Covers: PATCH sent once with the correct body; failure surfaces an error and
 * retry re-sends; immutable_field is reported distinctly; mock mode never
 * calls the backend; an already-saved draft does not re-PATCH.
 */

import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';

import {
  OnboardingDraftProvider,
  useOnboardingDraft,
} from '@/features/onboarding/hooks/useOnboardingDraft';
import { useEnsureSexSaved } from '@/features/onboarding/hooks/useEnsureSexSaved';
import { ApiError } from '@/services/api/errors';
import { secureStorage } from '@/services/auth/secureStorage';
import { t } from '@/labels';

jest.mock('@/services/auth/secureStorage', () => ({
  secureStorage: {
    getOnboardingDraft: jest.fn(),
    setOnboardingDraft: jest.fn(),
    clearOnboardingDraft: jest.fn(),
  },
}));

const mockUpdateMe = jest.fn();
jest.mock('@/services/api/endpoints', () => ({
  profileApi: { updateMe: (...args: unknown[]) => mockUpdateMe(...args) },
}));

const mockEnv = { isMockAuth: false };
jest.mock('@/config/env', () => ({
  get env() {
    return mockEnv;
  },
}));

const mockStorage = secureStorage as jest.Mocked<typeof secureStorage>;

function wrapper({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <OnboardingDraftProvider>{children}</OnboardingDraftProvider>;
}

function useHarness() {
  return { draft: useOnboardingDraft(), sexSave: useEnsureSexSaved() };
}

async function renderWithSex(sex: 'Male' | 'Female' | null, saved?: 'Male' | 'Female') {
  const base = {
    schemaVersion: 5,
    lastCheckpoint: null,
    currentPage: 28,
    fields: sex === null ? {} : { sex },
    siblings: [],
    photoPreviewUris: [],
    notificationPermissionStatus: null,
    locationPermissionStatus: null,
    phone_number: null,
    faceSelfieUri: null,
    selfie_key: null,
    profile_image_keys: [],
    timestamps: { createdAt: '', updatedAt: '' },
    ...(saved === undefined ? {} : { sexSavedToBackend: saved }),
  };
  mockStorage.getOnboardingDraft.mockResolvedValue(JSON.stringify(base));
  const rendered = renderHook(useHarness, { wrapper });
  await act(async () => {});
  return rendered;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEnv.isMockAuth = false;
  mockStorage.setOnboardingDraft.mockResolvedValue(undefined);
  mockStorage.clearOnboardingDraft.mockResolvedValue(undefined);
  mockUpdateMe.mockResolvedValue({ sex: 'Male', profile_complete_verified: false });
});

describe('useEnsureSexSaved', () => {
  it('given an unsaved sex, when mounted, then PATCHes only {sex} once and reports saved', async () => {
    const { result } = await renderWithSex('Female');

    await waitFor(() => expect(result.current.sexSave.status).toBe('saved'));

    expect(mockUpdateMe).toHaveBeenCalledTimes(1);
    expect(mockUpdateMe).toHaveBeenCalledWith({ sex: 'Female' });
    expect(result.current.draft.sexSavedToBackend).toBe('Female');
  });

  it('given a draft whose sex is already saved, when mounted, then no PATCH is sent', async () => {
    const { result } = await renderWithSex('Male', 'Male');

    await waitFor(() => expect(result.current.sexSave.status).toBe('saved'));
    expect(mockUpdateMe).not.toHaveBeenCalled();
  });

  it('given the PATCH fails, when it rejects, then status is error and uploads stay blocked', async () => {
    mockUpdateMe.mockRejectedValueOnce(new ApiError(500, 'UNKNOWN', 'boom', true));
    const { result } = await renderWithSex('Male');

    await waitFor(() => expect(result.current.sexSave.status).toBe('error'));
    expect(result.current.sexSave.errorMessage).toBe(t('onboarding.sexSave.failed'));
    expect(result.current.draft.sexSavedToBackend).toBeNull();
  });

  it('given a failed save, when retry is called, then the PATCH is re-sent and succeeds', async () => {
    mockUpdateMe.mockRejectedValueOnce(new ApiError(500, 'UNKNOWN', 'boom', true));
    const { result } = await renderWithSex('Male');
    await waitFor(() => expect(result.current.sexSave.status).toBe('error'));

    act(() => result.current.sexSave.retry());
    expect(result.current.sexSave.status).toBe('saving');
    await waitFor(() => expect(result.current.sexSave.status).toBe('saved'));

    expect(mockUpdateMe).toHaveBeenCalledTimes(2);
    expect(mockUpdateMe).toHaveBeenLastCalledWith({ sex: 'Male' });
  });

  it('given the backend answers immutable_field, when it rejects, then a distinct conflict message is shown', async () => {
    mockUpdateMe.mockRejectedValueOnce(new ApiError(400, 'immutable_field', 'sex', false));
    const { result } = await renderWithSex('Male');

    await waitFor(() => expect(result.current.sexSave.status).toBe('error'));
    expect(result.current.sexSave.errorMessage).toBe(t('onboarding.sexSave.conflict'));
  });

  it('given mock auth mode, when mounted, then it is saved immediately and the backend is never called', async () => {
    mockEnv.isMockAuth = true;
    const { result } = await renderWithSex('Male');

    await waitFor(() => expect(result.current.draft.isLoading).toBe(false));
    expect(result.current.sexSave.status).toBe('saved');
    expect(mockUpdateMe).not.toHaveBeenCalled();
  });

  it('given no sex in the draft, when mounted, then it errors without calling the backend', async () => {
    const { result } = await renderWithSex(null);

    await waitFor(() => expect(result.current.sexSave.status).toBe('error'));
    expect(mockUpdateMe).not.toHaveBeenCalled();
  });
});
