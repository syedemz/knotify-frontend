/**
 * Page 28 — registration photo page (story 18.F2.4).
 *
 * The page is driven entirely by the server, so the tests run it against a
 * small in-memory fake of `/profile/gallery` and `/profile/photo-settings`
 * that follows the backend's registration rules (choosing an avatar deletes
 * the photos, completing an upload clears the avatar).
 *
 * Rules covered: 6-slot grid with one main photo, two visibility toggles and
 * their dependency, collapsed avatar section, confirm-then-delete when
 * switching to an avatar (including a failed switch), adding a photo while an
 * avatar is chosen, hidden avatar link while photos exist, Continue gating,
 * state restored from the server, sex saved first.
 */

import React from 'react';
import { Alert } from 'react-native';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';


// ── Native module mocks ───────────────────────────────────────────────────────


jest.mock('expo-image', () => {
  const Rct = require('react');
  const { View } = require('react-native');
  return {
    Image: ({ style, accessibilityLabel }: { source: unknown; style?: object; accessibilityLabel?: string }) =>
      Rct.createElement(View, { testID: 'expo-image', style, accessibilityLabel, accessibilityRole: 'image' }),
  };
});

jest.mock('react-native-safe-area-context', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  const ctx = Rct.createContext(INSETS);
  return {
    SafeAreaProvider: function (props: any) {
      return Rct.createElement(ctx.Provider, { value: INSETS }, Rct.createElement(RN.View, null, props.children));
    },
    SafeAreaConsumer: function (props: any) { return props.children(INSETS); },
    SafeAreaView: function (props: any) { return Rct.createElement(RN.View, null, props.children); },
    SafeAreaInsetsContext: ctx,
    useSafeAreaInsets: function () { return INSETS; },
    useSafeAreaFrame: function () { return { x: 0, y: 0, width: 375, height: 812 }; },
    initialWindowMetrics: { insets: INSETS, frame: { x: 0, y: 0, width: 375, height: 812 } },
  };
});

jest.mock('react-native-gesture-handler', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  return {
    GestureHandlerRootView: function (props: any) { return Rct.createElement(RN.View, null, props.children); },
    Swipeable: RN.View, DrawerLayout: RN.View, State: {}, ScrollView: RN.ScrollView,
    Slider: RN.View, Switch: RN.View, TextInput: RN.View, PanGestureHandler: RN.View,
    TapGestureHandler: RN.View, RawButton: RN.View, BaseButton: RN.View, RectButton: RN.View,
    BorderlessButton: RN.View, LongPressGestureHandler: RN.View, FlatList: RN.FlatList,
    gestureHandlerRootHOC: function (C: any) { return C; }, Directions: {},
    Gesture: {
      Tap: jest.fn(), Pan: jest.fn(), Pinch: jest.fn(), Rotation: jest.fn(),
      Fling: jest.fn(), LongPress: jest.fn(), Exclusive: jest.fn(), Simultaneous: jest.fn(), Race: jest.fn(),
    },
    GestureDetector: RN.View, NativeViewGestureHandler: RN.View, FlingGestureHandler: RN.View,
    ForceTouchGestureHandler: RN.View, PinchGestureHandler: RN.View, RotationGestureHandler: RN.View,
  };
});

jest.mock('@gorhom/bottom-sheet', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  return {
    __esModule: true,
    default: Rct.forwardRef(function (props: any, _ref: any) { return Rct.createElement(RN.View, null, props.children); }),
    BottomSheetView: function (props: any) { return Rct.createElement(RN.View, null, props.children); },
    BottomSheetScrollView: function (props: any) { return Rct.createElement(RN.View, null, props.children); },
    BottomSheetFlatList: RN.View, BottomSheetSectionList: RN.View, BottomSheetTextInput: RN.View,
    BottomSheetBackdrop: RN.View, useBottomSheet: jest.fn(), useBottomSheetModal: jest.fn(),
    BottomSheetModal: Rct.forwardRef(function (props: any, _ref: any) { return Rct.createElement(RN.View, null, props.children); }),
    BottomSheetModalProvider: function (props: any) { return Rct.createElement(RN.View, null, props.children); },
  };
});

