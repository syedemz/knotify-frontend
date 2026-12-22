/**
 * Unit tests for src/services/push/expoPush.ts (story 17.F2.3).
 *
 * Acceptance criteria covered:
 * - `platform` field is included in the POST body when registration succeeds.
 * - `platform` is `'ios'` when `Platform.OS === 'ios'`.
 * - `platform` is `'android'` when `Platform.OS === 'android'`.
 * - Short-circuits (returns null, no POST) in mock-auth mode.
 * - Short-circuits (returns null, no POST) on simulator (`Device.isDevice === false`).
 * - Short-circuits (returns null, no POST) when permission is denied.
 * - Happy-path returns the token string.
 */

// ── Module mocks ──────────────────────────────────────────────────────────

const mockRequest = jest.fn();
jest.mock('@/services/api/httpClient', () => ({
  request: (...args: unknown[]) => mockRequest(...args),
}));

const mockRequestNotificationPermission = jest.fn();
jest.mock('@/services/permissions', () => ({
  requestNotificationPermission: (...args: unknown[]) =>
    mockRequestNotificationPermission(...args),
}));

const mockGetExpoPushTokenAsync = jest.fn();
jest.mock('expo-notifications', () => ({
  getExpoPushTokenAsync: (...args: unknown[]) =>
    mockGetExpoPushTokenAsync(...args),
}));

let mockIsDevice = true;
jest.mock('expo-device', () => ({
  get isDevice() {
    return mockIsDevice;
  },
}));

// SecureStore is used to persist the device_id across launches.
// Jest hoists `jest.mock()` factory calls above the module's top-level
// statements, so the factory can only reference identifiers whose names
// start with `mock` (Jest's own escape hatch for this hoisting rule).
const mockSecureStoreMap = new Map<string, string>();
function resetSecureStore(): void {
  mockSecureStoreMap.clear();
}
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStoreMap.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMap.set(key, value);
  }),
}));

let mockIsMockAuth = false;
jest.mock('@/config/env', () => ({
  env: {
    get isMockAuth() {
      return mockIsMockAuth;
    },
    isMock: false,
    apiBaseUrl: 'https://api.example.invalid',
    apiAuthHeader: 'Authorization',
    apiTokenPrefix: 'Bearer',
    appsyncUrl: 'https://appsync.example.invalid/graphql',
    appsyncRealtimeUrl: 'wss://appsync.example.invalid/realtime',
    cognitoRegion: 'eu-central-1',
    cognitoUserPoolId: 'eu-central-1_test',
    cognitoAppClientId: 'testClientId',
    pushRegisterEndpoint: '/v1/push-tokens',
    photoCloudFrontDomain: 'https://cdn.example.invalid',
    name: 'dev',
  },
}));

// ── Import under test (after mocks) ──────────────────────────────────────

import { Platform } from 'react-native';
import {
  registerForPushNotifications,
  unregisterPushToken,
  UNREGISTER_TIMEOUT_MS,
} from '@/services/push/expoPush';

// ── Helpers ───────────────────────────────────────────────────────────────

/** Temporarily override Platform.OS for the duration of a test. */
function setPlatformOS(os: string): void {
  Object.defineProperty(Platform, 'OS', { value: os, writable: true, configurable: true });
}

// ── Setup / teardown ──────────────────────────────────────────────────────

const originalPlatformOS = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  resetSecureStore();
  mockIsDevice = true;
  mockIsMockAuth = false;
  setPlatformOS('ios');
  mockRequestNotificationPermission.mockResolvedValue('granted');
  mockGetExpoPushTokenAsync.mockResolvedValue({ data: 'ExponentPushToken[test123]' });
  mockRequest.mockResolvedValue(undefined);
});

afterEach(() => {
  Object.defineProperty(Platform, 'OS', {
    value: originalPlatformOS,
    writable: true,
    configurable: true,
  });
});

// ── Platform field in POST body ───────────────────────────────────────────

