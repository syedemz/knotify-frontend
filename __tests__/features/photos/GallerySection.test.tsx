/**
 * GallerySection — photos and privacy on the Edit tab (story 18.F2.5).
 *
 * Runs the section against a small in-memory fake of `/profile/gallery` and
 * `/profile/photo-settings` that follows the backend rules after registration:
 * activating the avatar switches both visibility fields off and keeps the
 * photos; switching it off changes only that flag.
 */

import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

jest.mock('expo-image', () => {
  const Rct = require('react');
  const { View } = require('react-native');
  return {
    Image: ({ style, accessibilityLabel }: { style?: object; accessibilityLabel?: string }) =>
      Rct.createElement(View, { style, accessibilityLabel, accessibilityRole: 'image' }),
  };
});

jest.mock('@/services/permissions', () => ({
  requestMediaLibraryPermission: jest.fn().mockResolvedValue('granted'),
}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  MediaType: { Images: 'images' },
}));
jest.mock('@/services/uploads/galleryUpload', () => ({ uploadGalleryPhoto: jest.fn() }));

const mockApplyServerProfile = jest.fn();
jest.mock('@/state/ownProfile/OwnProfileProvider', () => ({
  useOwnProfile: () => ({
    profile: { user_id: 'me-1', sex: 'Female' },
    refresh: jest.fn().mockResolvedValue(undefined),
    applyServerProfile: mockApplyServerProfile,
    getLatestProfile: () => null,
  }),
}));
jest.mock('@/features/friends/api', () => ({ FRIENDS_QUERY_KEY: ['friends'] }));
jest.mock('@/features/profile/api', () => ({ profileQueryKey: (id: string) => ['profile', id] }));

interface FakePhoto { photoId: string; isMain: boolean; createdAt: string; urls: { thumb: string; card: string; full: string } }
interface FakeSettings { public_photos_visible: boolean; friends_photos_visible: boolean; avatar_key: string | null; avatar_active: boolean }

const mockServer = {
  photos: [] as FakePhoto[],
  settings: { public_photos_visible: false, friends_photos_visible: false, avatar_key: null, avatar_active: false } as FakeSettings,
  failUpdate: false,
};
const mockSettingsUpdate = jest.fn();
const mockRemove = jest.fn();
const mockSetMain = jest.fn();

function mockMakePhotos(count: number): FakePhoto[] {
  return Array.from({ length: count }, (_, i) => ({
    photoId: `photo-${i + 1}`,
    isMain: i === 0,
    createdAt: '',
    urls: { thumb: `t${i}`, card: `c${i}`, full: `f${i}` },
  }));
}

jest.mock('@/services/api/endpoints', () => ({
  friendsApi: {},
  galleryApi: {
    list: async () => mockServer.photos.map((p) => ({ ...p })),
    remove: async (id: string) => {
      mockRemove(id);
      mockServer.photos = mockServer.photos.filter((p) => p.photoId !== id);
    },
    setMain: async (id: string) => {
      mockSetMain(id);
      mockServer.photos = mockServer.photos.map((p) => ({ ...p, isMain: p.photoId === id }));
      return mockServer.photos.find((p) => p.photoId === id);
    },
  },
  photoSettingsApi: {
    get: async () => ({ ...mockServer.settings }),
    update: async (patch: Partial<FakeSettings>) => {
      mockSettingsUpdate(patch);
      if (mockServer.failUpdate) throw new Error('network');
      const next = { ...mockServer.settings, ...patch };
      if (patch.avatar_active === true) {
        next.public_photos_visible = false;
        next.friends_photos_visible = false;
      }
      mockServer.settings = next;
      return { ...next };
    },
  },
}));

import { ThemeProvider } from '@/theme';
import { t } from '@/labels';
import { GallerySection } from '@/features/photos/components/GallerySection';

const EVERYONE = t('onboarding.photos.toggleEveryone');
const FRIENDS = t('onboarding.photos.toggleFriends');
const AVATAR = t('menu.myProfile.editTab.gallery.avatarToggle');
const EMPTY_TILE = t('onboarding.photos.tileAccessibilityEmpty');
const NO_PHOTOS_HINT = t('menu.myProfile.editTab.gallery.noPhotosHint');
const CAPTION = t('onboarding.photos.toggleEveryoneCaption');

const onToast = jest.fn();
let alertSpy: jest.SpyInstance;

function renderSection() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <GallerySection onToast={onToast} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

async function ready(): Promise<void> {
  await screen.findByLabelText(EVERYONE);
}

const switchOf = (label: string) => screen.getByLabelText(label);
const isOn = (label: string): boolean => switchOf(label).props.value === true;
const isDisabled = (label: string): boolean => {
  const node = switchOf(label);
  return node.props.disabled === true || node.props.accessibilityState?.disabled === true;
};

