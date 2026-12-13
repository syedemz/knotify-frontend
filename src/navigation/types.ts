/**
 * Navigation ParamList type declarations for every navigator in the app.
 *
 * Every `useNavigation` and `useRoute` call in the codebase must be typed
 * against one of these param lists. New navigators added in later phases
 * must declare their param list here and import it via `@/navigation/types`.
 *
 * @module navigation/types
 */

import type { NavigatorScreenParams } from "@react-navigation/native";

import type { OnboardingRouteName } from "@/features/onboarding/pageMap";

// ---------------------------------------------------------------------------
// Auth Stack
// ---------------------------------------------------------------------------

/**
 * Route params for the `AuthStack` navigator.
 *
 * Routes: `Login`, `ForgotPassword`, `ResetPassword`.
 * All screens are currently placeholder-only; param shapes are `undefined`
 * until real screens are wired in later phases.
 */
export type AuthStackParamList = {
  Login: undefined;
  ForgotPassword: undefined;
  ResetPassword: undefined;
};

// ---------------------------------------------------------------------------
// Onboarding Stack
// ---------------------------------------------------------------------------

/**
 * Route params for the `OnboardingStack` navigator.
 *
 * Keys 1–32 are typed against `OnboardingRouteName` imported from
 * `src/features/onboarding/pageMap.ts` — the single source of truth for the
 * numbered wizard flow. Adding or renaming a numbered route in `pageMap.ts`
 * is immediately reflected here via the mapped type.
 *
 * `Page32ConfirmSelfieScreen` sits *outside* the numbered wizard — it is a
 * post-capture confirmation step, not part of the progress bar — so it is
 * declared as an intersection here rather than added to `PAGE_MAP`. It
 * carries the captured selfie's `file://` URI as a required param.
 */
export type OnboardingStackParamList = {
  [K in Exclude<OnboardingRouteName, 'PageIdDocumentScreen'>]: undefined;
} & {
  /**
   * Identity-document page. `documentRequired` is set when the selfie step was
   * refused with `document_required` and sent the user back here.
   */
  PageIdDocumentScreen: { documentRequired?: boolean } | undefined;
  Page32ConfirmSelfieScreen: { faceSelfieUri: string };
  /**
   * Sign-in path for returning users with an existing Cognito account.
   * Pushed from Page 1's "Log in" link. Sits inside `OnboardingStack`
   * (not `AuthStack`) because cross-navigator transitions require a
   * RootNavigator swap, which happens state-driven on successful signIn.
   */
  LoginScreen: undefined;
};

// ---------------------------------------------------------------------------
// Menu Stack
// ---------------------------------------------------------------------------

/**
 * Route params for the `MenuStack` nested navigator.
 *
 * Screens: `MenuHomeScreen` (initial) and `MyProfileScreen`.
 * `MyProfileScreen` accepts an optional `initialTab` to open directly on
 * the Preview or Edit segment.
 */
export type MenuStackParamList = {
  MenuHomeScreen: undefined;
  MyProfileScreen: { initialTab?: 'preview' | 'edit' } | undefined;
};

// ---------------------------------------------------------------------------
// Chat Stack
// ---------------------------------------------------------------------------

/**
 * Route params for the `ChatStack` nested navigator (story 15.4).
 *
 * Screens:
 * - `ChatListScreen` (initial) — WhatsApp-style list of chat rooms with last message + timestamp.
 * - `ChatRoomScreen` — per-room message thread (story 15.5 ships the shell;
 *   story 16.5 switches the param to `roomId` per PRD Round-1 BLOCKING 5).
 *
 * `ChatRoomScreen` receives the opaque `roomId` (resolved by
 * `useCreateOrGetRoomMutation` inside `useOpenChatRoom`).
 */
export type ChatStackParamList = {
  ChatListScreen: undefined;
  ChatRoomScreen: { roomId: string };
};

// ---------------------------------------------------------------------------
// Explore Stack
// ---------------------------------------------------------------------------

/**
 * Route params for the `ExploreStack` nested navigator (story 13.5).
 *
 * Screens:
 * - `ExploreHomeScreen` (initial) — Friends + Requests + Bookmarks subtabs.
 * - `FriendsListScreen` — full standalone list of the signed-in user's friends
 *   (story 16.2). Accepts no params.
 * - `BlockedUsersScreen` — full standalone list of the signed-in user's blocked
 *   users (story 16.10). Accepts no params.
 * - `OtherProfileScreen` — full profile view, pushed from list rows.
 * - `BookmarkDeckViewScreen` — full deck view for a bookmarked profile (story 14.3
 *   registers the type + placeholder; story 14.4 ships the real screen).
 *
 * `OtherProfileScreen` receives a `userId` to look up via the friendship
 * registry and a `source` discriminant controlling the access guard and
 * ContactActionsSection visibility.
 *
 * `BookmarkDeckViewScreen` receives the `userId` of the bookmarked profile,
 * resolved via `useBookmarks().getBookmark(userId)`.
 */
export type ExploreStackParamList = {
  ExploreHomeScreen: undefined;
  FriendsListScreen: undefined;
  BlockedUsersScreen: undefined;
  OtherProfileScreen: { userId: string; source: 'friend' | 'request' };
  BookmarkDeckViewScreen: { userId: string };
};

// ---------------------------------------------------------------------------
// Social Stack
// ---------------------------------------------------------------------------

/**
 * Route params for the `SocialStack` nested navigator (story 18.F5.1).
 *
 * Screens:
 * - `SocialHomeScreen` (initial) — Kashmir News | International News | Reels subtabs.
 */
export type SocialStackParamList = {
  SocialHomeScreen: undefined;
};

// ---------------------------------------------------------------------------
// Marriage Stack
// ---------------------------------------------------------------------------

/**
 * Route params for the `MarriageStack` nested navigator (story 17.F5.4).
 *
 * Screens:
 * - `MarriageLandingScreen` (initial) — the swipeable deck of candidate cards.
 * - `FilterScreen` — full-screen filter sheet presented as a native modal.
 */
export type MarriageStackParamList = {
  MarriageLandingScreen: undefined;
  FilterScreen: undefined;
};

// ---------------------------------------------------------------------------
// App Tabs
// ---------------------------------------------------------------------------

/**
 * Route params for the `AppTabs` bottom-tab navigator.
 *
 * Tabs: `Marriage`, `Explore`, `Social`, `Chat`, `Menu`.
 * `Marriage` hosts a nested `MarriageStack` (story 17.F5.4); `Menu` hosts a
 * nested `MenuStack`; `Explore` hosts a nested `ExploreStack` (story 13.5);
 * `Chat` hosts a nested `ChatStack` (story 15.4).
 */
export type AppTabsParamList = {
  Marriage: NavigatorScreenParams<MarriageStackParamList>;
  Explore: NavigatorScreenParams<ExploreStackParamList>;
  Social: NavigatorScreenParams<SocialStackParamList>;
  Chat: NavigatorScreenParams<ChatStackParamList>;
  Menu: NavigatorScreenParams<MenuStackParamList>;
};

// ---------------------------------------------------------------------------
// Root
// ---------------------------------------------------------------------------

/**
 * Root-level param list.
 *
 * Used by `RootNavigator`. The root navigator itself does not expose routes
 * directly — it delegates to `AuthStack`, `OnboardingStack`, or `AppTabs`
 * based on the auth-gate condition (§6.2). This type exists as the canonical
 * anchor for any cross-navigator type reference.
 */
export type RootParamList = {
  AuthStack: undefined;
  OnboardingStack: undefined;
  AppTabs: undefined;
};
