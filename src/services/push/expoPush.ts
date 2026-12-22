/**
 * Expo push notification registration.
 *
 * `registerForPushNotifications()` registers this device; `unregisterPushToken()`
 * removes the signed-in account's row for it on sign-out. Registration follows the three-step flow documented in the Expo push notifications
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
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { request } from '../api/httpClient';
import { requestNotificationPermission } from '@/services/permissions';
import { env } from '@/config/env';

/**
 * SecureStore key for a persistent per-install device identifier. Generated
 * lazily the first time a push token is registered; reused thereafter so the
 * backend's push_notification_tokens row for this install stays keyed to a
 * stable id (otherwise every cold-boot would create a new row — the backend
 * contract treats same `device_id` as "refresh existing row, don't duplicate").
 */
const DEVICE_ID_STORE_KEY = 'knotify.push.deviceId';

// ── Public API ────────────────────────────────────────────────────────────

/**
 * Shape of the push-token registration request body sent to the backend.
 *
 * Matches `POST /v1/push-tokens` backend contract (shipped pre-phase-15).
 */
interface RegisterPushTokenBody {
  /** Expo push token string (format: `ExponentPushToken[...]`). */
  push_token: string;
  /**
   * The OS platform of the registering device.
   *
   * The backend uses this to route the push via the correct Expo delivery
   * channel and to partition the `push_notification_tokens` table records.
   */
  platform: 'ios' | 'android';
  /**
   * Stable per-install UUID. The backend uses this as the partition key so
   * subsequent registrations with the same `device_id` refresh the row
   * (push_token / platform / app_version / last_seen) instead of creating
   * a duplicate.
   */
  device_id: string;
}

/**
 * UUID v4 generated from Math.random() — NOT cryptographically secure but
 * adequate for a device identifier that is written once per install and
 * then read verbatim forever after. Hermes (the current RN runtime) does
 * not expose `crypto.randomUUID()`, and we deliberately avoid pulling in
 * `expo-crypto` just for this one call.
 */
function generateDeviceId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Returns a stable UUID for this install. Generated once and persisted in
 * SecureStore so cold-boots reuse the same identifier (preventing
 * duplicate push_notification_tokens rows on the backend).
 */
async function getOrCreateDeviceId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(DEVICE_ID_STORE_KEY);
  if (existing) return existing;
  const fresh = generateDeviceId();
  await SecureStore.setItemAsync(DEVICE_ID_STORE_KEY, fresh);
  return fresh;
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
    // eslint-disable-next-line no-console
    console.warn('[push] skipping — Device.isDevice=false (likely emulator)');
    return null;
  }

  const permissionStatus = await requestNotificationPermission();
  if (permissionStatus !== 'granted') {
    // eslint-disable-next-line no-console
    console.warn(
      `[push] skipping — notification permission not granted (status=${permissionStatus}). ` +
        'Enable in Settings → Apps → Knotify → Notifications, or reinstall to re-prompt.',
    );
    return null;
  }

  const pushToken = await Notifications.getExpoPushTokenAsync();
  const tokenValue = pushToken.data;

  const platform: 'ios' | 'android' = Platform.OS === 'ios' ? 'ios' : 'android';
  const deviceId = await getOrCreateDeviceId();

  // eslint-disable-next-line no-console
  console.log(
    `[push] obtained Expo token (${tokenValue.slice(0, 32)}...); POSTing to /push-tokens (device_id=${deviceId})`,
  );

  // `env.apiBaseUrl` already includes the `/v1` stage prefix (see
  // backendConfig.<env>.json → restApi.baseUrl). Every REST path in
  // `services/api/endpoints.ts` is bare (e.g. `/match/deck`, `/profile/me`),
  // relying on that prefix. An earlier version of this file duplicated `/v1`
  // which produced `https://<cf>/v1/v1/push-tokens` → 404.
  //
  // Backend contract (push_tokens/handler.py):
  //   { push_token: string, platform: 'ios'|'android', device_id: string }
  // All three are REQUIRED — missing push_token returns 400 push_token_required,
  // missing device_id returns 400 device_id_required.
  await request<void>({
    method: 'POST',
    path: '/push-tokens',
    body: {
      push_token: tokenValue,
      platform,
      device_id: deviceId,
    } satisfies RegisterPushTokenBody,
  });

  // eslint-disable-next-line no-console
  console.log('[push] registration complete');

  return tokenValue;
}

/** Sign-out waits at most this long for the unregister call before going on. */
export const UNREGISTER_TIMEOUT_MS = 3000;

/**
 * Removes the signed-in account's push token row for this device
 * (`DELETE /v1/push-tokens/{device_id}`), so the account's pushes stop
 * reaching this phone once someone else signs in on it.
 *
 * Call BEFORE the Cognito sign-out: the request needs the current session.
 * Never throws and never delays sign-out by more than
 * {@link UNREGISTER_TIMEOUT_MS}: sign-out must work offline. The backend also
 * removes another account's row when a new account registers the same
 * device, so a missed call here is repaired at the next sign-in.
 *
 * Does nothing in mock-auth mode or when this install never registered
 * (no stored device id, e.g. an emulator).
 */
export async function unregisterPushToken(): Promise<void> {
  if (env.isMockAuth) return;
  try {
    const deviceId = await SecureStore.getItemAsync(DEVICE_ID_STORE_KEY);
    if (!deviceId) return;
    const call = request<void>({
      method: 'DELETE',
      path: `/push-tokens/${encodeURIComponent(deviceId)}`,
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), UNREGISTER_TIMEOUT_MS);
    });
    const outcome = await Promise.race([call.then(() => 'done' as const), timeout]);
    if (timer !== undefined) clearTimeout(timer);
    if (outcome === 'timeout') {
      call.catch(() => undefined);
      console.warn('[push] level=WARN message="unregister timed out; signing out anyway"');
    }
  } catch (err) {
    console.warn('[push] level=WARN message="could not unregister the push token; signing out anyway"', String(err));
  }
}