/** Presses "Show photos" in the first-time confirmation. */
function confirmAlert(): void {
  const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];
  buttons.find((b) => b.text === t('menu.myProfile.editTab.gallery.everyoneConfirmAction'))?.onPress?.();
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockServer.photos = mockMakePhotos(2);
  mockServer.settings = { public_photos_visible: false, friends_photos_visible: false, avatar_key: null, avatar_active: false };
  mockServer.failUpdate = false;
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(() => alertSpy.mockRestore());

describe('GallerySection — photos', () => {
  it('given the section, then its title matches the other profile sections', async () => {
    renderSection();
    await ready();

    expect(screen.getByText(`📷 ${t('menu.myProfile.editTab.gallery.sectionHeading')}`)).toBeTruthy();
  });

  it('given two photos, then the grid shows them with four empty slots and the notes', async () => {
    renderSection();
    await ready();

    expect(screen.getAllByLabelText(EMPTY_TILE)).toHaveLength(4);
    expect(screen.getByText(t('menu.myProfile.editTab.gallery.chatNote'))).toBeTruthy();
    expect(screen.getByText(t('menu.myProfile.editTab.gallery.hideNote'))).toBeTruthy();
  });

  it('given six photos, then no add slot is left', async () => {
    mockServer.photos = mockMakePhotos(6);
    renderSection();
    await ready();

    expect(screen.queryAllByLabelText(EMPTY_TILE)).toHaveLength(0);
  });

  it('given a photo is removed, then the server is asked to delete it', async () => {
    renderSection();
    await ready();

    fireEvent.press(screen.getAllByLabelText(t('onboarding.photos.removePhotoAccessibility'))[1] as never);

    await waitFor(() => expect(mockRemove).toHaveBeenCalledWith('photo-2'));
  });

  it('given another photo is chosen as main, then the server is asked to change it', async () => {
    renderSection();
    await ready();

    fireEvent.press(screen.getByLabelText(t('onboarding.photos.mainPhotoAccessibility').replace('{{index}}', '2')));

    await waitFor(() => expect(mockSetMain).toHaveBeenCalledWith('photo-2'));
  });

  it('given no photos and no avatar, then the default-picture hint shows', async () => {
    mockServer.photos = [];
    renderSection();
    await ready();

    expect(screen.getByText(NO_PHOTOS_HINT)).toBeTruthy();
  });
});

