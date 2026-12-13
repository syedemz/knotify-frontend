/**
 * ReelsFeed — the Reels subtab body (story 18.F6.2).
 *
 * A full-height vertical pager, one reel per page. Swipe up for the next reel,
 * down for the previous one; the "Next" button does the same. Exactly one player
 * exists: the current, settled page's, and only while the Social screen is
 * focused, the app is in the foreground, the phone is online and (with data saver
 * on) the user tapped Play. Everything else is unmounted, which is also what
 * guarantees no audio after leaving.
 *
 * A reel that cannot play is skipped. {@link FAILURE_LIMIT} failures in a row
 * show an error state with Retry. A reel counts as seen when its page settles.
 *
 * Data saver. NetInfo reports whether a connection is metered
 * (`isConnectionExpensive`) but nothing about Android's Data Saver, and metered
 * connections must still autoplay. So data saver is an in-app switch below the
 * player, off at every app start.
 *
 * @module features/social/components/ReelsFeed
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Linking, StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent, ListRenderItemInfo, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import NetInfo, { useNetInfo } from '@react-native-community/netinfo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, ErrorState, LoadingState, Snackbar } from '@/components';
import { t } from '@/labels';

import { FAILURE_LIMIT, PREFETCH_AHEAD, settledPageIndex, shouldMountPlayer } from '../reels/reelsPaging';
import { useAppActive } from '../reels/useAppActive';
import { useReelsFeed } from '../reels/useReelsFeed';
import type { FeedReel } from '../reels/useReelsFeed';
import { ReelPage } from './ReelPage';

/** The bottom tab bar overlays the screens (see AppTabs), so the pager keeps clear of it. */
const TAB_BAR_HEIGHT = 49;

interface PagerSize {
  readonly width: number;
  readonly height: number;
}

