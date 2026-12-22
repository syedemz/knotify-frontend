/**
 * Headline text for the news lists (story 18.F5.2).
 *
 * Direction, alignment and font follow the headline's own script, not the app
 * language: an English headline stays left-to-right inside the Urdu layout,
 * and an Urdu headline reads right-to-left inside the English layout.
 *
 * @module features/social/components/NewsHeadline
 */

import React, { useMemo } from 'react';
import { StyleSheet, Text as RNText } from 'react-native';

import { useTheme } from '@/theme';
import { fontFamily, textStyles } from '@/theme/typography';

import { detectScript } from '../helpers/newsFormat';

/** Taller lines for Nastaliq, whose ascenders and descenders are deep. */
const URDU_LINE_HEIGHT_FACTOR = 1.5;

/** Which headline size to use. */
export type NewsHeadlineSize = 'lead' | 'row';

/** Props of {@link NewsHeadline}. */
export interface NewsHeadlineProps {
  readonly children: string;
  readonly size: NewsHeadlineSize;
  readonly numberOfLines: number;
}

/** A headline whose direction follows its script. */
export function NewsHeadline({ children, size, numberOfLines }: NewsHeadlineProps): React.ReactElement {
  const theme = useTheme();
  const script = detectScript(children);

  const style = useMemo(() => {
    const preset = size === 'lead' ? textStyles.heading.lg : textStyles.heading.sm;
    const isRtl = script === 'rtl';
    return StyleSheet.create({
      headline: {
        ...preset,
        fontFamily: isRtl ? fontFamily.urdu.bold : preset.fontFamily,
        lineHeight: isRtl ? (preset.lineHeight ?? 0) * URDU_LINE_HEIGHT_FACTOR : preset.lineHeight,
        color: theme.colors.text.primary,
        writingDirection: isRtl ? 'rtl' : 'ltr',
        textAlign: isRtl ? 'right' : 'left',
      },
    }).headline;
  }, [theme, size, script]);

  return (
    <RNText style={style} numberOfLines={numberOfLines} testID="news-headline">
      {children}
    </RNText>
  );
}