jest.mock('react-native-reanimated', () => ({
  default: {
    call: jest.fn(),
    createAnimatedComponent: (c: unknown) => c,
    Value: jest.fn(),
    event: jest.fn(),
    add: jest.fn(),
    eq: jest.fn(),
    set: jest.fn(),
    cond: jest.fn(),
    interpolate: jest.fn(),
    Extrapolate: { CLAMP: 'clamp' },
    Transition: { Together: 'together', Out: 'out', In: 'in' },
    Easing: { in: jest.fn(), out: jest.fn(), inOut: jest.fn() },
  },
  useSharedValue: jest.fn(() => ({ value: 0 })),
  useAnimatedStyle: jest.fn(() => ({})),
  useAnimatedGestureHandler: jest.fn(),
  useAnimatedRef: jest.fn(() => ({ current: null })),
  useAnimatedScrollHandler: jest.fn(),
  useDerivedValue: jest.fn(() => ({ value: 0 })),
  withTiming: jest.fn((v: unknown) => v),
  withSpring: jest.fn((v: unknown) => v),
  withDelay: jest.fn((_, v: unknown) => v),
  withRepeat: jest.fn((v: unknown) => v),
  withSequence: jest.fn(),
  interpolate: jest.fn(),
  Extrapolation: { CLAMP: 'clamp' },
  runOnJS: jest.fn((fn: unknown) => fn),
  runOnUI: jest.fn((fn: unknown) => fn),
  Animated: {
    View: require('react-native').View,
    Text: require('react-native').Text,
    Image: require('react-native').Image,
    ScrollView: require('react-native').ScrollView,
  },
}));

// ── Device mocks ──────────────────────────────────────────────────────────────

const mockLaunchImageLibraryAsync = jest.fn();
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...args: any[]) => mockLaunchImageLibraryAsync(...args),
  MediaType: { Images: 'images' },
}));

const mockRequestMediaLibraryPermission = jest.fn();
jest.mock('@/services/permissions', () => ({
  requestMediaLibraryPermission: (...args: any[]) => mockRequestMediaLibraryPermission(...args),
  requestNotificationPermission: jest.fn(),
  requestLocationPermission: jest.fn(),
}));

const mockSexSave = {
  status: 'saved' as 'saving' | 'saved' | 'error',
  errorMessage: null as string | null,
  retry: jest.fn(),
};
jest.mock('@/features/onboarding/hooks/useEnsureSexSaved', () => ({
  useEnsureSexSaved: () => mockSexSave,
}));

const mockAdvance = jest.fn();
let mockSex: 'Male' | 'Female' | undefined = 'Male';
jest.mock('@/features/onboarding/hooks/useOnboardingDraft', () => ({
  useOnboardingDraft: () => ({
    advance: mockAdvance,
    getDraft: () => ({ fields: { sex: mockSex } }),
  }),
}));

jest.mock('@/state/ownProfile/OwnProfileProvider', () => ({
  useOwnProfile: () => ({
    refresh: jest.fn().mockResolvedValue(undefined),
    applyServerProfile: jest.fn(),
    getLatestProfile: () => null,
  }),
}));
jest.mock('@/features/friends/api', () => ({ FRIENDS_QUERY_KEY: ['friends'] }));
jest.mock('@/features/profile/api', () => ({ profileQueryKey: (id: string) => ['profile', id] }));

// ── In-memory fake of the backend (registration rules) ───────────────────────

interface FakePhoto { photoId: string; isMain: boolean; createdAt: string; urls: { thumb: string; card: string; full: string } }
interface FakeSettings { public_photos_visible: boolean; friends_photos_visible: boolean; avatar_key: string | null; avatar_active: boolean }

const mockServer = {
  photos: [] as FakePhoto[],
  settings: { public_photos_visible: false, friends_photos_visible: false, avatar_key: null, avatar_active: false } as FakeSettings,
  nextPhoto: 0,
  /** When true, a new first photo is NOT flagged main (the app must fix that). */
  firstPhotoIsNotMain: false,
  failSettingsUpdate: false,
};
const mockSettingsUpdate = jest.fn();
const mockRemove = jest.fn();
const mockSetMain = jest.fn();

