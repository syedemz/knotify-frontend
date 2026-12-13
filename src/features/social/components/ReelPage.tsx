/**
 * ReelPage — one full-height page of the reels pager (story 18.F6.2).
 *
 * The portrait player sits at the top; title, channel, "Open in YouTube", mute,
 * Next and the data saver switch sit BELOW it, so nothing is ever drawn over the
 * player. Swiping on the strip below the video pages the feed; swiping on the
 * video itself is handled by the player (see the 18.F6.1 findings).
 *
 * The player exists only when `playerMounted` is true.
 *
 * @module features/social/components/ReelPage
 */

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Text, TouchableArea } from '@/components';
import { t } from '@/labels';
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
  readonly muted: boolean;
  readonly dataSaver: boolean;
  /** Data saver is on and the user has not tapped Play for this reel. */
  readonly waitingForTap: boolean;
  readonly onPlaying: () => void;
  readonly onFailed: () => void;
  readonly onToggleMute: () => void;
  readonly onToggleDataSaver: () => void;
  readonly onPlay: () => void;
  readonly onNext: () => void;
  readonly onOpenOriginal: () => void;
}

/** One reel page. */
export function ReelPage({
  reel,
  width,
  height,
  playerMounted,
  muted,
  dataSaver,
  waitingForTap,
  onPlaying,
  onFailed,
  onToggleMute,
  onToggleDataSaver,
  onPlay,
  onNext,
  onOpenOriginal,
}: ReelPageProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={[styles.page, { width, height }]} testID={`reel-page-${reel.id}`}>
      <View style={styles.playerArea}>
        <View style={styles.playerBox}>
          {playerMounted ? (
            <ReelPlayer
              reel={reel}
              muted={muted}
              onPlaying={onPlaying}
              onFailed={onFailed}
              testID="reel-player"
            />
          ) : null}
        </View>
      </View>

      <View style={styles.strip}>
        <Text variant="label.lg" numberOfLines={2}>
          {reel.title}
        </Text>
        <Text variant="body.sm" color="secondary" numberOfLines={1}>
          {reel.author_name}
        </Text>
        <View style={styles.actions}>
          {waitingForTap ? (
            <Button label={t('social.reels.play')} onPress={onPlay} size="sm" fullWidth={false} testID="reel-play" />
          ) : null}
          <Button
            label={t('social.reels.openInYouTube')}
            onPress={onOpenOriginal}
            variant="ghost"
            size="sm"
            fullWidth={false}
            testID="reel-open"
          />
          <Button
            label={muted ? t('social.reels.unmute') : t('social.reels.mute')}
            onPress={onToggleMute}
            variant="ghost"
            size="sm"
            fullWidth={false}
            testID="reel-mute"
          />
          <Button
            label={t('social.reels.next')}
            onPress={onNext}
            variant="secondary"
            size="sm"
            fullWidth={false}
            testID="reel-next"
          />
        </View>
        <TouchableArea
          onPress={onToggleDataSaver}
          accessibilityLabel={dataSaver ? t('social.reels.dataSaverOn') : t('social.reels.dataSaverOff')}
          accessibilityHint={t('social.reels.dataSaverHint')}
          testID="reel-data-saver"
        >
          <Text variant="label.sm" color="brand">
            {dataSaver ? t('social.reels.dataSaverOn') : t('social.reels.dataSaverOff')}
          </Text>
        </TouchableArea>
      </View>
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    page: {
      backgroundColor: theme.colors.bg.primary,
    },
    playerArea: {
      flex: 1,
      alignItems: 'center',
      backgroundColor: theme.colors.bg.viewer,
    },
    playerBox: {
      height: '100%',
      aspectRatio: 9 / 16,
      maxWidth: '100%',
      backgroundColor: theme.colors.bg.viewer,
    },
    strip: {
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      gap: theme.spacing.sm,
    },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.sm,
    },
  });
}
