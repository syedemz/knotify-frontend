import { useEffect } from "react";
import { Platform, View, Text, StyleSheet } from "react-native";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ThemeProvider } from "@/theme";
import { LanguageProvider } from "@/state/i18n/LanguageProvider";
import { QueryProvider } from "@/state/query/QueryProvider";
import { AuthProvider } from "@/state/auth/AuthProvider";
import { OwnProfileProvider } from "@/state/ownProfile/OwnProfileProvider";
// TODO(mock-only): remove when real backend + JWT claim decode ship
import { OnboardingCompletionProvider } from "@/state/onboardingCompletion/OnboardingCompletionProvider";
// TODO(mock-only): remove BookmarksProvider when real bookmark backend ships
import { BookmarksProvider } from "@/state/bookmarks/BookmarksProvider";
import { GlobalToastHost } from "@/state/toast/GlobalToastHost";
import { RootNavigator } from "@/navigation/RootNavigator";
import { linking } from "@/navigation/linking";
import { navigationRef } from "@/navigation/navigationRef";

// Mock-mode dispatch (EXPO_PUBLIC_API_MODE=mock) is handled inside
// httpClient.request() — it forwards to src/services/api/mocks/mockRequest.ts
// when env.isMock is true. No MSW worker is started here.

// Keep the splash screen visible while fonts are loading.
SplashScreen.preventAutoHideAsync();

// ── Foreground push banner ─────────────────────────────────────────────────
// Without this handler, all foreground pushes are silenced by default on both
// iOS and Android. Set at module scope so it is registered before any
// component mounts and before the first push can arrive.
//
// Chat-message pushes are suppressed when the user is ALREADY viewing the
// chat list OR already in the matching chat room — showing a banner on top
// of those screens is pure noise. The cache invalidation in
// `notificationHandlers.ts` still fires regardless (that path runs on push
// arrival independent of the banner-visibility decision), so unread counts
// and message lists refresh in the background either way.
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification.request.content.data as
      | { type?: string; room_id?: string }
      | undefined;

    if (data?.type === 'chat_message' && navigationRef.isReady()) {
      const current = navigationRef.getCurrentRoute();
      // navigationRef.getCurrentRoute() returns the DEEPEST focused route at
      // runtime (nested stack / tab leaves), but its TypeScript return type
      // is narrowed to the ROOT param list only. Cast to `string` so we can
      // compare against nested route names like `ChatListScreen` /
      // `ChatRoomScreen` without the (incorrect) narrow-type error.
      const currentName = current?.name as string | undefined;
      const currentParams = current?.params as { roomId?: string } | undefined;

      const onChatList = currentName === 'ChatListScreen' || currentName === 'Chat';
      const onThisRoom =
        currentName === 'ChatRoomScreen' &&
        typeof data.room_id === 'string' &&
        currentParams?.roomId === data.room_id;

      if (onChatList || onThisRoom) {
        return {
          shouldShowBanner: false,
          shouldShowList: false,
          shouldPlaySound: false,
          shouldSetBadge: false,
        };
      }
    }

    return {
      // shouldShowAlert is deprecated in SDK 53+ — use shouldShowBanner + shouldShowList.
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    };
  },
});

// ── Android notification channel ──────────────────────────────────────────
// Android 8+ requires a channel before notifications can be displayed.
// The brand colour (#E91E6B = brandPink) matches theme.colors.notification.dot
// (lightColors.notification.dot = palette.brandPink).
// TODO(asset): replace `null` with the app icon resource name once the
// final logo asset is added to android/app/src/main/res/.
if (Platform.OS === "android") {
  Notifications.setNotificationChannelAsync("default", {
    name: "Default",
    importance: Notifications.AndroidImportance.MAX,
    lightColor: "#E91E6B",
  });
}

/**
 * Required Plus Jakarta Sans weights (primary English font).
 * Filenames must exactly match the `fontFamily.primary.*` values in
 * `src/theme/typography.ts`.
 */
const PLUS_JAKARTA_SANS_FONTS = {
  "PlusJakartaSans-Regular": require("./src/assets/fonts/PlusJakartaSans-Regular.ttf"),
  "PlusJakartaSans-Medium": require("./src/assets/fonts/PlusJakartaSans-Medium.ttf"),
  "PlusJakartaSans-SemiBold": require("./src/assets/fonts/PlusJakartaSans-SemiBold.ttf"),
  "PlusJakartaSans-Bold": require("./src/assets/fonts/PlusJakartaSans-Bold.ttf"),
  "PlusJakartaSans-ExtraBold": require("./src/assets/fonts/PlusJakartaSans-ExtraBold.ttf"),
} as const;

