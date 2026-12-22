/**
 * API shapes for `GET /v1/news` (backend story 16.F5.2).
 *
 * The server returns headlines, short snippets and links only; the article
 * text is read on the publisher's page.
 *
 * @module types/api/News
 */

/** The two news tabs the backend serves. */
export type NewsCategory = 'kashmir' | 'international';

/** One headline in the news feed. */
export interface NewsArticle {
  /** Stable article id; the list key. */
  readonly id: string;
  /** Headline in the publisher's language. */
  readonly title: string;
  /** Short teaser from the publisher. */
  readonly snippet: string;
  /** Publisher name. */
  readonly source: string;
  /** Image address, or `null` when the publisher gave none. */
  readonly image_url: string | null;
  /** The publisher's page, opened in the in-app browser. */
  readonly url: string;
  /** ISO-8601 publication time. */
  readonly published_at: string;
}

/** One page of the news feed. */
export interface NewsPage {
  readonly articles: readonly NewsArticle[];
  /** Opaque cursor for the next page; `null` on the last page. */
  readonly next_cursor: string | null;
}