function mockMakePhoto(isMain: boolean): FakePhoto {
  mockServer.nextPhoto += 1;
  const id = `photo-${mockServer.nextPhoto}`;
  return { photoId: id, isMain, createdAt: '', urls: { thumb: `t-${id}`, card: `c-${id}`, full: `f-${id}` } };
}

function mockMainFirst(): FakePhoto[] {
  return [...mockServer.photos].sort((a, b) => Number(b.isMain) - Number(a.isMain));
}

jest.mock('@/services/api/endpoints', () => ({
  friendsApi: {},
  galleryApi: {
    list: async () => mockMainFirst().map((p) => ({ ...p })),
    remove: async (id: string) => {
      mockRemove(id);
      const wasMain = mockServer.photos.find((p) => p.photoId === id)?.isMain === true;
      mockServer.photos = mockServer.photos.filter((p) => p.photoId !== id);
      if (wasMain && mockServer.photos[0] !== undefined) mockServer.photos[0] = { ...mockServer.photos[0], isMain: true };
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
      if (mockServer.failSettingsUpdate) throw new Error('network');
      if (patch.avatar_key !== undefined) {
        mockServer.settings = { ...mockServer.settings, avatar_key: patch.avatar_key, avatar_active: true };
        mockServer.photos = [];
      }
      if (patch.avatar_active !== undefined && patch.avatar_key === undefined) {
        mockServer.settings = { ...mockServer.settings, avatar_active: patch.avatar_active };
        if (patch.avatar_active) mockServer.photos = [];
      }
      if (patch.public_photos_visible !== undefined) mockServer.settings.public_photos_visible = patch.public_photos_visible;
      if (patch.friends_photos_visible !== undefined) mockServer.settings.friends_photos_visible = patch.friends_photos_visible;
      return { ...mockServer.settings };
    },
  },
}));

type UploadControl = { resolve: () => void; reject: (error: Error) => void };
let uploadControl: UploadControl | null = null;
let holdUploads = false;
const mockUploadGalleryPhoto = jest.fn();
jest.mock('@/services/uploads/galleryUpload', () => ({
  uploadGalleryPhoto: (...args: any[]) => mockUploadGalleryPhoto(...args),
}));

async function fakeUpload(): Promise<string> {
  const finish = (): string => {
    const photo = mockMakePhoto(mockServer.photos.length === 0 && !mockServer.firstPhotoIsNotMain);
    mockServer.photos = [...mockServer.photos, photo];
    mockServer.settings = { ...mockServer.settings, avatar_active: false };
    return photo.photoId;
  };
  if (!holdUploads) return finish();
  return new Promise<string>((resolve, reject) => {
    uploadControl = { resolve: () => resolve(finish()), reject };
  });
}

// ── Imports under test ────────────────────────────────────────────────────────

import { ThemeProvider } from '@/theme';
import { t } from '@/labels';
import { avatarsForSex } from '@/config/avatars';
import { PhotoUploadError } from '@/types/PhotoUploadError';
import { Page28PhotosScreen } from '@/features/onboarding/screens/Page28PhotosScreen';

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderScreen() {
  const nav = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: jest.fn().mockReturnValue(true) };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <Page28PhotosScreen navigation={nav as any} route={{ key: 'k', name: 'Page28PhotosScreen', params: undefined } as any} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return { nav, queryClient };
}

const EMPTY_TILE = t('onboarding.photos.tileAccessibilityEmpty');
const REMOVE = t('onboarding.photos.removePhotoAccessibility');
const CONTINUE = t('onboarding.photos.continueLabel');
const EVERYONE = t('onboarding.photos.toggleEveryone');
const FRIENDS = t('onboarding.photos.toggleFriends');
const AVATAR_TITLE = t('onboarding.photos.avatarSectionTitle');
const AVATAR_LINK = t('onboarding.photos.avatarUseInstead');
const PHOTOS_LINK = t('onboarding.photos.avatarUsePhotos');
const NONE_HINT = t('onboarding.photos.noneHint');
const mainBox = (i: number) =>
  screen.getByLabelText(t('onboarding.photos.mainPhotoAccessibility').replace('{{index}}', String(i)));

