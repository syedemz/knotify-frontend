/**
 * Wiring tests for Page31FaceCaptureScreen (story 17.F8.5).
 *
 * Page 31 now captures the selfie, immediately uploads it to S3 via
 * `uploadPhoto`, and writes `draft.selfie_key` on success. The shutter
 * and auto-capture flow are retained; the screen navigates to Page 32 only
 * after a successful upload.
 *
 * AC coverage:
 * (a) Initial render — camera preview and shutter button visible.
 * (b) Shutter tap → setFaceSelfieUri is called with a `file://` URI
 *     (TODO(mock-only) dual-write retained).
 * (c) Capture triggers `uploadPhoto` with kind `'selfie'`.
 * (d) Upload success → `setSelfieKey` called with the returned objectKey.
 * (e) Upload success → navigation.navigate('Page32ConfirmSelfieScreen').
 * (f) Upload failure → retry button is shown; navigation does NOT occur.
 * (g) Continue button is disabled while uploading.
 * (h) Continue button is disabled after upload failure.
 * (i) Continue button is disabled in idle state (before capture).
 * (j) Retry re-attempts uploadPhoto with the same URI.
 * (k) After retry success, navigation.navigate fires and setSelfieKey called.
 */

import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react-native';

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

// ── Standard native module mocks ──────────────────────────────────────────────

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

jest.mock('react-native-reanimated', () => {
  const m = require('react-native-reanimated/mock');
  m.default.call = jest.fn();
  return m;
});

// useFocusEffect requires a NavigationContainer at runtime. Stub it to call
// the effect callback once on mount — mirrors the "focused" behavior for the
// initial render.
jest.mock('@react-navigation/native', () => {
  const Rct = require('react') as typeof import('react');
  return {
    useFocusEffect: (cb: () => void | (() => void)) => {
      Rct.useEffect(() => cb(), [cb]);
    },
  };
});

// ── uploadPhoto mock ──────────────────────────────────────────────────────────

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

const mockSetFaceSelfieUri = jest.fn();
const mockSetSelfieKey = jest.fn();

jest.mock('@/features/onboarding/hooks/useOnboardingDraft', () => ({
  OnboardingDraftProvider: ({ children }: any) => children,
  useOnboardingDraft: () => ({
    update: jest.fn(),
    advance: jest.fn(),
    advanceWithCheckpoint: jest.fn(),
    reset: jest.fn(),
    getDraft: jest.fn(),
    setSiblings: jest.fn(),
    setNotificationPermissionStatus: jest.fn(),
    setLocationPermissionStatus: jest.fn(),
    setPhotoPreviewUris: jest.fn(),
    setFaceSelfieUri: mockSetFaceSelfieUri,
    setSelfieKey: mockSetSelfieKey,
    setProfileImageKeys: jest.fn(),
    clear: jest.fn(),
    isLoading: false,
  }),
}));

// ── useAutoCaptureController mock ─────────────────────────────────────────────

const mockAutoCaptureReset = jest.fn();
const mockAutoCaptureOnFrame = jest.fn();

jest.mock('@/features/onboarding/hooks/useAutoCaptureController', () => ({
  useAutoCaptureController: () => ({
    shouldCapture: false,
    onFrame: mockAutoCaptureOnFrame,
    reset: mockAutoCaptureReset,
  }),
  CONSECUTIVE_FRAMES_REQUIRED: 150,
}));

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */

// ── Imports under test ────────────────────────────────────────────────────────

import { useCameraDevice } from 'react-native-vision-camera';
import { ThemeProvider } from '@/theme';
import { t } from '@/labels';
import { PhotoUploadError } from '@/types/PhotoUploadError';
import { Page31FaceCaptureScreen } from '@/features/onboarding/screens/Page31FaceCaptureScreen';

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
    key: 'Page31FaceCaptureScreen',
    name: 'Page31FaceCaptureScreen' as const,
    params: undefined,
  };
}

function renderScreen(nav = mockNavigation()) {
  return {
    nav,
    ...render(
      <ThemeProvider>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <Page31FaceCaptureScreen navigation={nav as any} route={mockRoute() as any} />
      </ThemeProvider>,
    ),
  };
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockSexSave.status = 'saved';
  mockSexSave.errorMessage = null;
  // The __mocks__/react-native-vision-camera.ts auto-mock returns `undefined`
  // from useCameraDevice by default; override so <Camera> mounts.
  (useCameraDevice as unknown as jest.Mock).mockReturnValue({
    id: 'mock-front',
    position: 'front',
  });
  // Default: upload succeeds with a stable objectKey.
  mockUploadPhoto.mockResolvedValue('selfies/user-123/selfie-abc.jpg');
});

