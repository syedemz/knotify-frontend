/**
 * Hand-picked Instagram reels in the reels feed (story 18.F6.3): the embed,
 * the preview card when it cannot be shown, the placeholder title and channel,
 * and the unchanged YouTube-only feed.
 *
 * The WebView is replaced by a View that carries its props, so a test can read
 * the embed address and feed it the message the injected check script posts.
 */

jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  const WebView = React.forwardRef((props: Record<string, unknown>) => React.createElement(View, props));
  return { WebView, default: WebView };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
}));

jest.mock('@/services/api/endpoints', () => ({
  reelsApi: { getPage: jest.fn() },
}));

import React from 'react';
import { AppState, Linking } from 'react-native';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNetInfo } from '@react-native-community/netinfo';

import { ReelsFeed } from '@/features/social/components/ReelsFeed';
import {
  EMBED_LOAD_TIMEOUT_MS,
  instagramEmbedUrl,
} from '@/features/social/reels/instagramEmbed';
import { PLAYABLE_SOURCES } from '@/features/social/reels/reelsPaging';
import { reelsApi } from '@/services/api/endpoints';
import type { Reel, ReelsPage } from '@/types/api/Reels';
import { ThemeProvider } from '@/theme';

const getPage = reelsApi.getPage as jest.Mock;
const mockUseNetInfo = useNetInfo as jest.Mock;

const PAGE_HEIGHT = 700;

function instagramReel(n: number, overrides: Partial<Reel> = {}): Reel {
  return {
    id: `instagram#ig${n}`,
    source: 'instagram',
    external_id: `ig${n}`,
    permalink: `https://www.instagram.com/reel/ig${n}/`,
    title: 'Instagram reel',
    author_name: 'Instagram',
    author_url: 'https://www.instagram.com/',
    published_at: '2026-12-13T08:00:00Z',
    ...overrides,
  };
}

function youtubeReel(n: number): Reel {
  return {
    id: `youtube#v${n}`,
    source: 'youtube',
    external_id: `v${n}`,
    permalink: `https://www.youtube.com/shorts/v${n}`,
    title: `Reel title ${n}`,
    author_name: `Channel ${n}`,
    author_url: `https://www.youtube.com/channel/c${n}`,
    published_at: '2026-12-13T08:00:00Z',
  };
}

function page(reels: Reel[], nextCursor: string | null): ReelsPage {
  return { reels, next_cursor: nextCursor };
}

async function renderFeed() {
  const utils = render(
    <ThemeProvider>
      <ReelsFeed />
    </ThemeProvider>,
  );
  const feed = await utils.findByTestId('reels-feed');
  await act(async () => {
    fireEvent(feed, 'layout', { nativeEvent: { layout: { width: 360, height: PAGE_HEIGHT } } });
  });
  await act(async () => {
    const pager = utils.getByTestId('reels-pager');
    fireEvent(pager, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: PAGE_HEIGHT } } });
    fireEvent(pager, 'contentSizeChange', 360, PAGE_HEIGHT * 4);
  });
  return utils;
}

function embedProps(utils: ReturnType<typeof render>) {
  return utils.getByTestId('reel-player-webview').props as {
    source: { uri: string };
    onMessage: (event: { nativeEvent: { data: string } }) => void;
    onError: () => void;
    onHttpError: () => void;
  };
}

