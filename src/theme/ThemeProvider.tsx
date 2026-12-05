import React, { createContext, useContext, useState, useMemo } from "react";
import { useColorScheme } from "react-native";
import { lightTheme, darkTheme, Theme } from "./theme";

export type ThemeMode = "light" | "dark" | "system";

type ThemeContextValue = {
  theme: Theme;
  /** The user's current override — `"system"` means follow the OS color scheme. */
  mode: ThemeMode;
  toggleTheme: () => void;
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  // Default to explicit "light" (not "system"): the dark theme currently has
  // several unresolved contrast issues on secondary screens, so we pin new
  // launches to the light palette. The user can still switch via `setMode`
  // / `toggleTheme` (used by AppearanceSection). Flip back to "system" once
  // the dark theme is polished.
  const [override, setOverride] = useState<ThemeMode>("light");
  const resolvedScheme = override === "system" ? (systemScheme ?? "light") : override;
  const theme = resolvedScheme === "dark" ? darkTheme : lightTheme;

  const value = useMemo(
    () => ({
      theme,
      mode: override,
      toggleTheme: () => setOverride(theme.mode === "dark" ? "light" : "dark"),
      setMode: setOverride,
    }),
    [theme, override],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

/**
 * Returns the current theme object. Must be called within a `ThemeProvider`.
 *
 * @throws {Error} When called outside a `ThemeProvider`.
 * @returns The active {@link Theme} (light or dark).
 */
export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx.theme;
}

/**
 * Returns theme control functions for toggling or setting the color mode.
 * Must be called within a `ThemeProvider`.
 *
 * @throws {Error} When called outside a `ThemeProvider`.
 * @returns `{ toggleTheme, setMode }` — control functions for the active theme.
 */
export function useThemeControls() {
  const ctx = useContext(ThemeContext);
  if (!ctx)
    throw new Error("useThemeControls must be used within ThemeProvider");
  return { mode: ctx.mode, toggleTheme: ctx.toggleTheme, setMode: ctx.setMode };
}
