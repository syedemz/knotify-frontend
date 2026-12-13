/**
 * API shapes for `GET /v1/reels` (backend story 16.F6.1).
 *
 * The server returns links and text only, never video files.
 *
 * @module types/api/Reels
 */

/** Where a reel is embedded from. */
export type ReelSource = 'youtube' | 'instagram';

/** One reel in the feed. */
export interface Reel {
  /** `<source>#<external_id>`: stable, unique across sources. List key and seen-list entry. */
  readonly id: string;
  readonly source: ReelSource;
  /** YouTube video id, or Instagram post id. */
  readonly external_id: string;
  /** Public address of the reel; opened in YouTube / Instagram. */
  readonly permalink: string;
  readonly title: string;
  readonly author_name: string;
  readonly author_url: string;
  /** ISO-8601 time. */
  readonly published_at: string;
}

/** One page of the reels feed. */
export interface ReelsPage {
  readonly reels: readonly Reel[];
  /** Opaque cursor for the next page; `null` on the last page. */
  readonly next_cursor: string | null;
}
