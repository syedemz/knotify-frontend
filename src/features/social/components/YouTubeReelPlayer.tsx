/**
 * YouTubeReelPlayer — one YouTube Short in YouTube's official IFrame player
 * inside a WebView (stories 18.F6.1, 18.F6.2).
 *
 * Nothing is drawn over the player. Sound is on unless `muted`. Taps on the
 * embed's own buttons (like, share) cannot navigate away from the player. The component
 * reports `onPlaying` when the picture starts and `onFailed` once when the reel
 * cannot play: a player error (removed, blocked, asks for a sign-in), a WebView
 * load error, or no `ready` / no playback within the time limits below.
 *
 * It exists only while its reel is the current one; leaving unmounts it.
 *
 * @module features/social/components/YouTubeReelPlayer
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';

import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

import {
  buildPlayerHtml,
  PLAYER_BASE_URL,
  setMutedScript,
  STATE_PLAYING,
  UNPLAYABLE_ERROR_CODES,
} from '../reels/reelsPlayerHtml';
import { playerLoadGuard, YOUTUBE_EMBED_PREFIXES } from '../reels/playerNavigation';

const allowPlayerLoad = playerLoadGuard([PLAYER_BASE_URL, ...YOUTUBE_EMBED_PREFIXES]);
import type { PlayerMessage } from '../reels/reelsPlayerHtml';

/** The IFrame player must report `ready` within this time. */
export const READY_TIMEOUT_MS = 10_000;
/** After `ready`, the picture must start within this time (covers sign-in walls). */
export const PLAYING_TIMEOUT_MS = 15_000;

/** Props of {@link YouTubeReelPlayer}. */
export interface YouTubeReelPlayerProps {
  /** YouTube video id. */
  readonly videoId: string;
  /** Mute state for this reel; changing it does not reload the player. */
  readonly muted: boolean;
  /** The picture started moving. */
  readonly onPlaying: () => void;
  /** The reel cannot be played. Called at most once. */
  readonly onFailed: () => void;
  readonly testID?: string;
}

function logTiming(videoId: string, event: string, sinceMountMs: number): void {
  if (__DEV__) {
    console.log(`[reels] ${JSON.stringify({ level: 'DEBUG', videoId, event, sinceMountMs })}`);
  }
}

/** YouTube Short player. */
export function YouTubeReelPlayer({
  videoId,
  muted,
  onPlaying,
  onFailed,
  testID,
}: YouTubeReelPlayerProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // The page is built once per mount; a mute change goes in by script, not by reload.
  const [html] = useState(() => buildPlayerHtml(videoId, muted));
  const webViewRef = useRef<WebView>(null);
  const mountedAt = useRef(Date.now());
  const failed = useRef(false);
  const playingReported = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const fail = useCallback(() => {
    if (failed.current) return;
    failed.current = true;
    clearTimer();
    onFailed();
  }, [clearTimer, onFailed]);

  const startTimer = useCallback(
    (limitMs: number) => {
      clearTimer();
      timer.current = setTimeout(fail, limitMs);
    },
    [clearTimer, fail],
  );

  useEffect(() => {
    startTimer(READY_TIMEOUT_MS);
    return clearTimer;
    // The timer starts once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    webViewRef.current?.injectJavaScript(setMutedScript(muted));
  }, [muted]);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const message = JSON.parse(event.nativeEvent.data) as PlayerMessage;
      const sinceMountMs = Date.now() - mountedAt.current;
      if (message.type === 'ready') {
        logTiming(videoId, 'ready', sinceMountMs);
        startTimer(PLAYING_TIMEOUT_MS);
      } else if (message.type === 'state' && message.state === STATE_PLAYING) {
        clearTimer();
        if (!playingReported.current) {
          playingReported.current = true;
          logTiming(videoId, 'playing', sinceMountMs);
          onPlaying();
        }
      } else if (message.type === 'error' && UNPLAYABLE_ERROR_CODES.includes(message.code)) {
        logTiming(videoId, `error:${message.code}`, sinceMountMs);
        fail();
      }
    },
    [clearTimer, fail, onPlaying, startTimer, videoId],
  );

  return (
    <View style={styles.box} accessibilityLabel={t('social.reels.playerA11y')} testID={testID}>
      <WebView
        ref={webViewRef}
        testID={testID === undefined ? undefined : `${testID}-webview`}
        source={{ html, baseUrl: PLAYER_BASE_URL }}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        overScrollMode="never"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={allowPlayerLoad}
        onMessage={handleMessage}
        onError={fail}
        onHttpError={fail}
        style={styles.webView}
      />
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    box: {
      flex: 1,
      backgroundColor: theme.colors.bg.viewer,
    },
    webView: {
      flex: 1,
      backgroundColor: theme.colors.bg.viewer,
    },
  });
}
