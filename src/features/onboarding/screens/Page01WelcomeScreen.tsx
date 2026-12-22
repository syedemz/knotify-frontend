/**
 * Page 1 — Welcome screen with language toggle sheet.
 *
 * Renders a full-screen background image, the Knotify logo, the app title,
 * and two stacked CTA buttons. A top-left globe icon opens a BottomSheet
 * that lets the user switch between English and Urdu locales.
 *
 * Per architecture §11.2 row 1:
 * - "Continue with email" navigates to Page02EmailScreen.
 * - "Continue with Google" signs in with Google. A new user continues at
 *   Page 4 (Pages 2 and 3 do not apply); a user with an unfinished profile
 *   resumes at their checkpoint; a complete profile lands in the app.
 *   Closing the browser shows no error; a rejection shows its message.
 *
 * The language sheet delegates the RTL-reload flow entirely to
 * `LanguageProvider.setLocale()` — no Alert is shown here.
 *
 * @module features/onboarding/screens/Page01WelcomeScreen
 */

import React, { useState, useCallback } from "react";
import { View } from "react-native";
import { Globe } from "lucide-react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import {
  ScreenBackground,
  Box,
  Column,
  Row,
  Spacer,
  Image,
  Icon,
  Heading,
  Text,
  Button,
  BottomSheet,
  TouchableArea,
} from "@/components";
import { t } from "@/labels";
import { images } from "@/config/images";
import { useLocale } from "@/state/i18n/LanguageProvider";
import type { SupportedLocale } from "@/state/i18n/LanguageProvider";
import type { OnboardingStackParamList } from "@/navigation/types";
import { useGoogleContinue } from "../hooks/useGoogleContinue";

type Props = NativeStackScreenProps<
  OnboardingStackParamList,
  "Page01WelcomeScreen"
>;

/**
 * Page 1 of the onboarding wizard: Welcome screen.
 *
 * Shows the full-screen background image, logo, app name, and sign-in CTAs.
 * A globe icon in the top-left opens a language selection bottom sheet.
 */
export function Page01WelcomeScreen({ navigation }: Props): React.JSX.Element {
  const [sheetOpen, setSheetOpen] = useState(false);
  const { setLocale } = useLocale();

  const openSheet = useCallback(() => {
    setSheetOpen(true);
  }, []);

  const closeSheet = useCallback(() => {
    setSheetOpen(false);
  }, []);

  const handleLocaleSelect = useCallback(
    (locale: SupportedLocale) => {
      setLocale(locale);
      closeSheet();
    },
    [setLocale, closeSheet],
  );

  const handleContinueEmail = useCallback(() => {
    navigation.navigate("Page02EmailScreen");
  }, [navigation]);

  const google = useGoogleContinue(navigation);

  const handleLogIn = useCallback(() => {
    navigation.navigate("LoginScreen");
  }, [navigation]);

  return (
    <ScreenBackground source={images.onboarding.background} safe>
      <Column flex>
        {/* Top row: language toggle */}
        <Row paddingX="lg" paddingY="sm">
          <TouchableArea
            onPress={openSheet}
            accessibilityLabel={t("onboarding.language.sheetTitle")}
          >
            <Icon icon={Globe} size="md" color="inverse" />
          </TouchableArea>
        </Row>

        {/* Center: logo + title */}
        <Column flex align="center" justify="center" gap="sm">
          <Image
            source={images.onboarding.logo}
            width={120}
            height={120}
            contentFit="contain"
            accessibilityLabel={t("onboarding.welcome.title")}
          />
          <Heading
            variant="display.md"
            color="inverse"
            align="center"
          >
            {t("onboarding.welcome.title")}
          </Heading>
        </Column>

        {/* Bottom: CTA buttons + returning-user login link */}
        <Box paddingX="lg" paddingBottom="xxl">
          <Column gap="md">
            <Button
              label={t("onboarding.welcome.continueEmail")}
              onPress={handleContinueEmail}
              variant="primary"
            />
            <Button
              label={t("onboarding.welcome.continueGoogle")}
              onPress={google.start}
              variant="ghost"
              loading={google.loading}
            />
            {google.errorKey !== null && (
              <View accessibilityRole="alert" testID="welcome-google-error">
                <Text variant="body.sm" color="inverse" align="center">
                  {t(google.errorKey)}
                </Text>
              </View>
            )}
            <Row justify="center" gap="xs" align="center">
              <Text variant="body.sm" color="inverse">
                {t("onboarding.welcome.returningUserPrompt")}
              </Text>
              <TouchableArea
                onPress={handleLogIn}
                accessibilityLabel={t("onboarding.welcome.logInLink")}
                testID="welcome-log-in-link"
              >
                <Text variant="label.md" color="inverse">
                  {t("onboarding.welcome.logInLink")}
                </Text>
              </TouchableArea>
            </Row>
          </Column>
        </Box>
      </Column>

      {/* Language selection bottom sheet */}
      <BottomSheet
        visible={sheetOpen}
        onDismiss={closeSheet}
        snapPoints={["30%"]}
      >
        <Column gap="sm">
          <Text variant="label.lg" color="primary">
            {t("onboarding.language.sheetTitle")}
          </Text>
          <Spacer size="xs" />
          <TouchableArea
            onPress={() => handleLocaleSelect("en")}
            accessibilityLabel={t("onboarding.language.optionEnglish")}
          >
            <Text variant="body.lg" color="primary">
              {t("onboarding.language.optionEnglish")}
            </Text>
          </TouchableArea>
          <TouchableArea
            onPress={() => handleLocaleSelect("ur")}
            accessibilityLabel={t("onboarding.language.optionUrdu")}
          >
            <Text variant="body.lg" color="primary">
              {t("onboarding.language.optionUrdu")}
            </Text>
          </TouchableArea>
        </Column>
      </BottomSheet>
    </ScreenBackground>
  );
}
