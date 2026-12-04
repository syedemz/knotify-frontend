/**
 * Expo push notification registration.
 *
 * `registerForPushNotifications()` is the single public entry point.
 * It follows the three-step flow documented in the Expo push notifications
 * guide:
 *
 *  1. Check and request OS-level notification permission (via the shared
 *     `@/services/permissions` module — the single source of truth).
 *  2. Obtain the Expo push token (requires a physical device; simulators
 *     return `null` gracefully).
 *  3. POST the token to `/v1/push-tokens` via `httpClient`, including the
 *     `platform` field required by the backend contract.
 *
 * In mock-auth mode (`env.isMockAuth === true`), the function short-circuits
 * before any network call — the mock Cognito environment has no real session
 * and the backend push-tokens endpoint would reject the request anyway.
 * Choice rationale: guard inside the helper (not at the callsite) so the
 * AuthProvider stays unaware of mock-mode details; the helper is the boundary
 * closest to the network call.
 *
 * The UI wiring (where to call this on first authenticated boot) lives in
 * `src/state/auth/AuthProvider.tsx` (story 17.F2.3).
 *
 * @module services/push/expoPush
 */

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { request } from '../api/httpClient';
import { requestNotificationPermission } from '@/services/permissions';
import { env } from '@/config/env';

// ── Public API ────────────────────────────────────────────────────────────

/**
 * Shape of the push-token registration request body sent to the backend.
 *
 * Matches `POST /v1/push-tokens` backend contract (shipped pre-phase-15).
 */
interface RegisterPushTokenBody {
  /** Expo push token string (format: `ExponentPushToken[...]`). */
  token: string;
  /**
   * The OS platform of the registering device.
   *
   * The backend uses this to route the push via the correct Expo delivery
   * channel and to partition the `push_devices` DynamoDB table records.
   */
  platform: 'ios' | 'android';
}

/**
 * Registers the device for Expo push notifications.
 *
 * Steps:
 * 1. Short-circuits and returns `null` in mock-auth mode (no real session).
 * 2. Skips and returns `null` if running on a simulator (physical device
 *    required for push tokens).
 * 3. Requests notification permission. Returns `null` if the user declines.
 * 4. Fetches the Expo push token.
 * 5. POSTs `{ token, platform }` to `POST /v1/push-tokens` via `httpClient`.
 * 6. Returns the token string so the caller can store or log it.
 *
 * Called from `src/state/auth/AuthProvider.tsx` exactly once per auth
 * session when `status` transitions to `'authenticated'`.
 *
 * @returns The registered Expo push token, or `null` if registration was
 *   skipped (mock-auth mode, simulator) or denied (user declined permission).
 * @throws {@link ApiError} If the POST to `/v1/push-tokens` fails.
 */
export async function registerForPushNotifications(): Promise<string | null> {
  // In mock-auth mode there is no real Cognito session — the backend would
  // reject the request. Short-circuit here so the AuthProvider stays clean.
  if (env.isMockAuth) {
    return null;
  }

  // Push tokens are only available on physical devices.
  if (!Device.isDevice) {
    return null;
  }

  const permissionStatus = await requestNotificationPermission();
  if (permissionStatus !== 'granted') {
    return null;
  }

  const pushToken = await Notifications.getExpoPushTokenAsync();
  const tokenValue = pushToken.data;

  const platform: 'ios' | 'android' = Platform.OS === 'ios' ? 'ios' : 'android';

  await request<void>({
    method: 'POST',
    path: '/v1/push-tokens',
    body: { token: tokenValue, platform } satisfies RegisterPushTokenBody,
  });

  return tokenValue;
}
