/**
 * ReelPlayer — picks the player for a reel's `source` (story 18.F6.2).
 *
 * YouTube and hand-picked Instagram reels (story 18.F6.3), each with its own
 * embed; the page around the player does not change.
 *
 * @module features/social/components/ReelPlayer
 */

import React from 'react';

import type { Reel } from '@/types/api/Reels';

import { InstagramReelPlayer } from './InstagramReelPlayer';
import { YouTubeReelPlayer } from './YouTubeReelPlayer';

/** Props of {@link ReelPlayer}. */
export interface ReelPlayerProps {
  readonly reel: Reel;
  readonly muted: boolean;
  readonly onPlaying: () => void;
  readonly onFailed: () => void;
  readonly onOpenOriginal: () => void;
  readonly testID?: string;
}

/** The player for `reel.source`; nothing for a source the app cannot play. */
export function ReelPlayer({ reel, muted, onPlaying, onFailed, onOpenOriginal, testID }: ReelPlayerProps): React.ReactElement | null {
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
    case 'instagram':
      return (
        <InstagramReelPlayer
          externalId={reel.external_id}
          onShown={onPlaying}
          onOpenOriginal={onOpenOriginal}
          testID={testID}
        />
      );
    default:
      return null;
  }
}