describe('registerForPushNotifications — platform field', () => {
  it('given Platform.OS is ios, when registration succeeds, then POST body includes platform: ios', async () => {
    setPlatformOS('ios');

    await registerForPushNotifications();

    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        path: '/push-tokens',
        body: expect.objectContaining({ platform: 'ios' }),
      }),
    );
  });

  it('given Platform.OS is android, when registration succeeds, then POST body includes platform: android', async () => {
    setPlatformOS('android');

    await registerForPushNotifications();

    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        path: '/push-tokens',
        body: expect.objectContaining({ platform: 'android' }),
      }),
    );
  });

  it('given registration succeeds, then POST body includes push_token, platform, and a device_id UUID', async () => {
    setPlatformOS('ios');
    const expectedToken = 'ExponentPushToken[test123]';
    mockGetExpoPushTokenAsync.mockResolvedValue({ data: expectedToken });

    await registerForPushNotifications();

    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          push_token: expectedToken,
          platform: 'ios',
          device_id: expect.stringMatching(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
          ),
        }),
      }),
    );
  });
});

// ── Mock-auth short-circuit ───────────────────────────────────────────────

describe('registerForPushNotifications — mock-auth mode', () => {
  it('given isMockAuth is true, when called, then returns null without calling request', async () => {
    mockIsMockAuth = true;

    const result = await registerForPushNotifications();

    expect(result).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('given isMockAuth is true, when called, then does not request permission', async () => {
    mockIsMockAuth = true;

    await registerForPushNotifications();

    expect(mockRequestNotificationPermission).not.toHaveBeenCalled();
  });
});

// ── Simulator short-circuit ───────────────────────────────────────────────

describe('registerForPushNotifications — simulator', () => {
  it('given Device.isDevice is false, when called, then returns null without calling request', async () => {
    mockIsDevice = false;

    const result = await registerForPushNotifications();

    expect(result).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

// ── Permission denied ─────────────────────────────────────────────────────

describe('registerForPushNotifications — permission denied', () => {
  it('given permission is denied, when called, then returns null without calling request', async () => {
    mockRequestNotificationPermission.mockResolvedValue('denied');

    const result = await registerForPushNotifications();

    expect(result).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

// ── Happy path return value ───────────────────────────────────────────────

describe('registerForPushNotifications — happy path', () => {
  it('given all conditions met, when registration succeeds, then returns the token string', async () => {
    const expectedToken = 'ExponentPushToken[abc456]';
    mockGetExpoPushTokenAsync.mockResolvedValue({ data: expectedToken });

    const result = await registerForPushNotifications();

    expect(result).toBe(expectedToken);
  });
});

describe('unregisterPushToken', () => {
  const DEVICE_KEY = 'knotify.push.deviceId';

  it('given a registered device, when called, then DELETEs this device id', async () => {
    mockSecureStoreMap.set(DEVICE_KEY, 'device-abc');

    await unregisterPushToken();

    expect(mockRequest).toHaveBeenCalledWith({ method: 'DELETE', path: '/push-tokens/device-abc' });
  });

  it('given this install never registered, when called, then makes no request and creates no device id', async () => {
    await unregisterPushToken();

    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockSecureStoreMap.has(DEVICE_KEY)).toBe(false);
  });

  it('given mock-auth mode, when called, then makes no request', async () => {
    mockIsMockAuth = true;
    mockSecureStoreMap.set(DEVICE_KEY, 'device-abc');

    await unregisterPushToken();

    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('given the request fails, when called, then resolves without throwing', async () => {
    mockSecureStoreMap.set(DEVICE_KEY, 'device-abc');
    mockRequest.mockRejectedValueOnce(new Error('offline'));
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    await expect(unregisterPushToken()).resolves.toBeUndefined();
  });

  it('given the request hangs, when called, then gives up after the timeout', async () => {
    jest.useFakeTimers();
    try {
      mockSecureStoreMap.set(DEVICE_KEY, 'device-abc');
      mockRequest.mockReturnValueOnce(new Promise(() => undefined));
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);

      const pending = unregisterPushToken();
      await jest.advanceTimersByTimeAsync(UNREGISTER_TIMEOUT_MS + 10);

      await expect(pending).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
