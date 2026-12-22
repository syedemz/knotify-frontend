/**
 * ReelPage — one full-height page of the reels pager (story 18.F6.2).
 *
 * The player fills the whole page, from the top tabs to the tab bar: there is
 * no strip, title, channel or button row under it (owner request, 2026-12-19),
 * and sound is always on. Paging is a vertical swipe on the video itself: the
 * native WebView hands a vertical drag past touch slop to the pager (see
 * patches/react-native-webview+13.16.1.patch).
 *
 * The player exists only when `playerMounted` is true.
 *
 * @module features/social/components/ReelPage
 */

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { Reel } from '@/types/api/Reels';

import { ReelPlayer } from './ReelPlayer';

/** Props of {@link ReelPage}. */
export interface ReelPageProps {
  readonly reel: Reel;
  readonly width: number;
  readonly height: number;
  /** Whether this page's player exists right now. */
  readonly playerMounted: boolean;
  readonly onPlaying: () => void;
  readonly onFailed: () => void;
  readonly onOpenOriginal: () => void;
}

/** One reel page. */
export function ReelPage({
  reel,
  width,
  height,
  playerMounted,
  onPlaying,
  onFailed,
  onOpenOriginal,
}: ReelPageProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={[styles.page, { width, height }]} testID={`reel-page-${reel.id}`}>
      {playerMounted ? (
        <ReelPlayer
          reel={reel}
          muted={false}
          onPlaying={onPlaying}
          onFailed={onFailed}
          onOpenOriginal={onOpenOriginal}
          testID="reel-player"
        />
      ) : null}
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    page: {
      backgroundColor: theme.colors.bg.viewer,
    },
  });
}