/** The reels pager with its loading, empty, offline and error states. */
export function ReelsFeed(): React.ReactElement {
  const feed = useReelsFeed();
  const { reels, status, moreFailed, loadMore, markSeen, reload } = feed;
  const netInfo = useNetInfo();
  const online = netInfo.isConnected !== false;
  const screenFocused = useIsFocused();
  const appActive = useAppActive();
  const insets = useSafeAreaInsets();

  const listRef = useRef<FlatList<FeedReel>>(null);
  const [size, setSize] = useState<PagerSize>({ width: 0, height: 0 });
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);
  const [tappedKey, setTappedKey] = useState<string | null>(null);
  const [failures, setFailures] = useState(0);
  const [advanceRequested, setAdvanceRequested] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);

  const current = reels[index];
  const currentKey = current?.key;
  const currentId = current?.id;
  const tooManyFailures = failures >= FAILURE_LIMIT;
  const aheadCount = Math.max(reels.length - 1 - index, 0);

  useEffect(() => {
    if (currentId !== undefined && screenFocused) markSeen(currentId);
  }, [currentId, screenFocused, markSeen]);

  useEffect(() => {
    if (status === 'ready' && !moreFailed && aheadCount < PREFETCH_AHEAD) void loadMore(aheadCount);
  }, [status, moreFailed, aheadCount, loadMore]);

  const goTo = useCallback((target: number) => {
    listRef.current?.scrollToIndex({ index: target, animated: false });
    setIndex(target);
  }, []);

  useEffect(() => {
    if (advanceRequested && index + 1 < reels.length) {
      setAdvanceRequested(false);
      goTo(index + 1);
    }
  }, [advanceRequested, index, reels.length, goTo]);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  }, []);

  const handleScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      setIndex(settledPageIndex(event.nativeEvent.contentOffset.y, size.height, reels.length));
    },
    [size.height, reels.length],
  );

  const requestAdvance = useCallback(() => setAdvanceRequested(true), []);

  const handlePlaying = useCallback(() => setFailures(0), []);

  const handleFailed = useCallback(() => {
    setFailures((count) => count + 1);
    setAdvanceRequested(true);
  }, []);

  // The failure that raised the error state already asked for the next reel.
  const handleRetry = useCallback(() => setFailures(0), []);

  const openOriginal = useCallback(async (reel: FeedReel) => {
    try {
      await Linking.openURL(reel.permalink);
    } catch (error) {
      console.warn('[reels/ReelsFeed] level=WARN message="could not open the reel link"', error);
      setOpenFailed(true);
    }
  }, []);

  const renderItem = useCallback(
    ({ item, index: pageIndex }: ListRenderItemInfo<FeedReel>) => {
      const isCurrent = pageIndex === index;
      const waitingForTap = dataSaver && tappedKey !== item.key;
      return (
        <ReelPage
          reel={item}
          width={size.width}
          height={size.height}
          playerMounted={shouldMountPlayer({ isCurrent, screenFocused, appActive, online, waitingForTap })}
          muted={muted}
          dataSaver={dataSaver}
          waitingForTap={waitingForTap}
          onPlaying={handlePlaying}
          onFailed={handleFailed}
          onToggleMute={() => setMuted((value) => !value)}
          onToggleDataSaver={() => setDataSaver((value) => !value)}
          onPlay={() => setTappedKey(item.key)}
          onNext={requestAdvance}
          onOpenOriginal={() => void openOriginal(item)}
        />
      );
    },
    [index, size, screenFocused, appActive, online, dataSaver, tappedKey, muted, handlePlaying, handleFailed, requestAdvance, openOriginal],
  );

  const styles = useMemo(
    () => StyleSheet.create({ fill: { flex: 1 }, clearOfTabBar: { flex: 1, paddingBottom: TAB_BAR_HEIGHT + insets.bottom } }),
    [insets.bottom],
  );

  if (status === 'loading') {
    return <LoadingState accessibilityLabel={t('social.reels.loadingA11y')} testID="reels-loading" />;
  }
  if (status === 'error') {
    return (
      <View style={styles.fill} testID="reels-load-error">
        <ErrorState
          title={t('social.reels.loadErrorTitle')}
          description={t('social.reels.loadErrorDescription')}
          retryLabel={t('social.reels.retry')}
          onRetry={reload}
        />
      </View>
    );
  }
  if (status === 'empty') {
    return (
      <EmptyState
        title={t('social.reels.emptyTitle')}
        description={t('social.reels.emptyDescription')}
        testID="reels-empty"
      />
    );
  }
  if (!online) {
    return (
      <View style={styles.fill} testID="reels-offline">
        <ErrorState
          title={t('social.reels.offlineTitle')}
          description={t('social.reels.offlineDescription')}
          retryLabel={t('social.reels.retry')}
          onRetry={() => void NetInfo.refresh()}
        />
      </View>
    );
  }
  if (tooManyFailures || (moreFailed && aheadCount === 0)) {
    return (
      <View style={styles.fill} testID="reels-play-error">
        <ErrorState
          title={tooManyFailures ? t('social.reels.playErrorTitle') : t('social.reels.loadErrorTitle')}
          description={tooManyFailures ? t('social.reels.playErrorDescription') : t('social.reels.loadErrorDescription')}
          retryLabel={t('social.reels.retry')}
          onRetry={tooManyFailures ? handleRetry : () => void loadMore(aheadCount)}
        />
      </View>
    );
  }

  return (
    <View style={styles.clearOfTabBar}>
      <View style={styles.fill} onLayout={handleLayout} testID="reels-feed">
        {size.height > 0 ? (
          <FlatList
            ref={listRef}
            testID="reels-pager"
            data={reels as FeedReel[]}
            keyExtractor={(item) => item.key}
            extraData={currentKey}
            renderItem={renderItem}
            pagingEnabled
            showsVerticalScrollIndicator={false}
            initialScrollIndex={index}
            getItemLayout={(_, i) => ({ length: size.height, offset: size.height * i, index: i })}
            onMomentumScrollEnd={handleScrollEnd}
            windowSize={3}
            initialNumToRender={1}
            maxToRenderPerBatch={1}
            removeClippedSubviews
          />
        ) : null}
      </View>
      <Snackbar visible={openFailed} message={t('social.reels.openFailed')} onDismiss={() => setOpenFailed(false)} />
    </View>
  );
}
