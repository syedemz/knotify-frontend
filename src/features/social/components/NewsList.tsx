/**
 * NewsList — the list shared by the Kashmir News and International News
 * subtabs (story 18.F5.2).
 *
 * A large lead card, then rows. Endless scrolling, pull to refresh for a new
 * order, and the pages and scroll position survive a subtab switch for 10
 * minutes (React Query cache + an in-memory offset, see `newsSession`).
 * Tapping an article opens the publisher's page in the in-app browser.
 *
 * States: loading, empty, error and offline. When articles are cached they
 * stay visible and a notice explains the problem instead.
 *
 * `renderInterstitial(index)` lets a caller insert an advert (or any other
 * element) after the article at `index`; return `null` for no insert.
 *
 * @module features/social/components/NewsList
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import type { ListRenderItemInfo } from 'react-native';
import { useNetInfo } from '@react-native-community/netinfo';
import * as WebBrowser from 'expo-web-browser';

import { EmptyState, ErrorState, LoadingState, Snackbar, Text, TouchableArea } from '@/components';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { NewsArticle, NewsCategory } from '@/types/api/News';

import { useNewsFeed } from '../api';
import { clearNewsOffset, readNewsOffset, saveNewsOffset } from '../newsSession';
import { NewsLeadCard, NewsRow } from './NewsArticleItem';

/** Props of {@link NewsList}. */
export interface NewsListProps {
  readonly category: NewsCategory;
  /** Element to show after the article at `index`, or `null` for none. */
  readonly renderInterstitial?: (index: number) => React.ReactElement | null;
}

const END_REACHED_THRESHOLD = 1.5;
const SCROLL_EVENT_THROTTLE_MS = 100;

function keyOf(article: NewsArticle): string {
  return article.id;
}

/** News list for one category. */
export function NewsList({ category, renderInterstitial }: NewsListProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { query, refresh, isRefreshing, refreshFailed } = useNewsFeed(category);
  const netInfo = useNetInfo();
  const isOffline = netInfo.isConnected === false;

  const listRef = useRef<FlatList<NewsArticle>>(null);
  const lastOffset = useRef(0);
  const pendingRestore = useRef(query.data !== undefined ? readNewsOffset(category) : 0);
  const [openFailed, setOpenFailed] = useState(false);

  useEffect(
    () => () => {
      saveNewsOffset(category, lastOffset.current);
    },
    [category],
  );

  const articles = useMemo(
    () => query.data?.pages.flatMap((page) => page.articles) ?? [],
    [query.data],
  );

  const openArticle = useCallback(async (article: NewsArticle) => {
    try {
      await WebBrowser.openBrowserAsync(article.url);
    } catch {
      setOpenFailed(true);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    await refresh();
    clearNewsOffset(category);
    lastOffset.current = 0;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [refresh, category]);

  const handleEndReached = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError) {
      void query.fetchNextPage();
    }
  }, [query]);

  const handleContentSizeChange = useCallback((_width: number, height: number) => {
    if (pendingRestore.current > 0 && height > pendingRestore.current) {
      listRef.current?.scrollToOffset({ offset: pendingRestore.current, animated: false });
      pendingRestore.current = 0;
    }
  }, []);

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<NewsArticle>) => {
      const interstitial = renderInterstitial?.(index) ?? null;
      return (
        <View>
          <View style={styles.itemWrap}>
            {index === 0 ? (
              <NewsLeadCard article={item} onOpen={openArticle} />
            ) : (
              <NewsRow article={item} onOpen={openArticle} />
            )}
          </View>
          {interstitial}
        </View>
      );
    },
    [openArticle, renderInterstitial, styles],
  );

  if (query.isPending) {
    return <LoadingState accessibilityLabel={t('social.news.loadingA11y')} testID="news-loading" />;
  }

  if (query.data === undefined) {
    return (
      <View style={styles.fill} testID="news-error">
        <ErrorState
          title={isOffline ? t('social.news.offlineTitle') : t('social.news.errorTitle')}
          description={isOffline ? t('social.news.offlineDescription') : t('social.news.errorDescription')}
          retryLabel={t('social.news.retry')}
          onRetry={() => void query.refetch()}
        />
      </View>
    );
  }

  if (articles.length === 0) {
    return (
      <EmptyState
        title={t('social.news.emptyTitle')}
        description={t('social.news.emptyDescription')}
        testID="news-empty"
      />
    );
  }

  const notice = isOffline
    ? t('social.news.offlineBanner')
    : refreshFailed
      ? t('social.news.refreshFailed')
      : null;

  return (
    <View style={styles.fill} testID={`news-list-${category}`}>
      <FlatList
        ref={listRef}
        data={articles}
        keyExtractor={keyOf}
        renderItem={renderItem}
        contentContainerStyle={styles.content}
        onEndReached={handleEndReached}
        onEndReachedThreshold={END_REACHED_THRESHOLD}
        onContentSizeChange={handleContentSizeChange}
        onScroll={(event) => {
          lastOffset.current = event.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={SCROLL_EVENT_THROTTLE_MS}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={theme.colors.accent.primary}
            colors={[theme.colors.accent.primary]}
          />
        }
        ListHeaderComponent={
          notice !== null ? (
            <View style={styles.notice} testID="news-notice">
              <Text variant="label.sm" color="secondary">
                {notice}
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          query.isFetchNextPageError ? (
            <View style={styles.footer}>
              <Text variant="body.sm" color="secondary">
                {t('social.news.loadMoreFailed')}
              </Text>
              <TouchableArea
                onPress={() => void query.fetchNextPage()}
                accessibilityLabel={t('social.news.retry')}
                testID="news-load-more-retry"
              >
                <Text variant="label.md" color="brand">
                  {t('social.news.retry')}
                </Text>
              </TouchableArea>
            </View>
          ) : query.isFetchingNextPage ? (
            <View style={styles.footer} testID="news-loading-more">
              <ActivityIndicator color={theme.colors.accent.primary} />
            </View>
          ) : null
        }
      />
      <Snackbar
        visible={openFailed}
        message={t('social.news.openFailed')}
        onDismiss={() => setOpenFailed(false)}
      />
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    fill: {
      flex: 1,
    },
    content: {
      paddingHorizontal: theme.spacing.lg,
      paddingBottom: theme.spacing.xxxl,
    },
    itemWrap: {
      paddingVertical: theme.spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border.default,
    },
    notice: {
      paddingVertical: theme.spacing.sm,
      paddingHorizontal: theme.spacing.md,
      marginTop: theme.spacing.sm,
      borderRadius: theme.radii.sm,
      backgroundColor: theme.colors.bg.input,
    },
    footer: {
      alignItems: 'center',
      gap: theme.spacing.sm,
      paddingVertical: theme.spacing.lg,
    },
  });
}
