/**
 * Page 30 — identity document page (story 18.F3.1).
 *
 * Runs the page against an in-memory fake of `/profile/identity-document`
 * (status becomes `uploaded` when `complete` succeeds) with the pickers, the
 * JPEG conversion and the S3 POST replaced at the device boundary.
 *
 * Covers: photo from library and camera, PDF with file name, too-large file,
 * wrong type, network failure then Retry, server refusal (422), Continue only
 * after the server confirms, restore from the server on reopen, Replace,
 * `document_required` notice, status load failure, temporary copies deleted,
 * nothing written to the draft.
 */

import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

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

// Mock react-native-country-flag — used inside CountryPicker for flag images.
jest.mock('react-native-country-flag', () => {
  const RN = require('react-native') as typeof import('react-native');
  const Rct = require('react') as typeof import('react');
  return {
    __esModule: true,
    default: function (props: any) {
      return Rct.createElement(RN.Image, {
        source: { uri: `https://flagcdn.com/w80/${props.isoCode.toLowerCase()}.png` },
        testID: `flag-${props.isoCode}`,
      });
    },
  };
});

/* eslint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */


jest.mock('@react-navigation/native', () => {
  const Rct = require('react') as typeof import('react');
  return { useFocusEffect: (callback: () => void) => Rct.useEffect(callback, [callback]) };
});

// ── Device mocks ──────────────────────────────────────────────────────────────

const mockGetDocumentAsync = jest.fn();
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: (...args: unknown[]) => mockGetDocumentAsync(...args),
}));

const mockLaunchCameraAsync = jest.fn();
const mockLaunchImageLibraryAsync = jest.fn();
jest.mock('expo-image-picker', () => ({
  launchCameraAsync: (...args: unknown[]) => mockLaunchCameraAsync(...args),
  launchImageLibraryAsync: (...args: unknown[]) => mockLaunchImageLibraryAsync(...args),
  MediaType: { Images: 'images' },
}));

const mockCameraPermission = jest.fn();
const mockLibraryPermission = jest.fn();
jest.mock('@/services/permissions', () => ({
  requestCameraPermission: (...args: unknown[]) => mockCameraPermission(...args),
  requestMediaLibraryPermission: (...args: unknown[]) => mockLibraryPermission(...args),
}));

const mockConvert = jest.fn();
jest.mock('@/services/uploads/convertToJpeg', () => ({
  DOCUMENT_MAX_DIMENSION: 2400,
  convertToUploadJpeg: (...args: unknown[]) => mockConvert(...args),
}));

const mockFileSize = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/services/uploads/localFiles', () => ({
  localFileSize: (...args: unknown[]) => mockFileSize(...args),
  deleteLocalFile: (...args: unknown[]) => mockDelete(...args),
}));

// ── In-memory fake of the backend ─────────────────────────────────────────────

const mockServer = {
  status: 'none' as 'none' | 'pending' | 'uploaded',
  failStatus: false,
  completeError: null as unknown,
};
const mockCreateSlot = jest.fn();
const mockComplete = jest.fn();

jest.mock('@/services/api/endpoints', () => ({
  identityDocumentApi: {
    getStatus: async () => {
      if (mockServer.failStatus) throw new Error('offline');
      return { status: mockServer.status };
    },
    createSlot: async (...args: unknown[]) => {
      mockCreateSlot(...args);
      mockServer.status = 'pending';
      return {
        documentId: 'doc-1',
        upload: { url: 'https://s3.example.invalid/', fields: { key: 'k' } },
        minBytes: 1024,
        maxBytes: 10485760,
        expiresAt: '2026-12-13T10:05:00+00:00',
      };
    },
    complete: async (...args: unknown[]) => {
      mockComplete(...args);
      if (mockServer.completeError !== null) throw mockServer.completeError;
      mockServer.status = 'uploaded';
      return { status: 'uploaded' };
    },
  },
}));

// ── useOnboardingDraft mock ───────────────────────────────────────────────────

const mockAdvance = jest.fn();
const mockUpdate = jest.fn();
jest.mock('@/features/onboarding/hooks/useOnboardingDraft', () => ({
  useOnboardingDraft: () => ({ advance: mockAdvance, update: mockUpdate }),
}));

