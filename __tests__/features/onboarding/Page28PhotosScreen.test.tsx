/**
 * Wiring tests for Page28PhotosScreen (story 17.F8.4).
 *
 * AC coverage:
 * (i)    image pick triggers `uploadPhoto`.
 * (ii)   upload success pushes `objectKey` into `draft.profile_image_keys`.
 * (iii)  upload failure shows toast with error code + retry button on tile.
 * (iv)   Continue disabled while any tile is uploading or in an error state.
 * (v)    Continue disabled until at least one tile is `uploaded`.
 * (vi)   remove drops the objectKey from draft (via `setProfileImageKeys`).
 * (vii)  permission-grant + valid selection triggers upload and shows spinner.
 * (viii) permission-granted + picker-cancel leaves tile empty.
 * (ix)   permission-denied shows grant-access hint; Continue stays disabled.
 * (x)    tile-body tap after upload re-opens picker and replaces the entry.
 * (xi)   Continue label reads "Add photos" at 0 uploaded, "Continue" at >= 1.
 * (xii)  Continue advances to Page29PhoneScreen when every picked tile is uploaded.
 */

import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react-native';

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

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

// ── expo-image-picker mock ───────────────────────────────────────────────────

const mockLaunchImageLibraryAsync = jest.fn();

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: (...args: any[]) => mockLaunchImageLibraryAsync(...args),
  MediaType: { Images: 'images' },
}));

// ── permissions service mock ─────────────────────────────────────────────────

const mockRequestMediaLibraryPermission = jest.fn();

jest.mock('@/services/permissions', () => ({
  requestMediaLibraryPermission: (...args: any[]) =>
    mockRequestMediaLibraryPermission(...args),
  requestNotificationPermission: jest.fn(),
  requestLocationPermission: jest.fn(),
}));

// ── uploadPhoto mock ─────────────────────────────────────────────────────────

const mockUploadPhoto = jest.fn();

jest.mock('@/services/uploads/photoUpload', () => ({
  uploadPhoto: (...args: any[]) => mockUploadPhoto(...args),
}));

// ── useEnsureSexSaved mock ────────────────────────────────────────────────────

const mockSexSave = {
  status: 'saved' as 'saving' | 'saved' | 'error',
  errorMessage: null as string | null,
  retry: jest.fn(),
};

jest.mock('@/features/onboarding/hooks/useEnsureSexSaved', () => ({
  useEnsureSexSaved: () => mockSexSave,
}));

// ── useOnboardingDraft mock ───────────────────────────────────────────────────

const mockAdvance = jest.fn();
const mockGetDraft = jest.fn();
const mockSetPhotoPreviewUris = jest.fn();
const mockSetProfileImageKeys = jest.fn();

jest.mock('@/features/onboarding/hooks/useOnboardingDraft', () => ({
  OnboardingDraftProvider: ({ children }: any) => children,
  useOnboardingDraft: () => ({
    update: jest.fn(),
    advance: mockAdvance,
    advanceWithCheckpoint: jest.fn(),
    reset: jest.fn(),
    getDraft: mockGetDraft,
    setSiblings: jest.fn(),
    setNotificationPermissionStatus: jest.fn(),
    setLocationPermissionStatus: jest.fn(),
    setPhotoPreviewUris: mockSetPhotoPreviewUris,
    setFaceSelfieUri: jest.fn(),
    setSelfieKey: jest.fn(),
    setProfileImageKeys: mockSetProfileImageKeys,
    isLoading: false,
  }),
}));

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

// ── Imports under test ────────────────────────────────────────────────────────

import { ThemeProvider } from '@/theme';
import { t } from '@/labels';
import { PhotoUploadError } from '@/types/PhotoUploadError';
import { Page28PhotosScreen } from '@/features/onboarding/screens/Page28PhotosScreen';

// ── Helpers ───────────────────────────────────────────────────────────────────

function mockNavigation() {
  return {
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: jest.fn().mockReturnValue(true),
  };
}

function mockRoute() {
  return {
    key: 'Page28PhotosScreen',
    name: 'Page28PhotosScreen' as const,
    params: undefined,
  };
}

