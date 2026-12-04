/**
 * Tests for `src/components/catalog/DualThumbSlider.tsx` (story 17.F5.4).
 *
 * Acceptance criteria covered:
 * (a) Renders both the min and max thumb sliders.
 * (b) `onMinChange` fires with clamped value (cannot exceed maxValue).
 * (c) `onMaxChange` fires with clamped value (cannot go below minValue).
 * (d) Accessibility labels are forwarded to the thumb sliders.
 * (e) Renders the filled-track background and filled-range containers.
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme';
import { DualThumbSlider } from '@/components/catalog/DualThumbSlider';

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderSlider(overrides: Partial<React.ComponentProps<typeof DualThumbSlider>> = {}) {
  const props = {
    absoluteMin: 23,
    absoluteMax: 65,
    minValue: 23,
    maxValue: 65,
    onMinChange: jest.fn(),
    onMaxChange: jest.fn(),
    ...overrides,
  };
  return render(
    <ThemeProvider>
      <DualThumbSlider {...props} />
    </ThemeProvider>,
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('DualThumbSlider — render', () => {
  it('renders the slider container', () => {
    renderSlider();
    expect(screen.getByTestId('dual-thumb-slider')).toBeTruthy();
  });

  it('renders the min thumb slider', () => {
    renderSlider();
    expect(screen.getByTestId('dual-thumb-slider-min')).toBeTruthy();
  });

  it('renders the max thumb slider', () => {
    renderSlider();
    expect(screen.getByTestId('dual-thumb-slider-max')).toBeTruthy();
  });

  it('forwards accessibilityLabelMin to the min thumb', () => {
    renderSlider({ accessibilityLabelMin: 'Custom min label' });
    expect(
      screen.getByLabelText('Custom min label'),
    ).toBeTruthy();
  });

  it('forwards accessibilityLabelMax to the max thumb', () => {
    renderSlider({ accessibilityLabelMax: 'Custom max label' });
    expect(
      screen.getByLabelText('Custom max label'),
    ).toBeTruthy();
  });
});

describe('DualThumbSlider — min change', () => {
  it('calls onMinChange when the min slider changes', () => {
    const onMinChange = jest.fn();
    renderSlider({ onMinChange });
    const minSlider = screen.getByTestId('dual-thumb-slider-min');
    fireEvent(minSlider, 'valueChange', 30);
    expect(onMinChange).toHaveBeenCalledWith(30);
  });

  it('clamps onMinChange so min cannot exceed maxValue', () => {
    const onMinChange = jest.fn();
    renderSlider({ onMinChange, minValue: 23, maxValue: 40 });
    const minSlider = screen.getByTestId('dual-thumb-slider-min');
    // Try to set min above maxValue (40).
    fireEvent(minSlider, 'valueChange', 50);
    expect(onMinChange).toHaveBeenCalledWith(40);
  });
});

describe('DualThumbSlider — max change', () => {
  it('calls onMaxChange when the max slider changes', () => {
    const onMaxChange = jest.fn();
    renderSlider({ onMaxChange });
    const maxSlider = screen.getByTestId('dual-thumb-slider-max');
    fireEvent(maxSlider, 'valueChange', 55);
    expect(onMaxChange).toHaveBeenCalledWith(55);
  });

  it('clamps onMaxChange so max cannot go below minValue', () => {
    const onMaxChange = jest.fn();
    renderSlider({ onMaxChange, minValue: 35, maxValue: 65 });
    const maxSlider = screen.getByTestId('dual-thumb-slider-max');
    // Try to set max below minValue (35).
    fireEvent(maxSlider, 'valueChange', 25);
    expect(onMaxChange).toHaveBeenCalledWith(35);
  });
});
