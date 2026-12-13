/**
 * Tests for the news lists (story 18.F5.2).
 *
 * AC coverage: paging, pull to refresh, missing/broken image, open article,
 * error / offline / empty / loading states, interstitial hook, script-based
 * headline direction, relative time and the 10-minute scroll memory.
 */

jest.mock('@/services/api/endpoints', () => ({
  newsApi: { getPage: jest.fn() },
}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

import React from 'react';
import { FlatList } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useNetInfo } from '@react-native-community/netinfo';
import * as WebBrowser from 'expo-web-browser';

import { NewsList } from '@/features/social/components/NewsList';
import { detectScript, formatNewsAge } from '@/features/social/helpers/newsFormat';
import {
  NEWS_KEEP_MS,
  clearNewsOffset,
  readNewsOffset,
  saveNewsOffset,
} from '@/features/social/newsSession';
import { setActiveLocale } from '@/labels';
import { newsApi } from '@/services/api/endpoints';
import { ThemeProvider } from '@/theme';
import type { NewsArticle, NewsPage } from '@/types/api/News';

const getPage = newsApi.getPage as jest.Mock;
const openBrowser = WebBrowser.openBrowserAsync as jest.Mock;
const mockedNetInfo = useNetInfo as jest.Mock;

function article(id: string, overrides: Partial<NewsArticle> = {}): NewsArticle {
  return {
    id,
    title: `Headline ${id}`,
    snippet: `Snippet ${id}`,
    source: `Source ${id}`,
    image_url: `https://example.com/${id}.jpg`,
    url: `https://example.com/news/${id}`,
    published_at: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    ...overrides,
  };
}

function page(ids: string[], next: string | null = null): NewsPage {
  return { articles: ids.map((id) => article(id)), next_cursor: next };
}

function renderList(props: Partial<React.ComponentProps<typeof NewsList>> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <NewsList category="kashmir" {...props} />
      </ThemeProvider>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

beforeEach(() => {
  getPage.mockReset();
  openBrowser.mockReset();
  mockedNetInfo.mockReturnValue({ isConnected: true });
  clearNewsOffset('kashmir');
});

afterEach(() => {
  setActiveLocale('en');
});

describe('NewsList', () => {
  it('given the first page loads, then the first article is a lead card and the rest are rows', async () => {
    getPage.mockResolvedValue(page(['a', 'b', 'c']));
    const { findByTestId, getByTestId, queryByTestId } = renderList();

    await findByTestId('news-lead-a');
    expect(getByTestId('news-row-b')).toBeTruthy();
    expect(getByTestId('news-row-c')).toBeTruthy();
    expect(queryByTestId('news-row-a')).toBeNull();
    expect(getPage).toHaveBeenCalledWith({ category: 'kashmir', cursor: undefined });
  });

  it('given the list reaches the end, then the next page is requested with the cursor and appended', async () => {
    getPage
      .mockResolvedValueOnce(page(['a', 'b'], 'cursor-1'))
      .mockResolvedValueOnce(page(['c', 'd'], null));
    const { findByTestId, UNSAFE_getByType } = renderList();
    await findByTestId('news-lead-a');

    act(() => {
      UNSAFE_getByType(FlatList).props.onEndReached();
    });

    await findByTestId('news-row-d');
    expect(getPage).toHaveBeenLastCalledWith({ category: 'kashmir', cursor: 'cursor-1' });
  });

  it('given the last page was reached, then scrolling to the end asks for nothing more', async () => {
    getPage.mockResolvedValue(page(['a', 'b'], null));
    const { findByTestId, UNSAFE_getByType } = renderList();
    await findByTestId('news-lead-a');

    act(() => {
      UNSAFE_getByType(FlatList).props.onEndReached();
    });

    expect(getPage).toHaveBeenCalledTimes(1);
  });

  it('given the user pulls to refresh, then a new first page with a new seed replaces the list', async () => {
    getPage
      .mockResolvedValueOnce(page(['a', 'b']))
      .mockResolvedValueOnce(page(['z', 'y']));
    const { findByTestId, queryByTestId, UNSAFE_getByType } = renderList();
    await findByTestId('news-lead-a');

    await act(async () => {
      UNSAFE_getByType(FlatList).props.refreshControl.props.onRefresh();
    });

    await findByTestId('news-lead-z');
    expect(queryByTestId('news-row-b')).toBeNull();
    const refreshCall = getPage.mock.calls[1][0] as { seed?: string; cursor?: string };
    expect(refreshCall.cursor).toBeUndefined();
    expect(refreshCall.seed).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });

  it('given a refresh fails, then the earlier headlines stay and a notice appears', async () => {
    getPage
      .mockResolvedValueOnce(page(['a', 'b']))
      .mockRejectedValueOnce(new Error('boom'));
    const { findByTestId, getByTestId, UNSAFE_getByType } = renderList();
    await findByTestId('news-lead-a');

    await act(async () => {
      UNSAFE_getByType(FlatList).props.refreshControl.props.onRefresh();
    });

    expect(getByTestId('news-lead-a')).toBeTruthy();
    expect(getByTestId('news-notice')).toBeTruthy();
  });

  it('given an article has no image, then its row renders no image', async () => {
    getPage.mockResolvedValue({
      articles: [article('a'), article('b', { image_url: null })],
      next_cursor: null,
    });
    const { findByTestId, queryByTestId, getByTestId } = renderList();
    await findByTestId('news-lead-a');

    expect(queryByTestId('news-image-b')).toBeNull();
    expect(getByTestId('news-image-a')).toBeTruthy();
  });

  it('given an image fails to load, then the row drops the image', async () => {
    getPage.mockResolvedValue(page(['a', 'b']));
    const { findByTestId, getByTestId, queryByTestId } = renderList();
    await findByTestId('news-row-b');

    act(() => {
      getByTestId('news-image-b').props.onError({ nativeEvent: { error: 'load failed' } });
    });

    expect(queryByTestId('news-image-b')).toBeNull();
    expect(getByTestId('news-row-b')).toBeTruthy();
  });

  it('given an article is tapped, then its link opens in the in-app browser', async () => {
    getPage.mockResolvedValue(page(['a', 'b']));
    openBrowser.mockResolvedValue({ type: 'opened' });
    const { findByTestId } = renderList();

    fireEvent.press(await findByTestId('news-row-b'));

    expect(openBrowser).toHaveBeenCalledWith('https://example.com/news/b');
  });

  it('given the browser cannot open, then a notice is shown', async () => {
    getPage.mockResolvedValue(page(['a']));
    openBrowser.mockRejectedValue(new Error('no browser'));
    const { findByTestId, findByText } = renderList();

    fireEvent.press(await findByTestId('news-lead-a'));

    expect(await findByText("Couldn't open this article. Try again.")).toBeTruthy();
  });

  it('given the first load fails, then an error state with retry is shown and retry reloads', async () => {
    getPage.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(page(['a']));
    const { findByTestId, findByText } = renderList();

    await findByTestId('news-error');
    expect(await findByText("Couldn't load headlines")).toBeTruthy();
    fireEvent.press(await findByText('Try again'));

    await findByTestId('news-lead-a');
  });

  it('given the first load fails offline, then the offline state is shown', async () => {
    mockedNetInfo.mockReturnValue({ isConnected: false });
    getPage.mockRejectedValue(new Error('network'));
    const { findByText } = renderList();

    expect(await findByText("You're offline")).toBeTruthy();
  });

  it('given cached articles and no connection, then they stay visible with an offline notice', async () => {
    getPage.mockResolvedValue(page(['a', 'b']));
    const { findByTestId, getByTestId, rerender, client } = renderList();
    await findByTestId('news-lead-a');

    mockedNetInfo.mockReturnValue({ isConnected: false });
    rerender(
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <NewsList category="kashmir" />
        </ThemeProvider>
      </QueryClientProvider>,
    );

    expect(getByTestId('news-lead-a')).toBeTruthy();
    expect(getByTestId('news-notice')).toBeTruthy();
  });

  it('given the next page fails, then the list stays and a retry is offered', async () => {
    getPage
      .mockResolvedValueOnce(page(['a', 'b'], 'cursor-1'))
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(page(['c'], null));
    const { findByTestId, getByTestId, UNSAFE_getByType } = renderList();
    await findByTestId('news-lead-a');

    act(() => {
      UNSAFE_getByType(FlatList).props.onEndReached();
    });
    fireEvent.press(await findByTestId('news-load-more-retry'));

    await findByTestId('news-row-c');
    expect(getByTestId('news-lead-a')).toBeTruthy();
  });

  it('given the server has no articles, then the empty state is shown', async () => {
    getPage.mockResolvedValue({ articles: [], next_cursor: null });
    const { findByTestId } = renderList();

    await findByTestId('news-empty');
  });

  it('given the request is pending, then the loading state is shown', () => {
    getPage.mockReturnValue(new Promise(() => {}));
    const { getByTestId } = renderList();

    expect(getByTestId('news-loading')).toBeTruthy();
  });

  it('given renderInterstitial, then its element is inserted after that article', async () => {
    getPage.mockResolvedValue(page(['a', 'b', 'c']));
    const { findByTestId, getByTestId, queryAllByTestId } = renderList({
      renderInterstitial: (index) =>
        index === 1 ? React.createElement('View', { testID: 'ad-slot' }) : null,
    });
    await findByTestId('news-lead-a');

    expect(getByTestId('ad-slot')).toBeTruthy();
    expect(queryAllByTestId('ad-slot')).toHaveLength(1);
  });

  it('given an English headline in the Urdu app, then it stays left-to-right', async () => {
    setActiveLocale('ur');
    getPage.mockResolvedValue({
      articles: [
        article('a', { title: 'Snowfall expected in Gulmarg' }),
        article('b', { title: 'گلمرگ میں برف باری متوقع' }),
      ],
      next_cursor: null,
    });
    const { findAllByTestId } = renderList();

    const headlines = await findAllByTestId('news-headline');
    const flat = (node: { props: Record<string, unknown> } | undefined) =>
      Object.assign({}, ...[node?.props['style']].flat(Infinity)) as { writingDirection: string };
    expect(flat(headlines[0]).writingDirection).toBe('ltr');
    expect(flat(headlines[1]).writingDirection).toBe('rtl');
  });

  it('given the user left the list, then the scroll offset is remembered for the return', async () => {
    getPage.mockResolvedValue(page(['a', 'b']));
    const first = renderList();
    await first.findByTestId('news-lead-a');
    act(() => {
      first.UNSAFE_getByType(FlatList).props.onScroll({ nativeEvent: { contentOffset: { y: 240 } } });
    });
    first.unmount();

    expect(readNewsOffset('kashmir')).toBe(240);
  });
});

describe('newsSession', () => {
  it('given an offset older than 10 minutes, then it is forgotten', () => {
    saveNewsOffset('kashmir', 300, 1_000);
    expect(readNewsOffset('kashmir', 1_000 + NEWS_KEEP_MS - 1)).toBe(300);
    expect(readNewsOffset('kashmir', 1_000 + NEWS_KEEP_MS + 1)).toBe(0);
  });
});

describe('newsFormat', () => {
  it('given Latin, Urdu and mixed text, then the first letter decides the script', () => {
    expect(detectScript('Gulmarg snow')).toBe('ltr');
    expect(detectScript('گلمرگ')).toBe('rtl');
    expect(detectScript('"گلمرگ" news')).toBe('rtl');
    expect(detectScript('2026')).toBe('ltr');
  });

  it('given a publication time, then the age is formatted in the active language', () => {
    const now = Date.parse('2026-12-13T12:00:00Z');
    expect(formatNewsAge('2026-12-13T11:59:30Z', now)).toBe('just now');
    expect(formatNewsAge('2026-12-13T11:55:00Z', now)).toBe('5 min ago');
    expect(formatNewsAge('2026-12-13T09:00:00Z', now)).toBe('3 h ago');
    expect(formatNewsAge('2026-12-11T12:00:00Z', now)).toBe('2 d ago');
    setActiveLocale('ur');
    expect(formatNewsAge('2026-12-13T09:00:00Z', now)).toBe('3 گھنٹے پہلے');
  });
});