function seedPhotos(count: number): void {
  mockServer.photos = Array.from({ length: count }, (_, i) => mockMakePhoto(i === 0));
}


async function addPhoto(): Promise<void> {
  fireEvent.press(screen.getAllByLabelText(EMPTY_TILE)[0] as never);
  await act(async () => { await Promise.resolve(); });
}

function pressContinue() {
  fireEvent.press(screen.getByLabelText(CONTINUE));
}

function continueDisabled(): boolean {
  const node = screen.getByLabelText(CONTINUE);
  return node.props.accessibilityState?.disabled === true || node.props['aria-disabled'] === true;
}

let alertSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockServer.photos = [];
  mockServer.settings = { public_photos_visible: false, friends_photos_visible: false, avatar_key: null, avatar_active: false };
  mockServer.nextPhoto = 0;
  mockServer.firstPhotoIsNotMain = false;
  mockServer.failSettingsUpdate = false;
  holdUploads = false;
  uploadControl = null;
  mockSex = 'Male';
  mockSexSave.status = 'saved';
  mockRequestMediaLibraryPermission.mockResolvedValue('granted');
  mockLaunchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file://picked.jpg' }] });
  mockUploadGalleryPhoto.mockImplementation(() => fakeUpload());
  alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(() => alertSpy.mockRestore());

// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — empty state', () => {
  it('given a new user, then six empty tiles, both toggles off, a collapsed avatar section and the default-picture hint show', async () => {
    renderScreen();

    expect(await screen.findAllByLabelText(EMPTY_TILE)).toHaveLength(6);
    expect(screen.getByLabelText(EVERYONE).props.accessibilityState.checked).toBe(false);
    expect(screen.getByLabelText(FRIENDS).props.accessibilityState.checked).toBe(false);
    expect(screen.getByText(t('onboarding.photos.toggleExplanation'))).toBeTruthy();
    expect(screen.getByText(AVATAR_TITLE)).toBeTruthy();
    expect(screen.queryByTestId('avatar-grid')).toBeNull();
    expect(screen.getByText(NONE_HINT)).toBeTruthy();
  });

  it('given neither photos nor an avatar, then Continue is allowed and moves on', async () => {
    const { nav } = renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    expect(continueDisabled()).toBe(false);
    pressContinue();

    expect(mockAdvance).toHaveBeenCalledWith(29);
    expect(nav.navigate).toHaveBeenCalledWith('Page29PhoneScreen');
  });
});

