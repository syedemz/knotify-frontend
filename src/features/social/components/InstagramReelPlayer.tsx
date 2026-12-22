/**
 * InstagramReelPlayer — one hand-picked Instagram reel in Instagram's official
 * embed page inside a WebView (story 18.F6.3).
 *
 * Instagram does not let an embed start by itself, so the page shows Instagram's
 * own play button; that difference from YouTube is accepted. Nothing is drawn
 * over the embed. When the embed does not load, or Instagram shows a login wall
 * instead of the reel, the player is replaced by {@link InstagramPreviewCard}.
 * Such a reel is NOT skipped and does not count as a failure: its card still
 * offers "Open in Instagram".
 *
 * @module features/social/components/InstagramReelPlayer
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { WebViewMessageEvent } from 'react-native-webview';

import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

import { EMBED_LOAD_TIMEOUT_MS, embedCheckScript, instagramEmbedUrl } from '../reels/instagramEmbed';
import type { EmbedCheckMessage } from '../reels/instagramEmbed';
import { playerLoadGuard } from '../reels/playerNavigation';
import { InstagramPreviewCard } from './InstagramPreviewCard';

/** Props of {@link InstagramReelPlayer}. */
export interface InstagramReelPlayerProps {
  /** Instagram post id. */
  readonly externalId: string;
  /** The embed showed the reel (not a login wall). */
  readonly onShown: () => void;
  readonly onOpenOriginal: () => void;
  readonly testID?: string;
}

function logOutcome(externalId: string, event: string): void {
  if (__DEV__) {
    console.log(`[reels] ${JSON.stringify({ level: 'DEBUG', instagram: externalId, event })}`);
  }
}

/** Instagram reel player with its preview-card fallback. */
export function InstagramReelPlayer({
  externalId,
  onShown,
  onOpenOriginal,
  testID,
}: InstagramReelPlayerProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // The embed page and its own frames stay; a tap on Instagram's buttons may not navigate away.
  const allowEmbedLoad = useMemo(() => playerLoadGuard([instagramEmbedUrl(externalId)]), [externalId]);
  const [fallback, setFallback] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const showCard = useCallback(
    (reason: string) => {
      clearTimer();
      logOutcome(externalId, `card:${reason}`);
      setFallback(true);
    },
    [clearTimer, externalId],
  );

  useEffect(() => {
    timer.current = setTimeout(() => showCard('timeout'), EMBED_LOAD_TIMEOUT_MS);
    return clearTimer;
  }, [clearTimer, showCard]);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const message = JSON.parse(event.nativeEvent.data) as EmbedCheckMessage;
      if (!message.hasPlayer) {
        showCard('noVideoOnPage');
        return;
      }
      clearTimer();
      logOutcome(externalId, 'shown');
      onShown();
    },
    [clearTimer, externalId, onShown, showCard],
  );

  if (fallback) {
    return <InstagramPreviewCard onOpenOriginal={onOpenOriginal} testID={testID} />;
  }

  return (
    <View style={styles.box} accessibilityLabel={t('social.reels.playerA11y')} testID={testID}>
      <WebView
        testID={testID === undefined ? undefined : `${testID}-webview`}
        source={{ uri: instagramEmbedUrl(externalId) }}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        overScrollMode="never"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={allowEmbedLoad}
        injectedJavaScript={embedCheckScript()}
        onMessage={handleMessage}
        onError={() => showCard('error')}
        onHttpError={() => showCard('httpError')}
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