function makeDraft(
  photoPreviewUris: string[] = [],
  profile_image_keys: string[] = [],
) {
  return {
    schemaVersion: 5 as const,
    lastCheckpoint: null,
    currentPage: 28,
    fields: {},
    siblings: [],
    photoPreviewUris,
    notificationPermissionStatus: null,
    locationPermissionStatus: null,
    phone_number: null,
    faceSelfieUri: null,
    selfie_key: null,
    profile_image_keys,
    timestamps: { createdAt: '', updatedAt: '' },
  };
}

function renderScreen(
  photoPreviewUris: string[] = [],
  profile_image_keys: string[] = [],
  nav = mockNavigation(),
) {
  mockGetDraft.mockReturnValue(makeDraft(photoPreviewUris, profile_image_keys));
  return {
    nav,
    ...render(
      <ThemeProvider>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <Page28PhotosScreen navigation={nav as any} route={mockRoute() as any} />
      </ThemeProvider>,
    ),
  };
}

const TILE_EMPTY_LABEL = t('onboarding.photos.tileAccessibilityEmpty');
const TILE_REMOVE_LABEL = t('onboarding.photos.removePhotoAccessibility');
const ADD_PHOTOS_LABEL = t('onboarding.photos.addPhotosLabel');
const CONTINUE_LABEL = t('onboarding.photos.continueLabel');
const RETRY_LABEL = t('onboarding.photos.retryLabel');

beforeEach(() => {
  mockSexSave.status = 'saved';
  mockSexSave.errorMessage = null;
  mockSexSave.retry.mockClear();
  mockAdvance.mockClear();
  mockGetDraft.mockClear();
  mockSetPhotoPreviewUris.mockClear();
  mockSetProfileImageKeys.mockClear();
  mockLaunchImageLibraryAsync.mockClear();
  mockRequestMediaLibraryPermission.mockClear();
  mockUploadPhoto.mockClear();
});

