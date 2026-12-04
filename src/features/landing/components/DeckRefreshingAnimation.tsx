/**
 * DeckRefreshingAnimation — three-dot pulse animation for the between-deck
 * loading state.
 *
 * Renders three dots in `theme.colors.accent.primary`. Each dot pulses via
 * a scale animation (0.6 → 1 → 0.6, 600 ms cycle), staggered 150 ms apart
 * so they chase each other in a wave. The loop runs for as long as the
 * component is mounted and stops cleanly on unmount.
 *
 * Uses only `Animated` from `react-native` (no extra animation library) with
 * `useNativeDriver: true` on every `Animated.timing` call.
 *
 * @module features/landing/components/DeckRefreshingAnimation
 */

import React, { useEffect, useRef, useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

// ── Constants ─────────────────────────────────────────────────────────────────

/** Full cycle duration for one dot's scale animation (ms). */
const CYCLE_DURATION_MS = 600;

/** Scale at the "compressed" beat. */
const SCALE_MIN = 0.6;

/** Scale at the "expanded" beat. */
const SCALE_MAX = 1;

/** Stagger offset between consecutive dots (ms). */
const STAGGER_MS = 150;

/** Number of pulsing dots. */
const DOT_COUNT = 3;

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Creates a looping scale animation for a single dot, staggered by
 * `delayMs` before the first cycle. Returns the loop animation object so
 * the caller can call `.start()` and `.stop()`.
 *
 * @param value - The `Animated.Value` instance controlling the dot's scale.
 * @param delayMs - Delay in milliseconds before the first pulse begins.
 * @returns The `Animated.CompositeAnimation` loop, ready to start.
 */
function createDotAnimation(
  value: Animated.Value,
  delayMs: number,
): Animated.CompositeAnimation {
  const halfCycle = CYCLE_DURATION_MS / 2;

  return Animated.loop(
    Animated.sequence([
      // Delay at the initial scale before the dot starts pulsing.
      Animated.delay(delayMs),
      // Expand
      Animated.timing(value, {
        toValue: SCALE_MAX,
        duration: halfCycle,
        useNativeDriver: true,
      }),
      // Contract
      Animated.timing(value, {
        toValue: SCALE_MIN,
        duration: halfCycle,
        useNativeDriver: true,
      }),
    ]),
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Props for `DeckRefreshingAnimation`.
 */
export interface DeckRefreshingAnimationProps {
  /** Test ID for the root container. */
  testID?: string;
}

/**
 * Between-deck loading animation shown while the next page of deck profiles
 * is being fetched.
 *
 * Three dots in `theme.colors.accent.primary` pulse with a staggered wave,
 * centered in the card slot. Animations start on mount and stop on unmount.
 * All animations run on the native thread (`useNativeDriver: true`).
 *
 * @example
 * ```tsx
 * {currentDeckIndex >= deck.length && <DeckRefreshingAnimation />}
 * ```
 */
export function DeckRefreshingAnimation({
  testID = 'deck-refreshing-animation',
}: DeckRefreshingAnimationProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  // One Animated.Value per dot, initialized at SCALE_MIN.
  const scaleValues = useRef<Animated.Value[]>(
    Array.from({ length: DOT_COUNT }, () => new Animated.Value(SCALE_MIN)),
  );

  // One animation per dot.
  const animations = useRef<Animated.CompositeAnimation[]>([]);

  useEffect(() => {
    // Build and start staggered animations.
    animations.current = scaleValues.current.map((value, index) =>
      createDotAnimation(value, index * STAGGER_MS),
    );
    animations.current.forEach((anim) => anim.start());

    return () => {
      // Stop all animations cleanly on unmount to prevent memory leaks.
      animations.current.forEach((anim) => anim.stop());
    };
  }, []);

  return (
    <View
      style={styles.container}
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading more profiles"
    >
      {scaleValues.current.map((scale, index) => (
        <Animated.View
          // Index is stable — these dots never reorder.
          key={index}
          testID={`deck-refreshing-dot-${index}`}
          style={[
            styles.dot,
            { transform: [{ scale }] },
          ]}
        />
      ))}
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    container: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.huge,
    },
    dot: {
      width: 14,
      height: 14,
      borderRadius: 7,
      backgroundColor: theme.colors.accent.primary,
    },
  });
}
