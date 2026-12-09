/**
 * Global navigation ref.
 *
 * A `createNavigationContainerRef` instance passed to `NavigationContainer`
 * in `App.tsx`. Gives non-component code (e.g. push-notification tap handlers
 * that execute while the app may be backgrounded or cold-launching) a stable
 * handle to the navigation container so they can dispatch navigation actions
 * without being inside the React component tree.
 *
 * Usage:
 * - Pass to `NavigationContainer` via the `ref` prop in `App.tsx`.
 * - Call `navigationRef.navigate(...)` from any module after the ref has been
 *   attached (i.e. after the `NavigationContainer` renders).
 * - Guard with `navigationRef.isReady()` before dispatching if the caller
 *   might run before the navigator has mounted.
 *
 * @module navigation/navigationRef
 */

import { createNavigationContainerRef } from '@react-navigation/native';
import type { AppTabsParamList } from './types';

/**
 * Stable reference to the root `NavigationContainer`.
 *
 * Pass to `<NavigationContainer ref={navigationRef} ...>` in `App.tsx`.
 * Guards against pre-mount calls via `.isReady()`.
 */
export const navigationRef = createNavigationContainerRef<AppTabsParamList>();
