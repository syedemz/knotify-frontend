import React, { useMemo } from "react";
import { StyleSheet, View, Text as RNText } from "react-native";
import { useTheme } from "@/theme";
import { textStyles } from "@/theme/typography";
import type { Theme } from "@/theme/theme";
import type { Sex } from "@/assets/dummyPhotoRegistry";
import type { DisplayPhoto } from "@/types/api/DisplayPhoto";
import { UserPhoto } from "./UserPhoto";

/**
 * Size preset for the avatar.
 *
 * - `'sm'`: 32px
 * - `'md'`: 48px (default)
 * - `'lg'`: 64px
 * - `'xl'`: 96px
 */
export type AvatarSize = "sm" | "md" | "lg" | "xl";

/**
 * Props for the `Avatar` component.
 */
export interface AvatarProps {
  /**
   * The server-decided picture, drawn through `UserPhoto`. When `undefined`,
   * or when it is the default picture and `sex` is unknown, the initials
   * fallback is rendered.
   */
  displayPhoto?: DisplayPhoto;
  /**
   * Picks the default picture (`Male1` / `Female3`) for a person without a
   * photo or avatar.
   */
  sex?: Sex | null;
  /**
   * Called once when a signed photo URL no longer loads. Pass the owning
   * query's `refetch`.
   */
  onExpired?: () => Promise<unknown>;
  /**
   * Initials to display when no image URI is provided (1–2 characters).
   *
   * @default '?'
   */
  initials?: string;
  /**
   * Size preset.
   *
   * @default 'md'
   */
  size?: AvatarSize;
  /**
   * Accessibility label. Required for screen reader support.
   */
  accessibilityLabel: string;
}

/** Pixel dimensions for each avatar size preset. */
const SIZE_PX: Record<AvatarSize, number> = {
  sm: 32,
  md: 48,
  lg: 64,
  xl: 96,
};

/**
 * Circular avatar component with a picture-or-initials fallback.
 *
 * When a `displayPhoto` is supplied, the picture is drawn by `UserPhoto`
 * (always the small `thumb` file). Otherwise a filled circle in
 * `accent.tertiary` shows up to 2 initials characters. All appearance values
 * derive from theme tokens.
 *
 * @example
 * ```tsx
 * <Avatar displayPhoto={friend.display_photo} sex={friend.sex} accessibilityLabel="Aisha's photo" />
 * <Avatar initials="AK" size="lg" accessibilityLabel="Aisha Khan" />
 * ```
 */
export function Avatar({
  displayPhoto,
  sex,
  onExpired,
  initials = "?",
  size = "md",
  accessibilityLabel,
}: AvatarProps) {
  const theme = useTheme();
  const px = SIZE_PX[size];
  const styles = useMemo(
    () => createStyles(theme, px),
    [theme, px],
  );

  const picture =
    displayPhoto !== undefined &&
    !(displayPhoto.kind === "default" && (sex === null || sex === undefined))
      ? displayPhoto
      : null;

  return (
    <View
      style={styles.container}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="image"
    >
      {picture !== null ? (
        <UserPhoto
          displayPhoto={picture}
          sex={sex}
          size="thumb"
          accessibilityLabel={accessibilityLabel}
          onExpired={onExpired}
        />
      ) : (
        <RNText style={styles.initials}>
          {initials.slice(0, 2).toUpperCase()}
        </RNText>
      )}
    </View>
  );
}

function createStyles(theme: Theme, px: number) {
  return StyleSheet.create({
    container: {
      width: px,
      height: px,
      borderRadius: px / 2,
      backgroundColor: theme.colors.accent.tertiary,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    initials: {
      ...textStyles.label.md,
      color: theme.colors.text.inverse,
      fontSize: px * 0.35,
      lineHeight: px * 0.45,
    },
  });
}