describe('Page28PhotosScreen — photos and the main photo', () => {
  it('given the server holds 2 photos, then they show with 4 empty tiles, the first marked main, and the hint is gone', async () => {
    seedPhotos(2);
    renderScreen();

    expect(await screen.findAllByLabelText(EMPTY_TILE)).toHaveLength(4);
    expect(mainBox(1).props.accessibilityState.checked).toBe(true);
    expect(mainBox(2).props.accessibilityState.checked).toBe(false);
    expect(screen.getAllByText(t('onboarding.photos.mainPhotoLabel'))).toHaveLength(2);
    expect(screen.queryByText(NONE_HINT)).toBeNull();
  });

  it('given the first upload finishes, then it is checked as the main photo', async () => {
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    await addPhoto();

    await waitFor(() => expect(mainBox(1).props.accessibilityState.checked).toBe(true));
    expect(mockUploadGalleryPhoto).toHaveBeenCalledWith({ uri: 'file://picked.jpg' }, expect.any(Function));
  });

  it('given the server returns a first photo without a main flag, then the app makes it main', async () => {
    mockServer.firstPhotoIsNotMain = true;
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    await addPhoto();

    await waitFor(() => expect(mockSetMain).toHaveBeenCalledWith('photo-1'));
    await waitFor(() => expect(mainBox(1).props.accessibilityState.checked).toBe(true));
  });

  it('given a second photo is checked as main, then exactly one box stays checked', async () => {
    seedPhotos(2);
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    fireEvent.press(mainBox(2));

    await waitFor(() => expect(mockSetMain).toHaveBeenCalledWith('photo-2'));
    // The server lists the main photo first, so the chosen photo moves to slot 1.
    await waitFor(() => expect(mainBox(1).props.accessibilityState.checked).toBe(true));
    const checked = screen.getAllByRole('checkbox').filter((box) => box.props.accessibilityState.checked);
    expect(checked).toHaveLength(1);
  });

  it('given the main photo box is pressed again, then nothing changes', async () => {
    seedPhotos(2);
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    fireEvent.press(mainBox(1));

    expect(mockSetMain).not.toHaveBeenCalled();
    expect(mainBox(1).props.accessibilityState.checked).toBe(true);
  });

  it('given the main photo is removed, then the next photo becomes main', async () => {
    seedPhotos(2);
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    fireEvent.press(screen.getAllByLabelText(REMOVE)[0] as never);

    await waitFor(() => expect(mockRemove).toHaveBeenCalledWith('photo-1'));
    await waitFor(() => expect(screen.getAllByLabelText(EMPTY_TILE)).toHaveLength(5));
    expect(mainBox(1).props.accessibilityState.checked).toBe(true);
  });

  it('given removing a photo fails, then the photo stays and a message shows', async () => {
    seedPhotos(1);
    mockRemove.mockImplementationOnce(() => { throw new Error('x'); });
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);
    const original = jest.requireMock('@/services/api/endpoints').galleryApi.remove;
    jest.requireMock('@/services/api/endpoints').galleryApi.remove = async () => { throw new Error('network'); };

    fireEvent.press(screen.getAllByLabelText(REMOVE)[0] as never);

    expect(await screen.findByText(t('onboarding.photos.deleteFailed'))).toBeTruthy();
    expect(screen.getAllByLabelText(EMPTY_TILE)).toHaveLength(5);
    jest.requireMock('@/services/api/endpoints').galleryApi.remove = original;
  });

  it('given the sex is not saved yet, then photos cannot be added and the avatar section is hidden', async () => {
    mockSexSave.status = 'saving';
    renderScreen();

    const tiles = await screen.findAllByLabelText(EMPTY_TILE);
    fireEvent.press(tiles[0] as never);

    expect(mockRequestMediaLibraryPermission).not.toHaveBeenCalled();
    expect(screen.queryByText(AVATAR_TITLE)).toBeNull();
  });
});

describe('Page28PhotosScreen — visibility toggles', () => {
  it('given "Show my photos to everyone" is switched on, then friends shows on and disabled with a caption, and the server is told', async () => {
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    fireEvent(screen.getByLabelText(EVERYONE), 'valueChange', true);

    await waitFor(() => expect(mockSettingsUpdate).toHaveBeenCalledWith({ public_photos_visible: true }));
    await waitFor(() => expect(screen.getByLabelText(FRIENDS).props.accessibilityState.checked).toBe(true));
    expect(screen.getByLabelText(FRIENDS).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText(t('onboarding.photos.toggleEveryoneCaption'))).toBeTruthy();
  });

  it('given everyone is switched off again, then the stored friends value returns and can be changed', async () => {
    mockServer.settings.public_photos_visible = true;
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);
    await waitFor(() => expect(screen.getByLabelText(EVERYONE).props.accessibilityState.checked).toBe(true));

    fireEvent(screen.getByLabelText(EVERYONE), 'valueChange', false);

    await waitFor(() => expect(screen.getByLabelText(FRIENDS).props.accessibilityState.checked).toBe(false));
    expect(screen.getByLabelText(FRIENDS).props.accessibilityState.disabled).toBe(false);
    expect(screen.queryByText(t('onboarding.photos.toggleEveryoneCaption'))).toBeNull();
  });

  it('given friends is switched on, then the server is told', async () => {
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    fireEvent(screen.getByLabelText(FRIENDS), 'valueChange', true);

    await waitFor(() => expect(mockSettingsUpdate).toHaveBeenCalledWith({ friends_photos_visible: true }));
  });
});

