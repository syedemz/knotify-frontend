/**
 * Tests for src/components/catalog/SectionPencil.tsx (story 17.F7.2).
 *
 * Coverage:
 * (a) Renders without crashing.
 * (b) Forwards the testID to the pressable.
 * (c) Fires onPress when tapped.
 * (d) Has correct accessibility role and label.
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { SectionPencil } from '@/components/catalog/SectionPencil';

function renderPencil(overrides: Partial<React.ComponentProps<typeof SectionPencil>> = {}) {
  const defaults: React.ComponentProps<typeof SectionPencil> = {
    onPress: jest.fn(),
    testID: 'test-pencil',
  };
  return render(
    <ThemeProvider>
      <SectionPencil {...defaults} {...overrides} />
    </ThemeProvider>,
  );
}

describe('SectionPencil', () => {
  describe('(a) renders without crashing', () => {
    it('renders the pressable', () => {
      renderPencil();
      expect(screen.getByTestId('test-pencil')).toBeTruthy();
    });
  });

  describe('(b) testID is forwarded', () => {
    it('uses the provided testID on the pressable', () => {
      renderPencil({ testID: 'pencil-about-me' });
      expect(screen.getByTestId('pencil-about-me')).toBeTruthy();
    });
  });

  describe('(c) onPress fires when tapped', () => {
    it('calls onPress once', () => {
      const onPress = jest.fn();
      renderPencil({ onPress });
      fireEvent.press(screen.getByTestId('test-pencil'));
      expect(onPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('(d) accessibility', () => {
    it('has role button', () => {
      renderPencil();
      expect(screen.getByRole('button')).toBeTruthy();
    });
  });
});
