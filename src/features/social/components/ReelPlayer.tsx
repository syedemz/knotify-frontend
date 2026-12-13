/**
 * ReelPlayer — picks the player for a reel's `source` (story 18.F6.2).
 *
 * YouTube is the only source today. Story 18.F6.3 adds Instagram here with its
 * own embed; the page around the player does not change.
 *
 * @module features/social/components/ReelPlayer
 */

import React from 'react';

import type { Reel } from '@/types/api/Reels';

import { YouTubeReelPlayer } from './YouTubeReelPlayer';

/** Props of {@link ReelPlayer}. */
export interface ReelPlayerProps {
  readonly reel: Reel;
  readonly muted: boolean;
  readonly onPlaying: () => void;
  readonly onFailed: () => void;
  readonly testID?: string;
}

/** The player for `reel.source`; nothing for a source the app cannot play. */
export function ReelPlayer({ reel, muted, onPlaying, onFailed, testID }: ReelPlayerProps): React.ReactElement | null {
  switch (reel.source) {
    case 'youtube':
      return (
        <YouTubeReelPlayer
          videoId={reel.external_id}
          muted={muted}
          onPlaying={onPlaying}
          onFailed={onFailed}
          testID={testID}
        />
      );
    default:
      return null;
  }
}