// ── AC (a): initial render ─────────────────────────────────────────────────────

describe('Page31FaceCaptureScreen — AC (a): initial render', () => {
  it('given fresh mount, then page title is visible', () => {
    renderScreen();
    expect(screen.getByText(t('onboarding.faceCapture.title'))).toBeTruthy();
  });

  it('given fresh mount, then shutter button is visible', () => {
    renderScreen();
    expect(screen.getByTestId('shutter-button')).toBeTruthy();
  });

  it('given fresh mount, then camera preview is visible', () => {
    renderScreen();
    expect(screen.getByTestId('camera-preview')).toBeTruthy();
  });

  it('given fresh mount, then continue button is disabled', () => {
    renderScreen();
    const continueBtn = screen.getByTestId('continue-button');
    // The Button component renders with accessibilityState.disabled = true when disabled.
    expect(continueBtn.props.accessibilityState?.disabled).toBe(true);
  });
});

// ── AC (b): capture triggers mock-only setFaceSelfieUri (dual-write) ──────────

describe('Page31FaceCaptureScreen — AC (b): TODO(mock-only) dual-write setFaceSelfieUri', () => {
  it('given shutter button tapped, then setFaceSelfieUri is called with file:// URI', async () => {
    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(mockSetFaceSelfieUri).toHaveBeenCalledWith(
        expect.stringMatching(/^file:\/\//),
      );
    });
  });
});

// ── AC (c): capture triggers uploadPhoto ──────────────────────────────────────

describe('Page31FaceCaptureScreen — AC (c): capture triggers uploadPhoto', () => {
  it('given shutter button tapped, then uploadPhoto is called with kind selfie', async () => {
    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(mockUploadPhoto).toHaveBeenCalledWith(
        expect.objectContaining({ uri: expect.stringMatching(/^file:\/\//) }),
        'selfie',
      );
    });
  });
});

// ── AC (d): upload success → setSelfieKey ─────────────────────────────────────

describe('Page31FaceCaptureScreen — AC (d): upload success writes draft.selfie_key', () => {
  it('given upload succeeds, then setSelfieKey is called with the returned objectKey', async () => {
    const objectKey = 'selfies/user-123/selfie-abc.jpg';
    mockUploadPhoto.mockResolvedValueOnce(objectKey);

    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(mockSetSelfieKey).toHaveBeenCalledWith(objectKey);
    });
  });
});

// ── AC (e): upload success → navigates to Page 32 ────────────────────────────

describe('Page31FaceCaptureScreen — AC (e): upload success navigates to Page 32', () => {
  it('given upload succeeds, then navigation.navigate is called with Page32 + URI param', async () => {
    const { nav } = renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(nav.navigate).toHaveBeenCalledWith(
        'Page32ConfirmSelfieScreen',
        expect.objectContaining({ faceSelfieUri: expect.stringMatching(/^file:\/\//) }),
      );
    });
  });
});

// ── AC (f): upload failure → retry button shown; no navigation ────────────────

describe('Page31FaceCaptureScreen — AC (f): upload failure shows retry button', () => {
  it('given upload fails with s3_put_failed, then retry button is visible', async () => {
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'S3 PUT failed'),
    );

    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('retry-upload-button')).toBeTruthy();
    });
  });

  it('given upload fails, then navigation does NOT occur', async () => {
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('presign_failed', 'presign error'),
    );

    const { nav } = renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('retry-upload-button')).toBeTruthy();
    });

    expect(nav.navigate).not.toHaveBeenCalled();
  });
});

// ── document_required: the selfie step sends the user back to the document ──

describe('Page31FaceCaptureScreen — document_required returns to the identity document page', () => {
  it('given the selfie presign answers document_required, then it navigates to PageIdDocumentScreen with the notice flag and shows no retry', async () => {
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('document_required', 'document required'),
    );

    const { nav } = renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(nav.navigate).toHaveBeenCalledWith('PageIdDocumentScreen', { documentRequired: true });
    });
    expect(screen.queryByTestId('retry-upload-button')).toBeNull();
  });
});

// ── AC (g): Continue disabled while uploading ────────────────────────────────