describe('Page28PhotosScreen — avatar', () => {
  it('given the avatar section is opened, then a scrolling grid shows the avatars for the user\'s sex', async () => {
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    fireEvent.press(screen.getByText(AVATAR_TITLE));

    expect(await screen.findByTestId('avatar-grid')).toBeTruthy();
    expect(avatarsForSex('Male')).toHaveLength(17);
    expect(screen.getAllByTestId(/^avatar-male/)).toHaveLength(17);
    expect(screen.queryByTestId('avatar-female1')).toBeNull();
  });

  it('given a female user, then the female avatars show', async () => {
    mockSex = 'Female';
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    fireEvent.press(screen.getByText(AVATAR_TITLE));

    expect(await screen.findAllByTestId(/^avatar-female/)).toHaveLength(12);
  });

  it('given no photos, when an avatar is chosen, then it is saved without asking and the grid and toggles disappear', async () => {
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);
    fireEvent.press(screen.getByText(AVATAR_TITLE));

    fireEvent.press(await screen.findByTestId('avatar-male3'));

    await waitFor(() => expect(mockSettingsUpdate).toHaveBeenCalledWith({ avatar_key: 'male3', avatar_active: true }));
    expect(alertSpy).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryAllByLabelText(EMPTY_TILE)).toHaveLength(0));
    expect(screen.queryByLabelText(EVERYONE)).toBeNull();
    expect(screen.getByTestId('avatar-male3').props.accessibilityState.selected).toBe(true);
    expect(screen.queryByText(NONE_HINT)).toBeNull();
  });

  it('given an avatar is chosen on the server, then reopening the page restores it', async () => {
    mockServer.settings = { ...mockServer.settings, avatar_key: 'male5', avatar_active: true };
    renderScreen();

    expect(await screen.findByTestId('avatar-male5')).toBeTruthy();
    expect(screen.getByTestId('avatar-male5').props.accessibilityState.selected).toBe(true);
    expect(screen.queryAllByLabelText(EMPTY_TILE)).toHaveLength(0);
  });

  it('given photos exist, then the avatar section hides behind a small link', async () => {
    seedPhotos(1);
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    expect(screen.getByText(AVATAR_LINK)).toBeTruthy();
    expect(screen.queryByText(AVATAR_TITLE)).toBeNull();
    expect(screen.queryByTestId('avatar-grid')).toBeNull();

    fireEvent.press(screen.getByText(AVATAR_LINK));

    expect(await screen.findByTestId('avatar-grid')).toBeTruthy();
  });

  it('given photos exist, when an avatar is chosen, then it asks first and Cancel changes nothing', async () => {
    seedPhotos(2);
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);
    fireEvent.press(screen.getByText(AVATAR_LINK));

    fireEvent.press(await screen.findByTestId('avatar-male2'));

    expect(alertSpy).toHaveBeenCalledTimes(1);
    const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual([t('onboarding.photos.cancel'), t('onboarding.photos.avatarConfirmAction')]);
    expect(mockSettingsUpdate).not.toHaveBeenCalled();
    expect(screen.getAllByLabelText(EMPTY_TILE)).toHaveLength(4);
  });

  it('given photos exist, when the choice is confirmed, then the photos are deleted on the server and the grid and toggles hide', async () => {
    seedPhotos(2);
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);
    fireEvent.press(screen.getByText(AVATAR_LINK));
    fireEvent.press(await screen.findByTestId('avatar-male2'));
    const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];

    await act(async () => { buttons[1]?.onPress?.(); });

    await waitFor(() => expect(mockSettingsUpdate).toHaveBeenCalledWith({ avatar_key: 'male2', avatar_active: true }));
    await waitFor(() => expect(screen.queryAllByLabelText(EMPTY_TILE)).toHaveLength(0));
    expect(mockServer.photos).toEqual([]);
    expect(screen.queryByLabelText(EVERYONE)).toBeNull();
    expect(screen.getByTestId('avatar-male2').props.accessibilityState.selected).toBe(true);
  });

  it('given the delete fails when switching to an avatar, then nothing changes and a message shows', async () => {
    seedPhotos(2);
    mockServer.failSettingsUpdate = true;
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);
    fireEvent.press(screen.getByText(AVATAR_LINK));
    fireEvent.press(await screen.findByTestId('avatar-male2'));
    const buttons = alertSpy.mock.calls[0][2] as { text: string; onPress?: () => void }[];

    await act(async () => { buttons[1]?.onPress?.(); });

    expect(await screen.findByText(t('onboarding.photos.avatarFailed'))).toBeTruthy();
    expect(mockServer.photos).toHaveLength(2);
    expect(screen.getAllByLabelText(EMPTY_TILE)).toHaveLength(4);
    expect(screen.getByLabelText(EVERYONE)).toBeTruthy();
    expect(screen.getByTestId('avatar-male2').props.accessibilityState.selected).toBe(false);
  });

  it('given an avatar is chosen, when photos are added instead, then the avatar is cleared and the grid and toggles return', async () => {
    mockServer.settings = { ...mockServer.settings, avatar_key: 'male5', avatar_active: true };
    renderScreen();
    await screen.findByTestId('avatar-male5');

    fireEvent.press(screen.getByText(PHOTOS_LINK));
    await addPhoto();

    await waitFor(() => expect(mainBox(1).props.accessibilityState.checked).toBe(true));
    expect(mockServer.settings.avatar_active).toBe(false);
    expect(screen.getByLabelText(EVERYONE)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(AVATAR_LINK)).toBeTruthy());
    expect(screen.queryByText(PHOTOS_LINK)).toBeNull();
  });
});