function postCheck(utils: ReturnType<typeof render>, hasPlayer: boolean) {
  act(() => {
    embedProps(utils).onMessage({ nativeEvent: { data: JSON.stringify({ type: 'embedCheck', hasPlayer }) } });
  });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  getPage.mockReset();
  mockFocused = true;
  mockUseNetInfo.mockReturnValue({ type: 'wifi', isConnected: true, details: { isConnectionExpensive: false } });
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('the Instagram embed', () => {
  it('given an Instagram reel, then Instagram is a playable source and the embed address is the reel embed page', () => {
    expect(PLAYABLE_SOURCES).toContain('instagram');
    expect(instagramEmbedUrl('ig1')).toBe('https://www.instagram.com/reel/ig1/embed/');
  });

  it('given an Instagram reel, then the embed is used with no label, title, channel or buttons under it', async () => {
    getPage.mockResolvedValue(page([instagramReel(1), youtubeReel(2)], 'c1'));

    const utils = await renderFeed();

    expect(embedProps(utils).source.uri).toBe('https://www.instagram.com/reel/ig1/embed/');
    const instagramPage = within(utils.getByTestId('reel-page-instagram#ig1'));
    expect(instagramPage.queryByText('Instagram')).toBeNull();
    expect(instagramPage.queryByText('Instagram reel')).toBeNull();
    expect(instagramPage.queryByTestId('reel-open')).toBeNull();
  });

  it('given the embed shows the video, then no preview card appears', async () => {
    getPage.mockResolvedValue(page([instagramReel(1), youtubeReel(2)], 'c1'));
    const utils = await renderFeed();

    postCheck(utils, true);

    expect(utils.queryByTestId('reel-player-card')).toBeNull();
    expect(utils.getByTestId('reel-player-webview')).toBeTruthy();
  });
});

describe('the preview card', () => {
  it('given Instagram shows a login wall or no video, then the card replaces the embed and the reel is not skipped', async () => {
    getPage.mockResolvedValue(page([instagramReel(1), youtubeReel(2)], 'c1'));
    const utils = await renderFeed();

    postCheck(utils, false);

    expect(utils.getByTestId('reel-player-card')).toBeTruthy();
    expect(utils.queryByTestId('reel-player-webview')).toBeNull();
    expect(utils.getAllByText('Open in Instagram').length).toBeGreaterThan(0);
    expect(utils.getByTestId('reel-page-instagram#ig1')).toBeTruthy();
  });

  it('given the card is shown, then its Open in Instagram opens the reel', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    getPage.mockResolvedValue(page([instagramReel(1), youtubeReel(2)], 'c1'));
    const utils = await renderFeed();
    postCheck(utils, false);

    await act(async () => {
      fireEvent.press(utils.getByTestId('instagram-card-open'));
    });

    expect(openURL).toHaveBeenCalledWith('https://www.instagram.com/reel/ig1/');
  });

  it('given the embed page fails to load, then the card is shown', async () => {
    getPage.mockResolvedValue(page([instagramReel(1), youtubeReel(2)], 'c1'));
    const utils = await renderFeed();

    act(() => embedProps(utils).onError());

    expect(utils.getByTestId('reel-player-card')).toBeTruthy();
  });

  it('given the embed page answers with an HTTP error, then the card is shown', async () => {
    getPage.mockResolvedValue(page([instagramReel(1), youtubeReel(2)], 'c1'));
    const utils = await renderFeed();

    act(() => embedProps(utils).onHttpError());

    expect(utils.getByTestId('reel-player-card')).toBeTruthy();
  });

  it('given the embed never reports, then the card is shown after the time limit', async () => {
    jest.useFakeTimers();
    getPage.mockResolvedValue(page([instagramReel(1), youtubeReel(2)], 'c1'));
    const utils = await renderFeed();
    expect(utils.queryByTestId('reel-player-card')).toBeNull();

    await act(async () => {
      jest.advanceTimersByTime(EMBED_LOAD_TIMEOUT_MS + 10);
    });

    expect(utils.getByTestId('reel-player-card')).toBeTruthy();
  });

  it('given three cards in a row, then the play error state does not appear (a card is not a failure)', async () => {
    getPage.mockResolvedValue(page([instagramReel(1), instagramReel(2), instagramReel(3), youtubeReel(4)], 'c1'));
    const utils = await renderFeed();

    postCheck(utils, false);

    expect(utils.queryByTestId('reels-play-error')).toBeNull();
  });
});

describe('one player and pausing', () => {
  it('given the Social screen loses focus, then the Instagram embed is unmounted', async () => {
    getPage.mockResolvedValue(page([instagramReel(1), youtubeReel(2)], 'c1'));
    const utils = await renderFeed();
    expect(utils.queryAllByTestId('reel-player-webview')).toHaveLength(1);

    mockFocused = false;
    utils.rerender(
      <ThemeProvider>
        <ReelsFeed />
      </ThemeProvider>,
    );

    expect(utils.queryAllByTestId('reel-player-webview')).toHaveLength(0);
  });
});

describe('Instagram switched off by the backend', () => {
  it('given a feed with YouTube reels only, then it plays them', async () => {
    getPage.mockResolvedValue(page([youtubeReel(1), youtubeReel(2)], 'c1'));

    const utils = await renderFeed();

    await waitFor(() => expect(utils.getByTestId('reel-player-webview')).toBeTruthy());
    expect(utils.queryByText('Instagram')).toBeNull();
  });

  it('given the backend returns no reels at all, then the empty state shows', async () => {
    getPage.mockResolvedValue(page([], null));

    const utils = render(
      <ThemeProvider>
        <ReelsFeed />
      </ThemeProvider>,
    );

    expect(await utils.findByTestId('reels-empty')).toBeTruthy();
  });
});
