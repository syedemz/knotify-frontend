/**
 * Tests for src/features/photos/api.ts (story 18.F2.2).
 *
 * Every successful write must refresh the own profile, the friends list and
 * the affected profile.
 */
import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockRefreshOwnProfile = jest.fn().mockResolvedValue(undefined);
jest.mock('@/state/ownProfile/OwnProfileProvider', () => ({
  useOwnProfile: () => ({ refresh: mockRefreshOwnProfile }),
}));

const mockGrant = jest.fn();
const mockRevoke = jest.fn();
const mockSettingsUpdate = jest.fn();
const mockRemove = jest.fn();
const mockSetMain = jest.fn();
jest.mock('@/services/api/endpoints', () => ({
  friendsApi: {
    grantPhotoAccess: (...a: unknown[]) => mockGrant(...a),
    revokePhotoAccess: (...a: unknown[]) => mockRevoke(...a),
  },
  galleryApi: {
    remove: (...a: unknown[]) => mockRemove(...a),
    setMain: (...a: unknown[]) => mockSetMain(...a),
  },
  photoSettingsApi: { update: (...a: unknown[]) => mockSettingsUpdate(...a) },
}));
jest.mock('@/features/friends/api', () => ({ FRIENDS_QUERY_KEY: ['friends'] }));
jest.mock('@/features/profile/api', () => ({
  profileQueryKey: (id: string) => ['profile', id],
}));
jest.mock('@/services/uploads/galleryUpload', () => ({ uploadGalleryPhoto: jest.fn() }));

import {
  PHOTO_SETTINGS_QUERY_KEY,
  useDeletePhotoMutation,
  useGrantPhotoAccessMutation,
  useRevokePhotoAccessMutation,
  useSetMainPhotoMutation,
  useUpdatePhotoSettingsMutation,
} from '@/features/photos/api';

function setup() {
  const queryClient = new QueryClient();
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const invalidatedKeys = () => invalidate.mock.calls.map(([filters]) => filters?.queryKey);
  return { queryClient, wrapper, invalidatedKeys };
}

beforeEach(() => jest.clearAllMocks());

describe('per-friend photo access', () => {
  it('given a grant succeeds, then the friends list and that friend\'s profile are refreshed', async () => {
    mockGrant.mockResolvedValue({ user_id: 'u1', photos_shared_by_me: true });
    const { wrapper, invalidatedKeys } = setup();
    const { result } = renderHook(() => useGrantPhotoAccessMutation(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ userId: 'u1' });
    });

    expect(mockGrant).toHaveBeenCalledWith('u1');
    expect(invalidatedKeys()).toEqual(expect.arrayContaining([['friends'], ['profile', 'u1']]));
  });

  it('given a revoke succeeds, then the friends list and that friend\'s profile are refreshed', async () => {
    mockRevoke.mockResolvedValue({ user_id: 'u1', photos_shared_by_me: false });
    const { wrapper, invalidatedKeys } = setup();
    const { result } = renderHook(() => useRevokePhotoAccessMutation(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ userId: 'u1' });
    });

    expect(invalidatedKeys()).toEqual(expect.arrayContaining([['friends'], ['profile', 'u1']]));
  });

  it('given a grant fails, then nothing is refreshed', async () => {
    mockGrant.mockRejectedValue(new Error('avatar_active'));
    const { wrapper, invalidatedKeys } = setup();
    const { result } = renderHook(() => useGrantPhotoAccessMutation(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ userId: 'u1' }).catch(() => undefined);
    });

    expect(invalidatedKeys()).toEqual([]);
  });
});

describe('own photo changes', () => {
  it('given photo settings are updated, then the cache holds the answer and own profile and friends are refreshed', async () => {
    const answer = {
      public_photos_visible: false,
      friends_photos_visible: true,
      avatar_key: null,
      avatar_active: false,
    };
    mockSettingsUpdate.mockResolvedValue(answer);
    const { queryClient, wrapper, invalidatedKeys } = setup();
    const { result } = renderHook(() => useUpdatePhotoSettingsMutation(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ friends_photos_visible: true });
    });

    expect(mockSettingsUpdate).toHaveBeenCalledWith({ friends_photos_visible: true });
    expect(queryClient.getQueryData(PHOTO_SETTINGS_QUERY_KEY)).toEqual(answer);
    expect(mockRefreshOwnProfile).toHaveBeenCalledTimes(1);
    expect(invalidatedKeys()).toEqual(expect.arrayContaining([['friends']]));
  });

  it('given a photo is deleted, then own profile and friends are refreshed', async () => {
    mockRemove.mockResolvedValue(undefined);
    const { wrapper, invalidatedKeys } = setup();
    const { result } = renderHook(() => useDeletePhotoMutation(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync('photo-1');
    });

    await waitFor(() => expect(mockRefreshOwnProfile).toHaveBeenCalledTimes(1));
    expect(mockRemove).toHaveBeenCalledWith('photo-1');
    expect(invalidatedKeys()).toEqual(expect.arrayContaining([['friends'], ['photos', 'gallery']]));
  });

  it('given a photo becomes main, then own profile and friends are refreshed', async () => {
    mockSetMain.mockResolvedValue({ photoId: 'photo-1' });
    const { wrapper, invalidatedKeys } = setup();
    const { result } = renderHook(() => useSetMainPhotoMutation(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync('photo-1');
    });

    expect(mockRefreshOwnProfile).toHaveBeenCalledTimes(1);
    expect(invalidatedKeys()).toEqual(expect.arrayContaining([['friends']]));
  });
});
