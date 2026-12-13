/**
 * Pure formatting helpers for the news lists (story 18.F5.2).
 *
 * @module features/social/helpers/newsFormat
 */

import { t } from '@/labels';

/** Reading direction of a piece of text, decided by its script. */
export type TextScript = 'rtl' | 'ltr';

const ARABIC_LETTER = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const LATIN_LETTER = /[A-Za-zÀ-ɏ]/;

/**
 * Returns the script of the first letter in `text`: `'rtl'` for Arabic-script
 * (Urdu) and `'ltr'` for Latin. Text with no letters is `'ltr'`.
 *
 * Headlines follow their own script, not the app language, so an English
 * headline stays left-to-right inside the Urdu layout.
 */
export function detectScript(text: string): TextScript {
  for (const char of text) {
    if (ARABIC_LETTER.test(char)) return 'rtl';
    if (LATIN_LETTER.test(char)) return 'ltr';
  }
  return 'ltr';
}

/**
 * Formats a publication time as "just now", "5 min ago", "3 h ago" or
 * "2 d ago" in the active language.
 *
 * @param isoString - ISO-8601 publication time.
 * @param now - Current time in ms; injected by tests.
 */
export function formatNewsAge(isoString: string, now: number = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - new Date(isoString).getTime()) / 60_000));
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (minutes < 1) return t('social.news.time.justNow');
  if (hours < 1) return t('social.news.time.minutesAgo').replace('{n}', String(minutes));
  if (days < 1) return t('social.news.time.hoursAgo').replace('{n}', String(hours));
  return t('social.news.time.daysAgo').replace('{n}', String(days));
}
