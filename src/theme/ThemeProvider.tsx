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

/**
 * Props for the `ThemeProvider` component.
 */
export interface ThemeProviderProps {
  children: React.ReactNode;
  /**
   * Initial theme-mode selection used before the user has flipped the switch.
   *
   * Defaults to `"system"` so the component behaves like plain-vanilla RN
   * (follow the OS colour scheme). The real app in `App.tsx` passes `"light"`
   * explicitly because the dark palette currently has several unresolved
   * contrast issues on secondary screens — flip that back to `"system"` once
   * the dark theme is polished. Keeping `"system"` as the component default
   * preserves the behaviour that existing component tests rely on (they mock
   * `useColorScheme` and expect the provider to pick it up).
   */
  initialMode?: ThemeMode;
}

export function ThemeProvider({
  children,
  initialMode = "system",
}: ThemeProviderProps) {
  const systemScheme = useColorScheme();
  const [override, setOverride] = useState<ThemeMode>(initialMode);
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