/**
 * Required Noto Nastaliq Urdu weights (Urdu script font, SIL OFL).
 * Filenames must exactly match the `fontFamily.urdu.*` values in
 * `src/theme/typography.ts`.
 *
 * The physical .ttf files must be present at `src/assets/fonts/`.
 * Startup fails with a readable error if any file is missing — there is
 * no silent fallback.
 */
const NOTO_NASTALIQ_URDU_FONTS = {
  "NotoNastaliqUrdu-Regular": require("./src/assets/fonts/NotoNastaliqUrdu-Regular.ttf"),
  "NotoNastaliqUrdu-Medium": require("./src/assets/fonts/NotoNastaliqUrdu-Medium.ttf"),
  "NotoNastaliqUrdu-SemiBold": require("./src/assets/fonts/NotoNastaliqUrdu-SemiBold.ttf"),
  "NotoNastaliqUrdu-Bold": require("./src/assets/fonts/NotoNastaliqUrdu-Bold.ttf"),
} as const;

const ALL_FONTS = {
  ...PLUS_JAKARTA_SANS_FONTS,
  ...NOTO_NASTALIQ_URDU_FONTS,
};

/**
 * Root application component.
 *
 * Responsibilities:
 * 1. Load all required fonts (Plus Jakarta Sans + Noto Nastaliq Urdu) before
 *    rendering any UI.
 * 2. Hold the splash screen visible until fonts are ready.
 * 3. Surface a readable error screen if font loading fails instead of falling
 *    back to system fonts silently.
 * 4. Compose providers in the canonical order (§7.2, §7.3, §15.6):
 *      GestureHandlerRootView → SafeAreaProvider → fonts loaded →
 *      ThemeProvider → LanguageProvider → QueryProvider → AuthProvider →
 *      NavigationContainer → RootNavigator
 *
 * `GestureHandlerRootView` is required at the outermost position by
 * `@gorhom/bottom-sheet` (installed in story 1.6; TODO(app-root) resolved).
 * `SafeAreaProvider` from `react-native-safe-area-context` provides the
 * safe-area insets used by `Screen` and `AppTabs`.
 */
export default function App() {
  const [fontsLoaded, fontError] = useFonts(ALL_FONTS);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  // Block render until fonts resolve (success or error).
  if (!fontsLoaded && !fontError) {
    return null;
  }

  // Font loading failed — surface a readable error instead of silently falling
  // back to the system font. This surfaces missing .ttf files at startup.
  if (fontError) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorTitle}>Font loading failed</Text>
        <Text style={styles.errorMessage}>
          One or more required font files could not be loaded.{"\n\n"}
          Required files in src/assets/fonts/:{"\n"}
          {Object.keys(ALL_FONTS).join("\n")}{"\n\n"}
          Error: {fontError.message}
        </Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        {/*
          Pinned to "light" until the dark palette's contrast issues on
          secondary screens are resolved. Users can still switch via
          AppearanceSection (setMode / toggleTheme). Flip back to omitting
          initialMode (default "system") once the dark theme is polished.
        */}
        <ThemeProvider initialMode="light">
          <LanguageProvider>
            <QueryProvider>
              <AuthProvider>
                <OwnProfileProvider>
                {/* TODO(mock-only): remove OnboardingCompletionProvider when real backend + JWT claim decode ship */}
                <OnboardingCompletionProvider>
                  {/* TODO(mock-only): remove BookmarksProvider when real bookmark backend ships */}
                  <BookmarksProvider>
                    <NavigationContainer ref={navigationRef} linking={linking}>
                      <RootNavigator />
                    </NavigationContainer>
                    <GlobalToastHost />
                  </BookmarksProvider>
                </OnboardingCompletionProvider>
                </OwnProfileProvider>
              </AuthProvider>
            </QueryProvider>
          </LanguageProvider>
        </ThemeProvider>
      </SafeAreaProvider>
      <StatusBar style="auto" />
    </GestureHandlerRootView>
  );
}

// Minimal static styles for the pre-theme error screen and the root container.
// These intentionally do not use theme tokens because ThemeProvider may not
// be mounted when the error state is reached.
const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  errorContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#FFF",
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#E63946",
    marginBottom: 12,
  },
  errorMessage: {
    fontSize: 13,
    color: "#4A4F58",
    textAlign: "center",
    lineHeight: 20,
  },
});
