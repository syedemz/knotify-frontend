/**
 * DualThumbSlider — age-range dual-thumb slider for the FilterScreen.
 *
 * Implements a dual-thumb range slider using two overlapping
 * `@react-native-community/slider` instances — a well-established technique
 * that avoids adding a new dependency (`@miblanchard/react-native-slider`).
 * Decision: single existing dep approach chosen over new dep per PRD rule §1.5.
 *
 * Visual implementation:
 * - Two RNCSlider components are absolutely positioned on top of one another.
 * - The lower (min) thumb's range spans [min, max]; its `zIndex` is raised when
 *   the min thumb is at the high end so gestures can still reach the max thumb.
 * - A styled filled track strip is drawn between the two thumb positions using
 *   a `View` with computed `left`/`right` percentages.
 *
 * Constraints enforced in-component:
 * - `minValue` is always clamped to `[absoluteMin, maxValue]`.
 * - `maxValue` is always clamped to `[minValue, absoluteMax]`.
 *
 * @module components/catalog/DualThumbSlider
 */

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import RNCSlider from '@react-native-community/slider';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Props for `DualThumbSlider`.
 */
export interface DualThumbSliderProps {
  /**
   * Absolute minimum of the slider range.
   * @default 23
   */
  absoluteMin: number;

  /**
   * Absolute maximum of the slider range.
   * @default 65
   */
  absoluteMax: number;

  /**
   * Currently selected minimum value (left thumb).
   */
  minValue: number;

  /**
   * Currently selected maximum value (right thumb).
   */
  maxValue: number;

  /**
   * Callback fired when the minimum thumb value changes.
   * @param value - The new minimum value.
   */
  onMinChange: (value: number) => void;

  /**
   * Callback fired when the maximum thumb value changes.
   * @param value - The new maximum value.
   */
  onMaxChange: (value: number) => void;

  /**
   * Increment step between values.
   * @default 1
   */
  step?: number;

  /**
   * Accessibility label for the minimum-value thumb.
   */
  accessibilityLabelMin?: string;

  /**
   * Accessibility label for the maximum-value thumb.
   */
  accessibilityLabelMax?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

/**
 * Dual-thumb range slider built from two overlapping `@react-native-community/slider`
 * instances. Renders a filled track between the two thumb positions using
 * themed design tokens from `theme.md §9.13`.
 *
 * @example
 * ```tsx
 * <DualThumbSlider
 *   absoluteMin={23}
 *   absoluteMax={65}
 *   minValue={ageMin}
 *   maxValue={ageMax}
 *   onMinChange={(v) => dispatch({ type: 'SET_AGE_MIN', payload: v })}
 *   onMaxChange={(v) => dispatch({ type: 'SET_AGE_MAX', payload: v })}
 * />
 * ```
 */
export function DualThumbSlider({
  absoluteMin,
  absoluteMax,
  minValue,
  maxValue,
  onMinChange,
  onMaxChange,
  step = 1,
  accessibilityLabelMin,
  accessibilityLabelMax,
}: DualThumbSliderProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const range = absoluteMax - absoluteMin;

  // Percentage positions of each thumb for the filled-track computation.
  const leftPct = range > 0 ? (minValue - absoluteMin) / range : 0;
  const rightPct = range > 0 ? (maxValue - absoluteMin) / range : 1;

  // Raise the z-index of the min thumb so it can be reached when both thumbs
  // crowd toward the max end. This is necessary because the max slider sits on
  // top by default.
  const minThumbOnTop = minValue > absoluteMax - (range / 10);

  function handleMinChange(value: number): void {
    // Prevent min from exceeding max.
    const clamped = Math.min(value, maxValue);
    onMinChange(clamped);
  }

  function handleMaxChange(value: number): void {
    // Prevent max from going below min.
    const clamped = Math.max(value, minValue);
    onMaxChange(clamped);
  }

  return (
    <View style={styles.container} testID="dual-thumb-slider">
      {/* Background track */}
      <View style={styles.trackBackground} />

      {/* Filled range track between the two thumbs */}
      <View
        style={[
          styles.trackFilled,
          {
            left: `${leftPct * 100}%` as unknown as number,
            right: `${(1 - rightPct) * 100}%` as unknown as number,
          },
        ]}
      />

      {/* Min thumb slider (positioned underneath by default) */}
      <View
        style={[
          styles.sliderOverlay,
          minThumbOnTop ? styles.sliderOnTop : styles.sliderBehind,
        ]}
      >
        <RNCSlider
          minimumValue={absoluteMin}
          maximumValue={absoluteMax}
          value={minValue}
          onValueChange={handleMinChange}
          step={step}
          minimumTrackTintColor="transparent"
          maximumTrackTintColor="transparent"
          thumbTintColor={theme.colors.text.primary}
          style={styles.slider}
          accessibilityLabel={accessibilityLabelMin ?? 'Minimum age'}
          testID="dual-thumb-slider-min"
        />
      </View>

      {/* Max thumb slider (on top) */}
      <View
        style={[
          styles.sliderOverlay,
          minThumbOnTop ? styles.sliderBehind : styles.sliderOnTop,
        ]}
      >
        <RNCSlider
          minimumValue={absoluteMin}
          maximumValue={absoluteMax}
          value={maxValue}
          onValueChange={handleMaxChange}
          step={step}
          minimumTrackTintColor="transparent"
          maximumTrackTintColor="transparent"
          thumbTintColor={theme.colors.text.primary}
          style={styles.slider}
          accessibilityLabel={accessibilityLabelMax ?? 'Maximum age'}
          testID="dual-thumb-slider-max"
        />
      </View>
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

function createStyles(theme: Theme) {
  return StyleSheet.create({
    container: {
      width: '100%',
      height: 44,
      justifyContent: 'center',
    },
    trackBackground: {
      position: 'absolute',
      left: 10,
      right: 10,
      height: 2,
      borderRadius: 1,
      backgroundColor: theme.colors.border.strong,
      alignSelf: 'center',
    },
    trackFilled: {
      position: 'absolute',
      height: 2,
      borderRadius: 1,
      backgroundColor: theme.colors.text.primary,
      alignSelf: 'center',
      // left and right are set inline as percentage strings via the style array.
    },
    sliderOverlay: {
      position: 'absolute',
      left: 0,
      right: 0,
    },
    sliderOnTop: {
      zIndex: 2,
    },
    sliderBehind: {
      zIndex: 1,
    },
    slider: {
      width: '100%',
      height: 44,
    },
  });
}