// ═════════════════════════════════════════════════════════════════════════════
// General render
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — general render', () => {
  it('given a fresh mount, then renders the page title', () => {
    renderScreen();
    expect(screen.getByText(t('onboarding.photos.title'))).toBeTruthy();
  });

  it('given a fresh mount, then renders 6 empty tiles', () => {
    renderScreen();
    const emptyTiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    expect(emptyTiles).toHaveLength(6);
  });

  it('given 2 object keys pre-populated, then renders 2 filled tiles and 4 empty tiles', async () => {
    renderScreen([], ['s3://key-1', 's3://key-2']);
    const filledTile1 = await screen.findByLabelText(
      t('onboarding.photos.tileAccessibilityFilled').replace('{{index}}', '1'),
    );
    expect(filledTile1).toBeTruthy();
    const emptyTiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    expect(emptyTiles).toHaveLength(4);
  });

  it('given a fresh mount, then advance is NOT called', () => {
    renderScreen();
    expect(mockAdvance).not.toHaveBeenCalled();
  });

  it('given a fresh mount, then navigate is NOT called', () => {
    const { nav } = renderScreen();
    expect(nav.navigate).not.toHaveBeenCalled();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// AC (xi): Continue label
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — AC (xi): Continue label', () => {
  it('given 0 uploaded tiles, then Continue label reads "Add photos"', () => {
    renderScreen();
    expect(screen.getByText(ADD_PHOTOS_LABEL)).toBeTruthy();
  });

  it('given 1 key pre-populated in draft, then Continue label reads "Continue"', async () => {
    renderScreen([], ['s3://object-key-1']);
    expect(await screen.findByText(CONTINUE_LABEL)).toBeTruthy();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// AC (iv) + (v): Continue disabled states
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — AC (iv) + (v): Continue enabled state', () => {
  it('given 0 tiles uploaded, then Continue button is disabled', () => {
    renderScreen();
    const btn = screen.getByLabelText(ADD_PHOTOS_LABEL);
    expect(btn.props.accessibilityState?.disabled).toBe(true);
  });

  it('given 1 key pre-populated in draft, then Continue button is enabled', async () => {
    renderScreen([], ['s3://object-key-1']);
    const btn = await screen.findByLabelText(CONTINUE_LABEL);
    expect(btn.props.accessibilityState?.disabled).not.toBe(true);
  });

  it('given upload in-flight, then Continue button is disabled', async () => {
    // uploadPhoto never resolves — simulates in-flight state.
    mockUploadPhoto.mockReturnValue(new Promise(() => {}));
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/new', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    // Continue should be disabled while uploading.
    const btn = screen.getByLabelText(ADD_PHOTOS_LABEL);
    expect(btn.props.accessibilityState?.disabled).toBe(true);
  });

  it('given a failed upload, then Continue button remains disabled', async () => {
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'S3 PUT failed'),
    );
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/new', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    // After failure, button remains disabled.
    const btn = screen.getByLabelText(ADD_PHOTOS_LABEL);
    expect(btn.props.accessibilityState?.disabled).toBe(true);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// AC (xii): Continue advances to Page29PhoneScreen
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — AC (xii): Continue advances to Page29', () => {
  it('given 1 key pre-populated, when Continue is tapped, then navigate to Page29PhoneScreen', async () => {
    const { nav } = renderScreen([], ['s3://object-key-1']);
    const btn = await screen.findByText(CONTINUE_LABEL);
    fireEvent.press(btn);
    expect(mockAdvance).toHaveBeenCalledWith(29);
    expect(nav.navigate).toHaveBeenCalledWith('Page29PhoneScreen');
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// AC (i) + (ii): image pick triggers upload; success writes profile_image_keys
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — AC (i) + (ii): image pick triggers upload', () => {
  it('given permission granted and valid selection, then uploadPhoto is called with profile_image kind', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/new', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockResolvedValueOnce('profile-images/user-123/photo.jpg');

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    expect(mockUploadPhoto).toHaveBeenCalledTimes(1);
    expect(mockUploadPhoto).toHaveBeenCalledWith(
      expect.objectContaining({ uri: 'content://photo/new' }),
      'profile_image',
      expect.any(Function),
    );
  });

  it('given the server is processing the photo, then the tile shows the processing label', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/new', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockImplementationOnce(
      (_file: unknown, _kind: unknown, onPhase: (phase: string) => void) => {
        onPhase('processing');
        return new Promise<string>(() => undefined);
      },
    );

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    expect(screen.getByText(t('onboarding.photos.processingLabel'))).toBeTruthy();
  });

  it('given upload succeeds, then setProfileImageKeys is called with the objectKey', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/new', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockResolvedValueOnce('profile-images/user-123/photo.jpg');

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    expect(mockSetProfileImageKeys).toHaveBeenCalledWith(
      expect.arrayContaining(['profile-images/user-123/photo.jpg']),
    );
  });

  it('given upload succeeds, then Continue label switches to "Continue"', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/new', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockResolvedValueOnce('profile-images/user-123/photo.jpg');

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    expect(await screen.findByText(CONTINUE_LABEL)).toBeTruthy();
  });

  it('given permission granted and picker cancelled, then uploadPhoto NOT called', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({ canceled: true, assets: [] });

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    expect(mockUploadPhoto).not.toHaveBeenCalled();
    expect(mockSetProfileImageKeys).not.toHaveBeenCalled();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// AC (iii): upload failure shows toast + retry button
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — AC (iii): upload failure shows toast + retry', () => {
  it('given s3_put_failed error, then toast with error message is shown', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/fail', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'S3 PUT failed with HTTP 503'),
    );

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    await waitFor(() => {
      expect(
        screen.getByText(t('onboarding.photos.uploadError_s3_put_failed')),
      ).toBeTruthy();
    });
  });

  it('given presign_failed error, then toast with presign error message is shown', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/fail', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('presign_failed', 'Presign failed'),
    );

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    await waitFor(() => {
      expect(
        screen.getByText(t('onboarding.photos.uploadError_presign_failed')),
      ).toBeTruthy();
    });
  });

  it('given upload failure, then setProfileImageKeys is NOT called with the failed URI', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/fail', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'S3 PUT failed'),
    );

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    // setProfileImageKeys may be called but must NOT contain an objectKey for the failed tile.
    // The failed tile has no objectKey — draft keys array should be empty (no uploads succeeded).
    if (mockSetProfileImageKeys.mock.calls.length > 0) {
      const lastCall = mockSetProfileImageKeys.mock.calls[mockSetProfileImageKeys.mock.calls.length - 1];
      expect(lastCall[0]).toEqual([]);
    }
  });

  it('given upload failure, then retry button appears on the failed tile', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/fail', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'S3 PUT failed'),
    );

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    await waitFor(() => {
      expect(screen.getByTestId('tile-retry-0')).toBeTruthy();
    });
  });

  it('given retry button tapped, then uploadPhoto is called again', async () => {
    // First attempt fails.
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/retry', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'First attempt failed'),
    );

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    // Second attempt succeeds.
    mockUploadPhoto.mockResolvedValueOnce('profile-images/user-123/retried.jpg');

    const retryBtn = await screen.findByTestId('tile-retry-0');
    await act(async () => {
      fireEvent.press(retryBtn);
    });

    expect(mockUploadPhoto).toHaveBeenCalledTimes(2);
  });

  it('given retry succeeds, then objectKey is pushed into draft profile_image_keys', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/retry', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'First attempt failed'),
    );

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    mockUploadPhoto.mockResolvedValueOnce('profile-images/user-123/retried.jpg');

    const retryBtn = await screen.findByTestId('tile-retry-0');
    await act(async () => {
      fireEvent.press(retryBtn);
    });

    await waitFor(() => {
      expect(mockSetProfileImageKeys).toHaveBeenCalledWith(
        expect.arrayContaining(['profile-images/user-123/retried.jpg']),
      );
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// AC (vii): spinner shown while uploading
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — AC (vii): spinner overlay while uploading', () => {
  it('given upload in-flight, then spinner overlay is rendered on the tile', async () => {
    // uploadPhoto never resolves — simulates in-flight state.
    mockUploadPhoto.mockReturnValue(new Promise(() => {}));
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/new', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    expect(screen.getByTestId('tile-uploading-0')).toBeTruthy();
  });

  it('given upload completes, then spinner overlay is removed', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/new', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockResolvedValueOnce('profile-images/done.jpg');

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    await waitFor(() => {
      expect(screen.queryByTestId('tile-uploading-0')).toBeNull();
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// AC (vi): remove drops the objectKey from draft
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — AC (vi): remove drops objectKey from draft', () => {
  it('given 1 pre-populated objectKey, when "x" is tapped, then setProfileImageKeys called with empty array', async () => {
    renderScreen([], ['s3://photo-key-1']);

    const removeBadge = await screen.findByLabelText(TILE_REMOVE_LABEL);
    await act(async () => {
      fireEvent.press(removeBadge);
    });

    expect(mockSetProfileImageKeys).toHaveBeenCalledWith([]);
  });

  it('given 2 pre-populated objectKeys, when first "x" is tapped, then second key remains', async () => {
    renderScreen([], ['s3://photo-key-1', 's3://photo-key-2']);

    const removeBadges = await screen.findAllByLabelText(TILE_REMOVE_LABEL);
    const firstBadge = removeBadges[0];
    if (firstBadge === undefined) throw new Error('No remove badges found');
    await act(async () => {
      fireEvent.press(firstBadge);
    });

    expect(mockSetProfileImageKeys).toHaveBeenCalledWith(['s3://photo-key-2']);
  });

  it('given 1 pre-populated key, after removal Continue label reverts to "Add photos"', async () => {
    renderScreen([], ['s3://photo-key-1']);

    const removeBadge = await screen.findByLabelText(TILE_REMOVE_LABEL);
    await act(async () => {
      fireEvent.press(removeBadge);
    });

    expect(await screen.findByText(ADD_PHOTOS_LABEL)).toBeTruthy();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// AC (ix): permission-denied → hint shown, Continue disabled
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — AC (ix): permission denied', () => {
  it('given permission denied, then grant-access hint is shown on the empty tiles', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('denied');

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    fireEvent.press(firstTile);

    await waitFor(() => {
      const hints = screen.getAllByText(t('onboarding.photos.grantAccessHint'));
      expect(hints.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('given permission denied, then Continue button label is "Add photos" and stays disabled', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('denied');

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    fireEvent.press(firstTile);

    const btn = await screen.findByLabelText(ADD_PHOTOS_LABEL);
    await waitFor(() => {
      expect(btn.props.accessibilityState?.disabled).toBe(true);
    });
  });

  it('given permission denied, then uploadPhoto is NOT called', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('denied');

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    expect(mockUploadPhoto).not.toHaveBeenCalled();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// AC (x): tile-body tap after upload re-opens picker and replaces entry
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — AC (x): tile-body tap on uploaded tile replaces entry', () => {
  it('given 1 pre-populated key, when tile body tapped and picker returns new asset, then upload is re-triggered', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/replaced', mimeType: 'image/jpeg', fileName: 'replaced.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockResolvedValueOnce('profile-images/replaced.jpg');

    renderScreen([], ['s3://original-key']);

    const filledTileLabel = t('onboarding.photos.tileAccessibilityFilled').replace('{{index}}', '1');
    const filledTile = await screen.findByLabelText(filledTileLabel);

    await act(async () => {
      fireEvent.press(filledTile);
    });

    expect(mockRequestMediaLibraryPermission).not.toHaveBeenCalled();
    expect(mockUploadPhoto).toHaveBeenCalledTimes(1);
  });

  it('given 1 pre-populated key, when tile body tapped and picker cancelled, then key unchanged', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({ canceled: true, assets: [] });

    renderScreen([], ['s3://original-key']);

    const filledTileLabel = t('onboarding.photos.tileAccessibilityFilled').replace('{{index}}', '1');
    const filledTile = await screen.findByLabelText(filledTileLabel);

    await act(async () => {
      fireEvent.press(filledTile);
    });

    expect(mockUploadPhoto).not.toHaveBeenCalled();
    expect(mockSetProfileImageKeys).not.toHaveBeenCalled();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// RETRY label displayed on failed tile
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — retry button label', () => {
  it('given upload failure, retry button shows the retry label', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/fail', mimeType: 'image/jpeg', fileName: 'photo.jpg', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('presign_failed', 'Presign failed'),
    );

    renderScreen();

    const tiles = screen.getAllByLabelText(TILE_EMPTY_LABEL);
    const firstTile = tiles[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    await waitFor(() => {
      expect(screen.getByText(RETRY_LABEL)).toBeTruthy();
    });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// Early sex save gate: uploads are blocked until the backend holds the sex
// ═════════════════════════════════════════════════════════════════════════════

describe('Page28PhotosScreen — uploads gated on the early sex save', () => {
  it('given the sex save is in flight, then a saving indicator shows and tapping a tile does not open the picker', async () => {
    mockSexSave.status = 'saving';
    renderScreen();

    expect(screen.getByTestId('sex-save-saving')).toBeTruthy();

    const firstTile = screen.getAllByLabelText(TILE_EMPTY_LABEL)[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    expect(mockRequestMediaLibraryPermission).not.toHaveBeenCalled();
    expect(mockLaunchImageLibraryAsync).not.toHaveBeenCalled();
    expect(mockUploadPhoto).not.toHaveBeenCalled();
  });

  it('given the sex save failed, then the error and a Retry button show, and Retry calls the hook retry', async () => {
    mockSexSave.status = 'error';
    mockSexSave.errorMessage = t('onboarding.sexSave.failed');
    renderScreen();

    expect(screen.getByText(t('onboarding.sexSave.failed'))).toBeTruthy();
    fireEvent.press(screen.getByTestId('sex-save-retry'));
    expect(mockSexSave.retry).toHaveBeenCalledTimes(1);

    const firstTile = screen.getAllByLabelText(TILE_EMPTY_LABEL)[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });
    expect(mockUploadPhoto).not.toHaveBeenCalled();
  });

  it('given the sex is saved, then no status block is shown', () => {
    renderScreen();

    expect(screen.queryByTestId('sex-save-saving')).toBeNull();
    expect(screen.queryByTestId('sex-save-error')).toBeNull();
  });

  it('given upload fails with sex_not_configured, then the dedicated toast message is shown', async () => {
    mockRequestMediaLibraryPermission.mockResolvedValueOnce('granted');
    mockLaunchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: 'content://photo/new', fileName: 'photo.png', width: 100, height: 100, type: 'image', base64: null, exif: null }],
    });
    mockUploadPhoto.mockRejectedValueOnce(new PhotoUploadError('sex_not_configured', 'x'));
    renderScreen();

    const firstTile = screen.getAllByLabelText(TILE_EMPTY_LABEL)[0];
    if (firstTile === undefined) throw new Error('No tiles found');
    await act(async () => {
      fireEvent.press(firstTile);
    });

    expect(screen.getByText(t('onboarding.photos.uploadError_sex_not_configured'))).toBeTruthy();
    expect(mockUploadPhoto).toHaveBeenCalledWith(
      { uri: 'content://photo/new', fileName: 'photo.png' },
      'profile_image',
      expect.any(Function),
    );
  });
});
