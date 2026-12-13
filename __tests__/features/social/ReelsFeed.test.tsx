/**
 * ReelsFeed (story 18.F6.2): paging, one active player, skipping, the seen
 * list, pausing, the data saver and the states around the pager.
 *
 * The WebView is replaced by a View that carries the page HTML, so a test can
 * see which video is loaded and feed it the messages the real page posts.
 */

const mockInjectJavaScript = jest.fn();
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  const WebView = React.forwardRef((props: Record<string, unknown>, ref: React.Ref<unknown>) => {
    React.useImperativeHandle(ref, () => ({ injectJavaScript: mockInjectJavaScript }));
    return React.createElement(View, props);
  });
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
import { AppState } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNetInfo } from '@react-native-community/netinfo';

import { ReelsFeed } from '@/features/social/components/ReelsFeed';
import { PLAYING_TIMEOUT_MS, READY_TIMEOUT_MS } from '@/features/social/components/YouTubeReelPlayer';
import { SEEN_REELS_KEY } from '@/features/social/reels/seenReels';
import { reelsApi } from '@/services/api/endpoints';
import type { Reel, ReelsPage } from '@/types/api/Reels';
import { ThemeProvider } from '@/theme';

const getPage = reelsApi.getPage as jest.Mock;
const mockUseNetInfo = useNetInfo as jest.Mock;

const PAGE_HEIGHT = 700;

function reel(n: number, source: Reel['source'] = 'youtube'): Reel {
  return {
    id: `${source}#v${n}`,
    source,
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

let appStateHandler: ((state: AppStateStatus) => void) | undefined;

/** The native list reports its own size once it has one. */
async function reportNativeListSize(utils: ReturnType<typeof render>) {
  await act(async () => {
    const pager = utils.getByTestId('reels-pager');
    fireEvent(pager, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: PAGE_HEIGHT } } });
    fireEvent(pager, 'contentSizeChange', 360, PAGE_HEIGHT * 4);
  });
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
  await reportNativeListSize(utils);
  return utils;
}

function playerVideoIds(utils: ReturnType<typeof render>): string[] {
  return utils.queryAllByTestId('reel-player-webview').map((node) => {
    const html = (node.props as { source: { html: string } }).source.html;
    return /videoId:'([^']+)'/.exec(html)?.[1] ?? '';
  });
}

/** What the native list does after a programmatic scroll: reports the new offset so the page renders. */
async function scrollNative(utils: ReturnType<typeof render>, pageIndex: number) {
  await reportNativeListSize(utils);
  await act(async () => {
    fireEvent.scroll(utils.getByTestId('reels-pager'), {
      nativeEvent: {
        contentOffset: { x: 0, y: pageIndex * PAGE_HEIGHT },
        contentSize: { width: 360, height: PAGE_HEIGHT * 10 },
        layoutMeasurement: { width: 360, height: PAGE_HEIGHT },
      },
    });
  });
}

async function settleOn(utils: ReturnType<typeof render>, pageIndex: number) {
  await scrollNative(utils, pageIndex);
  await act(async () => {
    fireEvent(utils.getByTestId('reels-pager'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 0, y: pageIndex * PAGE_HEIGHT } },
    });
  });
}

function post(utils: ReturnType<typeof render>, message: object) {
  act(() => {
    fireEvent(utils.getByTestId('reel-player-webview'), 'message', {
      nativeEvent: { data: JSON.stringify(message) },
    });
  });
}

async function storedSeen(): Promise<string[]> {
  return JSON.parse((await AsyncStorage.getItem(SEEN_REELS_KEY)) ?? '[]') as string[];
}

beforeEach(async () => {
  await AsyncStorage.clear();
  getPage.mockReset();
  mockInjectJavaScript.mockReset();
  mockFocused = true;
  mockUseNetInfo.mockReturnValue({ type: 'wifi', isConnected: true, details: { isConnectionExpensive: false } });
  appStateHandler = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    appStateHandler = handler as (state: AppStateStatus) => void;
    return { remove: jest.fn() };
  });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('paging and the single active player', () => {
  it('given a first page, then one player exists and it plays the first reel with sound on', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));

    const utils = await renderFeed();

    expect(playerVideoIds(utils)).toEqual(['v1']);
    expect(utils.getByText('Reel title 1')).toBeTruthy();
    expect(utils.getByText('Channel 1')).toBeTruthy();
    const html = (utils.getByTestId('reel-player-webview').props as { source: { html: string } }).source.html;
    expect(html).not.toContain('e.target.mute();');
  });

  it('given the pager settles on the next page, then the old player is gone and exactly one player exists', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();

    await settleOn(utils, 1);

    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));
  });

  it('given a swipe down to the previous page, then the player follows to that page', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();
    await settleOn(utils, 1);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));

    await settleOn(utils, 0);

    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v1']));
  });

  it('given the Next button, then the feed moves to the next reel with one player', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();

    await act(async () => {
      fireEvent.press(utils.getAllByTestId('reel-next')[0]!);
    });
    await scrollNative(utils, 1);

    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));
  });

  it('given the user mutes, then the running player is told by script and not reloaded', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();
    const before = (utils.getByTestId('reel-player-webview').props as { source: { html: string } }).source.html;

    await act(async () => {
      fireEvent.press(utils.getAllByTestId('reel-mute')[0]!);
    });

    const after = (utils.getByTestId('reel-player-webview').props as { source: { html: string } }).source.html;
    expect(after).toBe(before);
    expect(mockInjectJavaScript).toHaveBeenCalledWith(expect.stringContaining('setMuted(true)'));
    expect(utils.getAllByText('Unmute')[0]).toBeTruthy();
  });
});

