/**
 * PROTOTYPE(18.F6.1) — replaced by 18.F6.2. Throwaway, dev builds only (`__DEV__`).
 *
 * Plays 10 fixed YouTube Shorts in a vertical pager to answer four questions:
 * does a vertical swipe starting ON the video change the reel, does sound start
 * by itself, how long until playback, and how much memory after 30 reels.
 * Nothing is drawn over the player; the title, a status line and the "next"
 * button sit below it. Dev-only text, so it is not in the label files.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import {
  buildPlayerHtml,
  PLAY_NOW_SCRIPT,
  PLAYER_BASE_URL,
  PROTOTYPE_SHORTS_IDS,
  STATE_PLAYING,
  type PlayerMessage,
} from './reelsPlayerHtml';

const STRIP_HEIGHT = 120;

interface PageProps {
  videoId: string;
  index: number;
  active: boolean;
  mounted: boolean;
  width: number;
  height: number;
  viewed: number;
  prepareNext: boolean;
  onTogglePrepare: () => void;
  onNext: () => void;
}

function ReelPage({ videoId, index, active, mounted, width, height, viewed, prepareNext, onTogglePrepare, onNext }: PageProps): React.ReactElement {
  const settledAt = useRef(Date.now());
  const webViewRef = useRef<WebView>(null);
  const wasMounted = useRef(false);
  const initialAutoplay = useRef(active);
  const playerReady = useRef(false);
  if (mounted && !wasMounted.current) {
    // A fresh WebView is about to load: it autoplays only if this page is current.
    initialAutoplay.current = active;
    playerReady.current = false;
  }
  wasMounted.current = mounted;
  const activeRef = useRef(active);
  activeRef.current = active;
  const [status, setStatus] = useState('loading');
  useEffect(() => {
    if (active) {
      settledAt.current = Date.now();
      if (playerReady.current) {
        webViewRef.current?.injectJavaScript(PLAY_NOW_SCRIPT);
      }
    }
  }, [active]);

  const videoHeight = height - STRIP_HEIGHT;
  const videoWidth = Math.min(width, (videoHeight * 9) / 16);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const message = JSON.parse(event.nativeEvent.data) as PlayerMessage;
      const elapsed = Date.now() - settledAt.current;
      console.log(`[reels-proto] ${JSON.stringify({ index, videoId, sinceSettledMs: elapsed, prepared: !initialAutoplay.current, ...message })}`);
      if (message.type === 'ready') {
        playerReady.current = true;
        if (!initialAutoplay.current && activeRef.current) {
          webViewRef.current?.injectJavaScript(PLAY_NOW_SCRIPT);
        }
      }
      if (message.type === 'state' && message.state === STATE_PLAYING) {
        setStatus(`playing ${elapsed} ms after settle, muted=${message.muted}`);
      } else if (message.type === 'error') {
        setStatus(`error ${message.code}`);
      } else if (message.type === 'autoplayBlocked') {
        setStatus('autoplay blocked');
      }
    },
    [index, videoId],
  );

  return (
    <View style={{ width, height }}>
      <View style={[styles.video, { width: videoWidth, height: videoHeight }]}>
        {mounted ? (
          <WebView
            ref={webViewRef}
            testID={`reels-proto-webview-${index}`}
            source={{ html: buildPlayerHtml(videoId, initialAutoplay.current), baseUrl: PLAYER_BASE_URL }}
            originWhitelist={['*']}
            javaScriptEnabled
            scrollEnabled={false}
            overScrollMode="never"
            domStorageEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            onMessage={handleMessage}
          />
        ) : null}
      </View>
      <View style={styles.strip} testID={`reels-proto-strip-${index}`}>
        <Pressable accessibilityRole="button" onPress={onNext} style={styles.next} testID="reels-proto-next">
          <Text style={styles.nextText}>Next</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onTogglePrepare} style={styles.next} testID="reels-proto-prepare">
          <Text style={styles.nextText}>{`Prepare next: ${prepareNext ? 'on' : 'off'}`}</Text>
        </Pressable>
        <View style={styles.lines}>
          <Text style={styles.line}>{`Reel ${index + 1} of ${PROTOTYPE_SHORTS_IDS.length}: ${videoId} | viewed ${viewed}`}</Text>
          <Text style={styles.line}>{status}</Text>
        </View>
      </View>
    </View>
  );
}

/** Dev-only reels player prototype. */
export function ReelsPrototypeScreen(): React.ReactElement {
  const listRef = useRef<FlatList<string>>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [index, setIndex] = useState(0);
  const [viewed, setViewed] = useState(1);
  const [prepareNext, setPrepareNext] = useState(true);
  const togglePrepare = useCallback(() => setPrepareNext((on) => !on), []);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  }, []);

  const handleScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(event.nativeEvent.contentOffset.y / size.height);
      if (next !== index) {
        setIndex(next);
        setViewed((count) => count + 1);
      }
    },
    [index, size.height],
  );

  const handleNext = useCallback(() => {
    const next = (index + 1) % PROTOTYPE_SHORTS_IDS.length;
    listRef.current?.scrollToIndex({ index: next, animated: false });
    setIndex(next);
    setViewed((count) => count + 1);
  }, [index]);

  return (
    <View style={styles.root} onLayout={handleLayout} testID="reels-prototype-screen">
      {size.height > 0 ? (
        <FlatList
          ref={listRef}
          data={PROTOTYPE_SHORTS_IDS as string[]}
          keyExtractor={(id) => id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: size.height, offset: size.height * i, index: i })}
          onMomentumScrollEnd={handleScrollEnd}
          renderItem={({ item, index: i }) => (
            <ReelPage
              videoId={item}
              index={i}
              active={i === index}
              mounted={i === index || (prepareNext && i === index + 1)}
              width={size.width}
              height={size.height}
              viewed={viewed}
              prepareNext={prepareNext}
              onTogglePrepare={togglePrepare}
              onNext={handleNext}
            />
          )}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  video: { alignSelf: 'center', backgroundColor: '#000' },
  strip: { height: STRIP_HEIGHT, padding: 8, backgroundColor: '#111', flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  lines: { flex: 1 },
  line: { color: '#fff', fontSize: 11 },
  next: { paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#444' },
  nextText: { color: '#fff', fontSize: 14 },
});
