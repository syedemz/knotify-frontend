/**
 * FriendPhotoAccessSwitch — "Show my photos to {firstName}" in the chat menu
 * (story 18.F2.6).
 *
 * Runs the real hooks against a small in-memory fake of the friends list, the
 * gallery, the photo settings and `PUT`/`DELETE /friends/{userId}/photo-access`.
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('@/state/ownProfile/OwnProfileProvider', () => ({
  useOwnProfile: () => ({
    profile: { user_id: 'me-1' },
    refresh: jest.fn().mockResolvedValue(undefined),
    applyServerProfile: jest.fn(),
    getLatestProfile: () => null,
  }),
}));
jest.mock('@/features/profile/api', () => ({ profileQueryKey: (id: string) => ['profile', id] }));
jest.mock('@/services/uploads/galleryUpload', () => ({ uploadGalleryPhoto: jest.fn() }));

const FRIEND_ID = 'friend-1';

const mockServer = {
  shared: false,
  photoCount: 2,
  settings: {
    public_photos_visible: false,
    friends_photos_visible: false,
    avatar_key: null as string | null,
    avatar_active: false,
  },
  failAccess: false,
};
const mockGrant = jest.fn();
const mockRevoke = jest.fn();

async function mockChangeAccess(shared: boolean): Promise<{ user_id: string; photos_shared_by_me: boolean }> {
  if (mockServer.failAccess) throw new Error('network');
  mockServer.shared = shared;
  return { user_id: FRIEND_ID, photos_shared_by_me: shared };
}

jest.mock('@/services/api/endpoints', () => ({
  friendsApi: {
    list: async () => [
      { user_id: FRIEND_ID, first_name: 'Ayesha', photos_shared_by_me: mockServer.shared },
    ],
    grantPhotoAccess: async (id: string) => {
      mockGrant(id);
      return mockChangeAccess(true);
    },
    revokePhotoAccess: async (id: string) => {
      mockRevoke(id);
      return mockChangeAccess(false);
    },
  },
  galleryApi: {
    list: async () =>
      Array.from({ length: mockServer.photoCount }, (_, i) => ({ photoId: `p${i}`, isMain: i === 0 })),
  },
  photoSettingsApi: { get: async () => ({ ...mockServer.settings }) },
}));

import { ThemeProvider } from '@/theme';
import { t } from '@/labels';
import { FriendPhotoAccessSwitch } from '@/features/photos/components/FriendPhotoAccessSwitch';

const LABEL = t('chat.room.photoAccess.switchLabel').replace('{firstName}', 'Ayesha');
const HINT = t('chat.room.photoAccess.hint').replace('{firstName}', 'Ayesha');
const onError = jest.fn();

function renderSwitch() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <FriendPhotoAccessSwitch userId={FRIEND_ID} firstName="Ayesha" onError={onError} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

const switchNode = () => screen.getByLabelText(LABEL);
const isOn = (): boolean => switchNode().props.value === true;
const isDisabled = (): boolean =>
  switchNode().props.disabled === true || switchNode().props.accessibilityState?.disabled === true;

beforeEach(() => {
  jest.clearAllMocks();
  mockServer.shared = false;
  mockServer.photoCount = 2;
  mockServer.failAccess = false;
  mockServer.settings = {
    public_photos_visible: false,
    friends_photos_visible: false,
    avatar_key: null,
    avatar_active: false,
  };
});

describe('FriendPhotoAccessSwitch', () => {
  it('given photos and no wider visibility, then the switch is off, enabled, with the "only {firstName}" hint', async () => {
    renderSwitch();
    await screen.findByText(HINT);
    expect(isOn()).toBe(false);
    expect(isDisabled()).toBe(false);
  });

  it('given the switch is off, when it is turned on, then access is granted and the switch shows on at once', async () => {
    renderSwitch();
    await screen.findByText(HINT);
    fireEvent(switchNode(), 'valueChange', true);
    await waitFor(() => expect(isOn()).toBe(true));
    await waitFor(() => expect(mockGrant).toHaveBeenCalledWith(FRIEND_ID));
    expect(onError).not.toHaveBeenCalled();
  });

  it('given access was granted, when the switch is turned off, then access is withdrawn', async () => {
    mockServer.shared = true;
    renderSwitch();
    await screen.findByText(HINT);
    expect(isOn()).toBe(true);
    fireEvent(switchNode(), 'valueChange', false);
    await waitFor(() => expect(mockRevoke).toHaveBeenCalledWith(FRIEND_ID));
    await waitFor(() => expect(isOn()).toBe(false));
  });

  it('given the save fails, when the switch is turned on, then it goes back off and the error is reported', async () => {
    mockServer.failAccess = true;
    renderSwitch();
    await screen.findByText(HINT);
    fireEvent(switchNode(), 'valueChange', true);
    await waitFor(() => expect(onError).toHaveBeenCalledWith(t('onboarding.photos.settingsFailed')));
    await waitFor(() => expect(isOn()).toBe(false));
  });

  it('given the avatar is in use, then the switch is off and disabled with the avatar reason', async () => {
    mockServer.shared = true;
    mockServer.settings.avatar_active = true;
    renderSwitch();
    await screen.findByText(t('chat.room.photoAccess.avatarInUse'));
    expect(isOn()).toBe(false);
    expect(isDisabled()).toBe(true);
  });

  it('given everyone can see the photos, then the switch is on and disabled with that reason', async () => {
    mockServer.settings.public_photos_visible = true;
    renderSwitch();
    await screen.findByText(t('chat.room.photoAccess.everyoneSees'));
    expect(isOn()).toBe(true);
    expect(isDisabled()).toBe(true);
  });

  it('given all friends can see the photos, then the switch is on and disabled with that reason', async () => {
    mockServer.settings.friends_photos_visible = true;
    renderSwitch();
    await screen.findByText(t('chat.room.photoAccess.friendsSee'));
    expect(isOn()).toBe(true);
    expect(isDisabled()).toBe(true);
  });

  it('given there are no photos, then the switch is off and disabled with the no-photos reason', async () => {
    mockServer.photoCount = 0;
    renderSwitch();
    await screen.findByText(t('chat.room.photoAccess.noPhotos'));
    expect(isOn()).toBe(false);
    expect(isDisabled()).toBe(true);
  });

  it('given there are no photos but access is still granted, then the switch shows on and can be turned off', async () => {
    mockServer.photoCount = 0;
    mockServer.shared = true;
    renderSwitch();
    await screen.findByText(HINT);
    expect(isOn()).toBe(true);
    expect(isDisabled()).toBe(false);
  });
});