describe('skipping reels that cannot play', () => {
  it('given a player error code 100, then the reel is skipped to the next one', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();

    post(utils, { type: 'error', code: 100 });

    await scrollNative(utils, 1);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));
    expect(utils.queryByTestId('reels-play-error')).toBeNull();
  });

  it('given three failures in a row, then the error state with Retry appears and no player exists', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4), reel(5)], 'c1'));
    const utils = await renderFeed();

    post(utils, { type: 'error', code: 150 });
    await scrollNative(utils, 1);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));
    post(utils, { type: 'error', code: 101 });
    await scrollNative(utils, 2);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v3']));
    post(utils, { type: 'error', code: 2 });

    await waitFor(() => expect(utils.getByTestId('reels-play-error')).toBeTruthy());
    expect(playerVideoIds(utils)).toEqual([]);
  });

  it('given a reel plays between failures, then the failure count starts again', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4), reel(5), reel(6)], 'c1'));
    const utils = await renderFeed();

    post(utils, { type: 'error', code: 100 });
    await scrollNative(utils, 1);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));
    post(utils, { type: 'error', code: 100 });
    await scrollNative(utils, 2);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v3']));
    post(utils, { type: 'state', state: 1, muted: false });
    post(utils, { type: 'error', code: 100 });
    await scrollNative(utils, 3);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v4']));

    expect(utils.queryByTestId('reels-play-error')).toBeNull();
  });

  it('given Retry after the error state, then the player resumes on the reel after the failed ones', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4), reel(5)], 'c1'));
    const utils = await renderFeed();
    post(utils, { type: 'error', code: 100 });
    await scrollNative(utils, 1);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));
    post(utils, { type: 'error', code: 100 });
    await scrollNative(utils, 2);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v3']));
    post(utils, { type: 'error', code: 100 });
    await waitFor(() => expect(utils.getByTestId('reels-play-error')).toBeTruthy());

    await act(async () => {
      fireEvent.press(utils.getByText('Try again'));
    });

    await scrollNative(utils, 3);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v4']));
  });

  it('given the player never reports ready, then the reel fails after the ready time limit and is skipped', async () => {
    jest.useFakeTimers();
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();

    await act(async () => {
      jest.advanceTimersByTime(READY_TIMEOUT_MS + 10);
    });

    await scrollNative(utils, 1);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));
  });

  it('given the player is ready but never plays, then the reel fails after the playing time limit', async () => {
    jest.useFakeTimers();
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();
    post(utils, { type: 'ready' });

    await act(async () => {
      jest.advanceTimersByTime(PLAYING_TIMEOUT_MS + 10);
    });

    await scrollNative(utils, 1);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));
  });

  it('given an item from a source the app does not know, then it is left out and the next YouTube reel follows', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2, 'tiktok' as Reel['source']), reel(3), reel(4), reel(5)], 'c1'));
    const utils = await renderFeed();

    await act(async () => {
      fireEvent.press(utils.getAllByTestId('reel-next')[0]!);
    });

    await scrollNative(utils, 2);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v3']));
    expect(utils.queryByTestId('reels-play-error')).toBeNull();
  });
});

