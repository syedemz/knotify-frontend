import React from 'react';
import { render, screen, act } from '@testing-library/react-native';

import { GlobalToastHost } from '@/state/toast/GlobalToastHost';
import { showToast } from '@/state/toast/toastBus';
import { ThemeProvider } from '@/theme';

describe('GlobalToastHost', () => {
  it('renders messages sent through showToast', () => {
    render(
      <ThemeProvider initialMode="light">
        <GlobalToastHost />
      </ThemeProvider>,
    );
    expect(screen.queryByRole('alert')).toBeNull();
    act(() => showToast('Hello there', 'info'));
    expect(screen.getByText('Hello there')).toBeTruthy();
  });

  it('showToast is a no-op with no host mounted', () => {
    expect(() => showToast('nobody listening')).not.toThrow();
  });
});