describe('Page28PhotosScreen — Continue gating', () => {
  it('given photos exist, then Continue is allowed', async () => {
    seedPhotos(1);
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    expect(continueDisabled()).toBe(false);
  });

  it('given an avatar is chosen, then Continue is allowed', async () => {
    mockServer.settings = { ...mockServer.settings, avatar_key: 'male5', avatar_active: true };
    renderScreen();
    await screen.findByTestId('avatar-male5');

    expect(continueDisabled()).toBe(false);
  });

  it('given an upload is running, then Continue is blocked until it finishes', async () => {
    holdUploads = true;
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    await addPhoto();
    await waitFor(() => expect(continueDisabled()).toBe(true));
    expect(screen.queryByText(NONE_HINT)).toBeNull();

    await act(async () => { uploadControl?.resolve(); });

    await waitFor(() => expect(continueDisabled()).toBe(false));
  });

  it('given an upload fails, then a message and Retry show and Continue stays blocked until it is retried or removed', async () => {
    mockUploadGalleryPhoto.mockRejectedValueOnce(new PhotoUploadError('invalid_image', 'bad'));
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    await addPhoto();

    expect(await screen.findByText(t('onboarding.photos.uploadError_invalid_image'))).toBeTruthy();
    expect(continueDisabled()).toBe(true);

    fireEvent.press(await screen.findByText(t('onboarding.photos.retryLabel')));

    await waitFor(() => expect(mainBox(1).props.accessibilityState.checked).toBe(true));
    expect(continueDisabled()).toBe(false);
  });

  it('given a failed upload is removed, then Continue is allowed again', async () => {
    mockUploadGalleryPhoto.mockRejectedValueOnce(new PhotoUploadError('processing_failed', 'bad'));
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);
    await addPhoto();
    await screen.findByText(t('onboarding.photos.retryLabel'));

    fireEvent.press(screen.getAllByLabelText(REMOVE)[0] as never);

    await waitFor(() => expect(continueDisabled()).toBe(false));
    expect(screen.getAllByLabelText(EMPTY_TILE)).toHaveLength(6);
  });
});

describe('Page28PhotosScreen — library permission', () => {
  it('given access is denied, then the empty tiles show the hint and Open Settings appears', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValue('denied');
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    await addPhoto();

    expect((await screen.findAllByText(t('onboarding.photos.grantAccessHint'))).length).toBeGreaterThan(0);
    expect(screen.getByText(t('onboarding.photos.openSettings'))).toBeTruthy();
    expect(mockLaunchImageLibraryAsync).not.toHaveBeenCalled();
  });

  it('given the picker is cancelled, then nothing is uploaded', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: [] });
    renderScreen();
    await screen.findAllByLabelText(EMPTY_TILE);

    await addPhoto();

    expect(mockUploadGalleryPhoto).not.toHaveBeenCalled();
    expect(screen.getAllByLabelText(EMPTY_TILE)).toHaveLength(6);
  });
});