// ── Imports under test ────────────────────────────────────────────────────────

import { ThemeProvider } from '@/theme';
import { t } from '@/labels';
import { ApiError } from '@/services/api/errors';
import { PageIdDocumentScreen } from '@/features/onboarding/screens/PageIdDocumentScreen';

// ── Helpers ───────────────────────────────────────────────────────────────────

const PDF_ASSET = {
  uri: 'file:///cache/DocumentPicker/passport.pdf',
  name: 'passport.pdf',
  size: 483_201,
  mimeType: 'application/pdf',
};

function mockS3(ok = true, status = 204): jest.SpyInstance {
  return jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() => Promise.resolve({ ok, status } as Response));
}

function renderScreen(params?: { documentRequired?: boolean }) {
  const nav = { navigate: jest.fn(), goBack: jest.fn() };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <PageIdDocumentScreen
          navigation={nav as never}
          route={{ key: 'PageIdDocumentScreen', name: 'PageIdDocumentScreen', params } as never}
        />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return { nav };
}

async function waitForOptions(): Promise<void> {
  await waitFor(() => expect(screen.getByTestId('id-document-library')).toBeTruthy());
}

async function press(testID: string): Promise<void> {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
}

function continueButton() {
  return screen.getByLabelText(t('onboarding.idDocument.continueLabel'));
}

function isDisabled(node: { props: Record<string, unknown> }): boolean {
  const state = node.props['accessibilityState'] as { disabled?: boolean } | undefined;
  return node.props['aria-disabled'] === true || state?.disabled === true;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockServer.status = 'none';
  mockServer.failStatus = false;
  mockServer.completeError = null;
  mockCameraPermission.mockResolvedValue('granted');
  mockLibraryPermission.mockResolvedValue('granted');
  mockConvert.mockResolvedValue('file:///cache/ImageManipulator/doc.jpg');
  mockFileSize.mockReturnValue(2_000_000);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('PageIdDocumentScreen — photo', () => {
  it('given no document, when a library photo is uploaded, then Continue unlocks only after the server confirms, copies are deleted and the draft is untouched', async () => {
    mockS3();
    mockLaunchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/ImagePicker/id.heic' }] });
    const { nav } = renderScreen();

    await waitForOptions();
    expect(isDisabled(continueButton())).toBe(true);

    await press('id-document-library');

    await waitFor(() => expect(screen.getByTestId('id-document-uploaded')).toBeTruthy());
    expect(mockConvert).toHaveBeenCalledWith('file:///cache/ImagePicker/id.heic', 2400);
    expect(mockCreateSlot).toHaveBeenCalledWith({ contentType: 'image/jpeg', sizeBytes: 2_000_000 });
    expect(mockComplete).toHaveBeenCalledWith('doc-1');
    await waitFor(() => expect(isDisabled(continueButton())).toBe(false));
    expect(mockDelete).toHaveBeenCalledWith('file:///cache/ImagePicker/id.heic');
    expect(mockDelete).toHaveBeenCalledWith('file:///cache/ImageManipulator/doc.jpg');
    expect(mockUpdate).not.toHaveBeenCalled();

    fireEvent.press(continueButton());
    expect(mockAdvance).toHaveBeenCalledWith(31);
    expect(nav.navigate).toHaveBeenCalledWith('Page30FaceVerifyIntroScreen');
  });

  it('given the camera is chosen, when a photo is taken, then it is uploaded the same way', async () => {
    mockS3();
    mockLaunchCameraAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/Camera/shot.jpg' }] });
    renderScreen();

    await waitForOptions();
    await press('id-document-camera');

    await waitFor(() => expect(screen.getByTestId('id-document-uploaded')).toBeTruthy());
    expect(mockCameraPermission).toHaveBeenCalled();
    expect(mockConvert).toHaveBeenCalledWith('file:///cache/Camera/shot.jpg', 2400);
  });

  it('given camera access is refused, then nothing is picked and an Open Settings hint shows', async () => {
    mockCameraPermission.mockResolvedValue('denied');
    renderScreen();

    await waitForOptions();
    await press('id-document-camera');

    expect(mockLaunchCameraAsync).not.toHaveBeenCalled();
    expect(screen.getByText(t('onboarding.idDocument.permissionDenied'))).toBeTruthy();
  });

  it('given the picker is cancelled, then the options stay and nothing is uploaded', async () => {
    mockLaunchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });
    renderScreen();

    await waitForOptions();
    await press('id-document-library');

    expect(mockCreateSlot).not.toHaveBeenCalled();
    expect(screen.getByTestId('id-document-library')).toBeTruthy();
  });
});

