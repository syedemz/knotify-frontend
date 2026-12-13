/**
 * Light tests for the throwaway reels player prototype (story 18.F6.1).
 * It builds the player page with the app id as the page address, keeps only a
 * small fixed set of players mounted, and is reachable in dev builds only.
 */

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/services/api/endpoints', () => ({
  newsApi: { getPage: jest.fn(() => new Promise(() => {})) },
}));

import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { SocialHomeScreen } from '@/features/social/screens/SocialHomeScreen';
import { ReelsPrototypeScreen } from '@/features/social/prototype/ReelsPrototypeScreen';
import {
  buildPlayerHtml,
  PLAYER_BASE_URL,
  PROTOTYPE_SHORTS_IDS,
} from '@/features/social/prototype/reelsPlayerHtml';
import { ThemeProvider } from '@/theme';

describe('reels player page', () => {
  it('given a video id, then the page uses the IFrame API with the app id as origin and sound on', () => {
    const html = buildPlayerHtml('abc123', true);
    expect(PLAYER_BASE_URL).toBe('https://com.knotify.app');
    expect(html).toContain('https://www.youtube.com/iframe_api');
    expect(html).toContain("videoId:'abc123'");
    expect(html).toContain("origin:'https://com.knotify.app'");
    expect(html).toContain('autoplay:1');
    expect(html).not.toContain('.mute()');
  });

  it('given a prepared page, then autoplay is off', () => {
    expect(buildPlayerHtml('abc123', false)).toContain('autoplay:0');
  });

  it('given the prototype list, then it holds 10 distinct ids', () => {
    expect(new Set(PROTOTYPE_SHORTS_IDS).size).toBe(10);
  });
});

describe('ReelsPrototypeScreen', () => {
  function renderPrototype() {
    const utils = render(<ReelsPrototypeScreen />);
    act(() => {
      fireEvent(utils.getByTestId('reels-prototype-screen'), 'layout', {
        nativeEvent: { layout: { width: 360, height: 700 } },
      });
    });
    return utils;
  }

  it('given the screen opens, then only the current and the next player are mounted', () => {
    const { queryByTestId } = renderPrototype();
    expect(queryByTestId('reels-proto-webview-0')).not.toBeNull();
    expect(queryByTestId('reels-proto-webview-1')).not.toBeNull();
    expect(queryByTestId('reels-proto-webview-2')).toBeNull();
  });

  it('given Next is pressed, then the window moves and the old player is unmounted', () => {
    const { getAllByTestId, queryByTestId } = renderPrototype();
    fireEvent.press(getAllByTestId('reels-proto-next')[0]!);
    expect(queryByTestId('reels-proto-webview-0')).toBeNull();
    expect(queryByTestId('reels-proto-webview-1')).not.toBeNull();
    expect(queryByTestId('reels-proto-webview-2')).not.toBeNull();
  });
});

describe('prototype entry in the Social tab', () => {
  function renderSocial() {
    const client = new QueryClient();
    return render(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <SocialHomeScreen />
        </ThemeProvider>
      </QueryClientProvider>,
    );
  }

  it('given a dev build, then the Reels subtab offers the prototype', () => {
    const { getByTestId, queryByTestId } = renderSocial();
    fireEvent.press(getByTestId('social-tab-reels'));
    expect(queryByTestId('social-reels-prototype-open')).not.toBeNull();
  });

  it('given a release build, then the Reels subtab does not offer the prototype', () => {
    const original = (globalThis as unknown as { __DEV__: boolean }).__DEV__;
    (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
    try {
      const { getByTestId, queryByTestId } = renderSocial();
      fireEvent.press(getByTestId('social-tab-reels'));
      expect(queryByTestId('social-reels-prototype-open')).toBeNull();
    } finally {
      (globalThis as unknown as { __DEV__: boolean }).__DEV__ = original;
    }
  });
});