describe('Page31FaceCaptureScreen — AC (g): Continue disabled while uploading', () => {
  it('given upload in-flight, then continue button is disabled', async () => {
    // Keep upload pending so we can inspect the intermediate state.
    let resolveUpload!: (value: string) => void;
    mockUploadPhoto.mockImplementationOnce(
      () => new Promise<string>((resolve) => { resolveUpload = resolve; }),
    );

    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    // While upload is in-flight, continue button is disabled.
    await waitFor(() => {
      expect(screen.getByTestId('uploading-indicator')).toBeTruthy();
    });

    const continueBtn = screen.getByTestId('continue-button');
    expect(continueBtn.props.accessibilityState?.disabled).toBe(true);

    // Resolve the upload so the component doesn't have dangling promises.
    await act(async () => {
      resolveUpload('selfies/user/key.jpg');
    });
  });
});

// ── AC (h): Continue disabled after upload failure ────────────────────────────

describe('Page31FaceCaptureScreen — AC (h): Continue disabled after upload failure', () => {
  it('given upload fails, then continue button remains disabled', async () => {
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'S3 PUT failed'),
    );

    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('retry-upload-button')).toBeTruthy();
    });

    const continueBtn = screen.getByTestId('continue-button');
    expect(continueBtn.props.accessibilityState?.disabled).toBe(true);
  });
});

// ── AC (i): Continue disabled in idle state ───────────────────────────────────

describe('Page31FaceCaptureScreen — AC (i): Continue disabled before any capture', () => {
  it('given idle state, then continue button is disabled', () => {
    renderScreen();
    const continueBtn = screen.getByTestId('continue-button');
    expect(continueBtn.props.accessibilityState?.disabled).toBe(true);
  });
});

// ── AC (j): Retry re-attempts uploadPhoto ────────────────────────────────────

describe('Page31FaceCaptureScreen — AC (j): Retry re-attempts uploadPhoto', () => {
  it('given upload failed and retry tapped, then uploadPhoto is called again', async () => {
    // First call fails.
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'S3 PUT failed'),
    );
    // Second call (retry) succeeds.
    mockUploadPhoto.mockResolvedValueOnce('selfies/user/retried.jpg');

    renderScreen();

    // Initial capture.
    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('retry-upload-button')).toBeTruthy();
    });

    // Tap retry.
    await act(async () => {
      fireEvent.press(screen.getByTestId('retry-upload-button'));
    });

    await waitFor(() => {
      expect(mockUploadPhoto).toHaveBeenCalledTimes(2);
    });
  });
});

// ── AC (k): After retry success, navigation fires and setSelfieKey called ─────

describe('Page31FaceCaptureScreen — AC (k): retry success navigates and writes key', () => {
  it('given retry succeeds, then navigation.navigate fires with Page32 and setSelfieKey called', async () => {
    const retryKey = 'selfies/user/retried.jpg';

    // First call fails.
    mockUploadPhoto.mockRejectedValueOnce(
      new PhotoUploadError('s3_put_failed', 'S3 PUT failed'),
    );
    // Second call (retry) succeeds.
    mockUploadPhoto.mockResolvedValueOnce(retryKey);

    const { nav } = renderScreen();

    // Initial capture.
    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('retry-upload-button')).toBeTruthy();
    });

    // Tap retry.
    await act(async () => {
      fireEvent.press(screen.getByTestId('retry-upload-button'));
    });

    await waitFor(() => {
      expect(mockSetSelfieKey).toHaveBeenCalledWith(retryKey);
      expect(nav.navigate).toHaveBeenCalledWith(
        'Page32ConfirmSelfieScreen',
        expect.objectContaining({ faceSelfieUri: expect.stringMatching(/^file:\/\//) }),
      );
    });
  });
});

// ── Early sex save gate ───────────────────────────────────────────────────────

describe('Page31FaceCaptureScreen — selfie upload gated on the early sex save', () => {
  it('given the sex save is in flight, then the shutter is disabled and no upload starts', async () => {
    mockSexSave.status = 'saving';
    renderScreen();

    expect(screen.getByTestId('sex-save-saving')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    expect(mockUploadPhoto).not.toHaveBeenCalled();
  });

  it('given the sex save failed, then Retry is offered and no upload starts', async () => {
    mockSexSave.status = 'error';
    mockSexSave.errorMessage = 'nope';
    renderScreen();

    fireEvent.press(screen.getByTestId('sex-save-retry'));
    expect(mockSexSave.retry).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });
    expect(mockUploadPhoto).not.toHaveBeenCalled();
  });

  it('given a capture, then uploadPhoto receives only uri and a .jpg fileName', async () => {
    renderScreen();

    await act(async () => {
      fireEvent.press(screen.getByTestId('shutter-button'));
    });

    await waitFor(() => {
      expect(mockUploadPhoto).toHaveBeenCalledWith(
        { uri: expect.stringMatching(/^file:\/\//), fileName: expect.stringMatching(/^selfie_\d+\.jpg$/) },
        'selfie',
      );
    });
  });
});