describe('PageIdDocumentScreen — PDF', () => {
  it('given a PDF, when uploaded, then its file name is shown and the file is sent as application/pdf without conversion', async () => {
    mockS3();
    mockGetDocumentAsync.mockResolvedValue({ canceled: false, assets: [PDF_ASSET] });
    renderScreen();

    await waitForOptions();
    await press('id-document-pdf');

    await waitFor(() => expect(screen.getByText('passport.pdf')).toBeTruthy());
    expect(mockConvert).not.toHaveBeenCalled();
    expect(mockCreateSlot).toHaveBeenCalledWith({ contentType: 'application/pdf', sizeBytes: 483_201 });
    expect(mockDelete).toHaveBeenCalledWith(PDF_ASSET.uri);
  });

  it('given a PDF over 10 MB, then the too-large message shows, nothing is requested and Continue stays disabled', async () => {
    mockGetDocumentAsync.mockResolvedValue({ canceled: false, assets: [{ ...PDF_ASSET, size: 11 * 1024 * 1024 }] });
    renderScreen();

    await waitForOptions();
    await press('id-document-pdf');

    await waitFor(() => expect(screen.getByText(t('onboarding.idDocument.error_too_large'))).toBeTruthy());
    expect(mockCreateSlot).not.toHaveBeenCalled();
    expect(isDisabled(continueButton())).toBe(true);
    expect(mockDelete).toHaveBeenCalledWith(PDF_ASSET.uri);
  });

  it('given a Word file, then the wrong-type message shows and nothing is requested', async () => {
    mockGetDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [{ ...PDF_ASSET, name: 'cv.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }],
    });
    renderScreen();

    await waitForOptions();
    await press('id-document-pdf');

    await waitFor(() => expect(screen.getByText(t('onboarding.idDocument.error_unsupported_type'))).toBeTruthy());
    expect(mockCreateSlot).not.toHaveBeenCalled();
  });
});

describe('PageIdDocumentScreen — failures and retry', () => {
  it('given the network drops during the upload, then an error with Retry shows, Continue is disabled, and Retry completes the upload', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Network request failed'));
    fetchSpy.mockImplementation(() => Promise.resolve({ ok: true, status: 204 } as Response));
    mockGetDocumentAsync.mockResolvedValue({ canceled: false, assets: [PDF_ASSET] });
    const { nav } = renderScreen();

    await waitForOptions();
    await press('id-document-pdf');

    await waitFor(() => expect(screen.getByText(t('onboarding.idDocument.error_network'))).toBeTruthy());
    expect(isDisabled(continueButton())).toBe(true);
    expect(mockDelete).not.toHaveBeenCalled();

    await press('id-document-retry');

    await waitFor(() => expect(screen.getByTestId('id-document-uploaded')).toBeTruthy());
    await waitFor(() => expect(isDisabled(continueButton())).toBe(false));
    expect(mockCreateSlot).toHaveBeenCalledTimes(2);
    expect(mockDelete).toHaveBeenCalledWith(PDF_ASSET.uri);
    expect(nav.navigate).not.toHaveBeenCalled();
  });

  it('given the server rejects the file (422), then the invalid-document message shows without Retry and the options stay', async () => {
    mockS3();
    mockServer.completeError = new ApiError(422, 'UNKNOWN', 'invalid_document', false);
    mockGetDocumentAsync.mockResolvedValue({ canceled: false, assets: [PDF_ASSET] });
    renderScreen();

    await waitForOptions();
    await press('id-document-pdf');

    await waitFor(() => expect(screen.getByText(t('onboarding.idDocument.error_invalid_document'))).toBeTruthy());
    expect(screen.queryByTestId('id-document-retry')).toBeNull();
    expect(screen.getByTestId('id-document-pdf')).toBeTruthy();
    expect(isDisabled(continueButton())).toBe(true);
    expect(mockDelete).toHaveBeenCalledWith(PDF_ASSET.uri);
  });

  it('given the upload is running, then an indeterminate progress state shows and Continue is disabled', async () => {
    let finishS3: (value: Response) => void = () => undefined;
    jest.spyOn(globalThis, 'fetch').mockImplementation(
      () => new Promise<Response>((resolve) => { finishS3 = resolve; }),
    );
    mockGetDocumentAsync.mockResolvedValue({ canceled: false, assets: [PDF_ASSET] });
    renderScreen();

    await waitForOptions();
    await press('id-document-pdf');

    await waitFor(() => expect(screen.getByTestId('id-document-progress')).toBeTruthy());
    expect(screen.getByText(t('onboarding.idDocument.uploading'))).toBeTruthy();
    expect(screen.queryByTestId('id-document-pdf')).toBeNull();
    expect(isDisabled(continueButton())).toBe(true);

    await act(async () => {
      finishS3({ ok: true, status: 204 } as Response);
    });
    await waitFor(() => expect(screen.getByTestId('id-document-uploaded')).toBeTruthy());
  });
});