describe('GallerySection — toggle 1 and toggle 2', () => {
  it('given both are off by default, then both show off', async () => {
    renderSection();
    await ready();

    expect(isOn(EVERYONE)).toBe(false);
    expect(isOn(FRIENDS)).toBe(false);
  });

  it('given toggle 2 is switched on, then it saves at once without a confirmation', async () => {
    renderSection();
    await ready();

    fireEvent(switchOf(FRIENDS), 'valueChange', true);

    expect(alertSpy).not.toHaveBeenCalled();
    await waitFor(() => expect(mockSettingsUpdate).toHaveBeenCalledWith({ friends_photos_visible: true }));
    await waitFor(() => expect(isOn(FRIENDS)).toBe(true));
  });

  it('given toggle 1 is switched on for the first time, then it asks first and saves only after Show photos', async () => {
    renderSection();
    await ready();

    fireEvent(switchOf(EVERYONE), 'valueChange', true);

    await waitFor(() => expect(alertSpy).toHaveBeenCalledTimes(1));
    expect(mockSettingsUpdate).not.toHaveBeenCalled();
    expect(isOn(EVERYONE)).toBe(false);

    act(() => confirmAlert());

    await waitFor(() => expect(mockSettingsUpdate).toHaveBeenCalledWith({ public_photos_visible: true }));
    await waitFor(() => expect(isOn(EVERYONE)).toBe(true));
  });

  it('given the confirmation was cancelled, then nothing is saved', async () => {
    renderSection();
    await ready();

    fireEvent(switchOf(EVERYONE), 'valueChange', true);
    await waitFor(() => expect(alertSpy).toHaveBeenCalledTimes(1));

    expect(mockSettingsUpdate).not.toHaveBeenCalled();
    expect(isOn(EVERYONE)).toBe(false);
  });

  it('given toggle 1 was confirmed before, then switching it on again saves without asking', async () => {
    await AsyncStorage.setItem('photos.publicConfirmed.me-1', '1');
    renderSection();
    await ready();

    fireEvent(switchOf(EVERYONE), 'valueChange', true);

    await waitFor(() => expect(mockSettingsUpdate).toHaveBeenCalledWith({ public_photos_visible: true }));
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('given toggle 1 is on, then toggle 2 shows on and disabled with the caption, and its stored value returns when toggle 1 goes off', async () => {
    await AsyncStorage.setItem('photos.publicConfirmed.me-1', '1');
    mockServer.settings = { ...mockServer.settings, public_photos_visible: true, friends_photos_visible: false };
    renderSection();
    await ready();

    expect(isOn(FRIENDS)).toBe(true);
    expect(isDisabled(FRIENDS)).toBe(true);
    expect(screen.getByText(CAPTION)).toBeTruthy();

    fireEvent(switchOf(EVERYONE), 'valueChange', false);

    await waitFor(() => expect(isOn(FRIENDS)).toBe(false));
    expect(isDisabled(FRIENDS)).toBe(false);
  });

  it('given a save fails, then the switch goes back and an error toast is shown', async () => {
    mockServer.failUpdate = true;
    renderSection();
    await ready();

    fireEvent(switchOf(FRIENDS), 'valueChange', true);

    await waitFor(() =>
      expect(onToast).toHaveBeenCalledWith({ message: t('onboarding.photos.settingsFailed'), tone: 'error' }),
    );
    await waitFor(() => expect(isOn(FRIENDS)).toBe(false));
  });
});

describe('GallerySection — toggle 3 (avatar)', () => {
  it('given no avatar was ever chosen, then toggle 3 is not shown', async () => {
    renderSection();
    await ready();

    expect(screen.queryByLabelText(AVATAR)).toBeNull();
  });

  it('given an avatar was chosen but is off, then toggle 3 shows off with the avatar beside it', async () => {
    mockServer.settings = { ...mockServer.settings, avatar_key: 'female3' };
    renderSection();
    await ready();

    expect(isOn(AVATAR)).toBe(false);
    expect(screen.getAllByLabelText(t('menu.myProfile.editTab.gallery.avatarToggleAccessibility')).length).toBeGreaterThan(0);
  });

  it('given toggle 3 is switched on, then the toast shows and toggles 1 and 2 are off and disabled', async () => {
    await AsyncStorage.setItem('photos.publicConfirmed.me-1', '1');
    mockServer.settings = { public_photos_visible: true, friends_photos_visible: true, avatar_key: 'female3', avatar_active: false };
    renderSection();
    await ready();

    fireEvent(switchOf(AVATAR), 'valueChange', true);

    await waitFor(() =>
      expect(onToast).toHaveBeenCalledWith({
        message: t('menu.myProfile.editTab.gallery.avatarInUseToast'),
        tone: 'info',
      }),
    );
    expect(mockSettingsUpdate).toHaveBeenCalledWith({ avatar_active: true });
    expect(isOn(AVATAR)).toBe(true);
    expect(isOn(EVERYONE)).toBe(false);
    expect(isOn(FRIENDS)).toBe(false);
    expect(isDisabled(EVERYONE)).toBe(true);
    expect(isDisabled(FRIENDS)).toBe(true);
  });

  it('given toggle 3 is switched off, then only the avatar flag is sent and photos stay blurred', async () => {
    mockServer.settings = { public_photos_visible: false, friends_photos_visible: false, avatar_key: 'female3', avatar_active: true };
    renderSection();
    await ready();

    fireEvent(switchOf(AVATAR), 'valueChange', false);

    await waitFor(() => expect(mockSettingsUpdate).toHaveBeenCalledWith({ avatar_active: false }));
    await waitFor(() => expect(isOn(AVATAR)).toBe(false));
    expect(isOn(EVERYONE)).toBe(false);
    expect(isOn(FRIENDS)).toBe(false);
    expect(isDisabled(EVERYONE)).toBe(false);
    expect(onToast).not.toHaveBeenCalled();
  });

  it('given toggle 3 is switched off and there are no photos, then the default-picture hint shows', async () => {
    mockServer.photos = [];
    mockServer.settings = { public_photos_visible: false, friends_photos_visible: false, avatar_key: 'female3', avatar_active: true };
    renderSection();
    await ready();
    expect(screen.queryByText(NO_PHOTOS_HINT)).toBeNull();

    fireEvent(switchOf(AVATAR), 'valueChange', false);

    await waitFor(() => expect(screen.getByText(NO_PHOTOS_HINT)).toBeTruthy());
  });

  it('given switching toggle 3 on fails, then it goes back and an error toast is shown', async () => {
    mockServer.settings = { ...mockServer.settings, avatar_key: 'female3' };
    mockServer.failUpdate = true;
    renderSection();
    await ready();

    fireEvent(switchOf(AVATAR), 'valueChange', true);

    await waitFor(() =>
      expect(onToast).toHaveBeenCalledWith({ message: t('onboarding.photos.settingsFailed'), tone: 'error' }),
    );
    await waitFor(() => expect(isOn(AVATAR)).toBe(false));
  });
});