describe('the seen list', () => {
  it('given reels settle on screen, then their ids are saved, ids only', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();

    await settleOn(utils, 1);

    await waitFor(async () => expect(await storedSeen()).toEqual(['youtube#v1', 'youtube#v2']));
  });

  it('given a saved seen list, then those reels are left out of the feed', async () => {
    await AsyncStorage.setItem(SEEN_REELS_KEY, JSON.stringify(['youtube#v1', 'youtube#v2']));
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));

    const utils = await renderFeed();

    expect(playerVideoIds(utils)).toEqual(['v3']);
  });

  it('given the first page has only seen reels, then the next page is requested with the cursor and no seed', async () => {
    await AsyncStorage.setItem(SEEN_REELS_KEY, JSON.stringify(['youtube#v1', 'youtube#v2']));
    getPage
      .mockResolvedValueOnce(page([reel(1), reel(2)], 'cursor-1'))
      .mockResolvedValue(page([reel(3), reel(4), reel(5), reel(6)], 'cursor-2'));

    const utils = await renderFeed();

    expect(playerVideoIds(utils)).toEqual(['v3']);
    expect(getPage).toHaveBeenNthCalledWith(1, expect.objectContaining({ cursor: undefined, seed: undefined }));
    expect(getPage).toHaveBeenNthCalledWith(2, expect.objectContaining({ cursor: 'cursor-1', seed: undefined }));
  });

  it('given everything has been seen, then the list is cleared and the feed restarts with a new seed', async () => {
    await AsyncStorage.setItem(SEEN_REELS_KEY, JSON.stringify(['youtube#v1', 'youtube#v2', 'youtube#v3']));
    getPage
      .mockResolvedValueOnce(page([reel(1), reel(2), reel(3)], null))
      .mockResolvedValue(page([reel(3), reel(2), reel(1)], null));

    const utils = await renderFeed();

    expect(playerVideoIds(utils)).toEqual(['v3']);
    const restartCall = getPage.mock.calls[1]![0] as { cursor?: string; seed?: string };
    expect(restartCall.cursor).toBeUndefined();
    expect(restartCall.seed).toMatch(/^[a-z0-9]{10}$/);
  });

  it('given the last reel of a used-up feed, then the feed starts over without repeating the reel on screen', async () => {
    getPage
      .mockResolvedValueOnce(page([reel(1), reel(2)], null))
      .mockResolvedValue(page([reel(2), reel(1)], null));
    const utils = await renderFeed();
    await act(async () => {
      fireEvent.press(utils.getAllByTestId('reel-next')[0]!);
    });
    await scrollNative(utils, 1);
    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v2']));

    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
    await act(async () => {
      fireEvent.press(utils.getAllByTestId('reel-next')[0]!);
    });
    await scrollNative(utils, 2);

    await waitFor(() => expect(playerVideoIds(utils)).toEqual(['v1']));
  });
});

describe('pausing', () => {
  it('given the Social screen loses focus, then the player is unmounted, and it returns on focus', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();
    expect(playerVideoIds(utils)).toEqual(['v1']);

    mockFocused = false;
    utils.rerender(
      <ThemeProvider>
        <ReelsFeed />
      </ThemeProvider>,
    );
    expect(playerVideoIds(utils)).toEqual([]);

    mockFocused = true;
    utils.rerender(
      <ThemeProvider>
        <ReelsFeed />
      </ThemeProvider>,
    );
    expect(playerVideoIds(utils)).toEqual(['v1']);
  });

  it('given the app goes to the background, then the player is unmounted, and it returns in the foreground', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();

    act(() => appStateHandler?.('background'));
    expect(playerVideoIds(utils)).toEqual([]);

    act(() => appStateHandler?.('active'));
    expect(playerVideoIds(utils)).toEqual(['v1']);
  });

  it('given the phone goes offline, then the player is gone and the offline state shows', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();

    mockUseNetInfo.mockReturnValue({ type: 'none', isConnected: false, details: null });
    utils.rerender(
      <ThemeProvider>
        <ReelsFeed />
      </ThemeProvider>,
    );

    expect(utils.getByTestId('reels-offline')).toBeTruthy();
    expect(utils.queryByTestId('reel-player-webview')).toBeNull();
  });
});

describe('metered connection and data saver', () => {
  it('given a metered connection, then playback still starts by itself', async () => {
    mockUseNetInfo.mockReturnValue({ type: 'cellular', isConnected: true, details: { isConnectionExpensive: true } });
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));

    const utils = await renderFeed();

    expect(playerVideoIds(utils)).toEqual(['v1']);
  });

  it('given data saver on, then no player loads until Play is tapped, and each new reel waits again', async () => {
    getPage.mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = await renderFeed();

    await act(async () => {
      fireEvent.press(utils.getAllByTestId('reel-data-saver')[0]!);
    });
    expect(playerVideoIds(utils)).toEqual([]);

    await act(async () => {
      fireEvent.press(utils.getAllByTestId('reel-play')[0]!);
    });
    expect(playerVideoIds(utils)).toEqual(['v1']);

    await act(async () => {
      fireEvent.press(utils.getAllByTestId('reel-next')[0]!);
    });
    await scrollNative(utils, 1);
    await waitFor(() => expect(utils.getByText('Reel title 2')).toBeTruthy());
    expect(playerVideoIds(utils)).toEqual([]);
  });
});

describe('states around the pager', () => {
  it('given the first request fails, then an error state with Retry shows and Retry loads again', async () => {
    getPage.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(page([reel(1), reel(2), reel(3), reel(4)], 'c1'));
    const utils = render(
      <ThemeProvider>
        <ReelsFeed />
      </ThemeProvider>,
    );

    await utils.findByTestId('reels-load-error');
    await act(async () => {
      fireEvent.press(utils.getByText('Try again'));
    });

    await utils.findByTestId('reels-feed');
  });

  it('given the server has no reels, then the empty state shows', async () => {
    getPage.mockResolvedValue(page([], null));
    const utils = render(
      <ThemeProvider>
        <ReelsFeed />
      </ThemeProvider>,
    );

    await utils.findByTestId('reels-empty');
  });
});