describe('PageIdDocumentScreen — resume from the server', () => {
  it('given the server already holds a document, when the page opens, then it shows uploaded, Continue is enabled and no draft data is needed', async () => {
    mockServer.status = 'uploaded';
    const { nav } = renderScreen();

    await waitFor(() => expect(screen.getByTestId('id-document-uploaded')).toBeTruthy());
    expect(screen.queryByTestId('id-document-pdf')).toBeNull();
    await waitFor(() => expect(isDisabled(continueButton())).toBe(false));

    fireEvent.press(continueButton());
    expect(nav.navigate).toHaveBeenCalledWith('Page30FaceVerifyIntroScreen');
  });

  it('given an uploaded document, when Replace is tapped, then the options show again and Continue stays enabled until a new file fails', async () => {
    mockServer.status = 'uploaded';
    renderScreen();

    await waitFor(() => expect(screen.getByTestId('id-document-uploaded')).toBeTruthy());
    await press('id-document-replace');

    expect(screen.getByTestId('id-document-library')).toBeTruthy();
    expect(screen.queryByTestId('id-document-uploaded')).toBeNull();
    expect(isDisabled(continueButton())).toBe(false);
  });

  it('given a pending status (form issued, nothing accepted), then the options show and Continue is disabled', async () => {
    mockServer.status = 'pending';
    renderScreen();

    await waitForOptions();
    expect(isDisabled(continueButton())).toBe(true);
  });

  it('given the status cannot be loaded, then an error with Retry shows and Continue is disabled', async () => {
    mockServer.failStatus = true;
    renderScreen();

    await waitFor(() => expect(screen.getByTestId('id-document-load-error')).toBeTruthy());
    expect(isDisabled(continueButton())).toBe(true);

    mockServer.failStatus = false;
    mockServer.status = 'uploaded';
    await act(async () => {
      fireEvent.press(screen.getByText(t('onboarding.idDocument.retry')));
    });

    await waitFor(() => expect(screen.getByTestId('id-document-uploaded')).toBeTruthy());
  });
});

describe('PageIdDocumentScreen — copy and routing', () => {
  it('given the page opens, then it states the purpose, the accepted types and that other members never see the document', async () => {
    renderScreen();

    await waitForOptions();
    expect(screen.getByText(t('onboarding.idDocument.purpose'))).toBeTruthy();
    expect(screen.getByText(t('onboarding.idDocument.acceptedTypes'))).toBeTruthy();
    expect(screen.getByText(t('onboarding.idDocument.privacy'))).toBeTruthy();
  });

  it('given the selfie step sent the user back, then the document-required notice shows; it does not show on a normal visit', async () => {
    renderScreen({ documentRequired: true });

    await waitForOptions();
    expect(screen.getByTestId('id-document-required-notice')).toBeTruthy();
  });

  it('given a normal visit, then no document-required notice shows', async () => {
    renderScreen();

    await waitForOptions();
    expect(screen.queryByTestId('id-document-required-notice')).toBeNull();
  });
});
