/**
 * Tests for SocialHomeScreen (story 18.F5.1).
 *
 * AC coverage:
 * (a) Three subtabs render: Kashmir News, International News, Reels.
 * (b) Only the visible subtab body is mounted.
 * (c) Selecting a subtab swaps the body.
 * (d) Five tab labels fit a 360 dp bar (72 dp per tab) in English and Urdu, and
 *     the subtab labels are never truncated (no numberOfLines) in either language.
 */

jest.mock('react-native-safe-area-context', () => {
  const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
  return {
    useSafeAreaInsets: function () { return INSETS; },
  };
});

jest.mock('@/services/api/endpoints', () => ({
  newsApi: { getPage: jest.fn(() => new Promise(() => {})) },
  reelsApi: { getPage: jest.fn(() => new Promise(() => {})) },
}));

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
}));

import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { SocialHomeScreen } from '@/features/social/screens/SocialHomeScreen';
import { t, setActiveLocale } from '@/labels';
import { ThemeProvider } from '@/theme';

function renderScreen() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <SocialHomeScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  setActiveLocale('en');
});

describe('SocialHomeScreen', () => {
  it('given the screen renders, then the three subtabs are present', () => {
    const { getByTestId } = renderScreen();
    expect(getByTestId('social-tab-kashmirNews')).toBeTruthy();
    expect(getByTestId('social-tab-internationalNews')).toBeTruthy();
    expect(getByTestId('social-tab-reels')).toBeTruthy();
  });

  it('given the screen opens, then only the Kashmir News body is mounted', () => {
    const { queryByTestId } = renderScreen();
    expect(queryByTestId('social-body-kashmirNews')).not.toBeNull();
    expect(queryByTestId('social-body-internationalNews')).toBeNull();
    expect(queryByTestId('social-body-reels')).toBeNull();
  });

  it('given a subtab is pressed, then its body replaces the previous one', () => {
    const { getByTestId, queryByTestId } = renderScreen();
    fireEvent.press(getByTestId('social-tab-reels'));
    expect(queryByTestId('social-body-reels')).not.toBeNull();
    expect(queryByTestId('social-body-kashmirNews')).toBeNull();

    fireEvent.press(getByTestId('social-tab-internationalNews'));
    expect(queryByTestId('social-body-internationalNews')).not.toBeNull();
    expect(queryByTestId('social-body-reels')).toBeNull();
  });

  it.each(['en', 'ur'] as const)(
    'given %s, then subtab labels are not clamped to a line count',
    (locale) => {
      setActiveLocale(locale);
      const { getByText } = renderScreen();
      for (const key of [
        'social.tabs.kashmirNews',
        'social.tabs.internationalNews',
        'social.tabs.reels',
      ] as const) {
        expect(getByText(t(key)).props.numberOfLines).toBeUndefined();
      }
    },
  );

  it.each(['en', 'ur'] as const)(
    'given %s, then no bottom-tab label has a word wider than a 72 dp slot (360 dp / 5 tabs)',
    (locale) => {
      setActiveLocale(locale);
      // Tab labels wrap at spaces (10 sp font, about 5 dp per character), so the
      // longest single word decides whether a label fits the slot.
      const MAX_WORD_CHARS = 10;
      for (const key of [
        'nav.tabs.marriage',
        'nav.tabs.explore',
        'nav.tabs.social',
        'nav.tabs.chat',
        'nav.tabs.menu',
      ] as const) {
        const longestWord = Math.max(...t(key).split(' ').map((w) => w.length));
        expect(longestWord).toBeLessThanOrEqual(MAX_WORD_CHARS);
      }
    },
  );
});
