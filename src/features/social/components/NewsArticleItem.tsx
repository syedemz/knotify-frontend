/**
 * The two article layouts of the news lists (story 18.F5.2): a large lead card
 * and a compact row with a thumbnail at the end.
 *
 * An article with no image, or whose image fails to load, drops the image and
 * the text takes the full width — never a grey box.
 *
 * @module features/social/components/NewsArticleItem
 */

import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';

import { Text, TouchableArea } from '@/components';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';
import type { NewsArticle } from '@/types/api/News';

import { formatNewsAge } from '../helpers/newsFormat';
import { NewsHeadline } from './NewsHeadline';

const THUMBNAIL_SIZE = 88;
const LEAD_IMAGE_ASPECT_RATIO = 16 / 9;
const LEAD_SNIPPET_LINES = 2;
const LEAD_HEADLINE_LINES = 4;
const ROW_HEADLINE_LINES = 3;

/** Props shared by both layouts. */
export interface NewsArticleItemProps {
  readonly article: NewsArticle;
  readonly onOpen: (article: NewsArticle) => void;
}

/** Image address to show, or `null` when absent or already failed. */
function useUsableImage(article: NewsArticle): { uri: string | null; onError: () => void } {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const uri = article.image_url !== null && article.image_url !== failedUri ? article.image_url : null;
  return { uri, onError: () => setFailedUri(article.image_url) };
}

function openLabel(article: NewsArticle): string {
  return t('social.news.openArticleA11y')
    .replace('{title}', article.title)
    .replace('{source}', article.source);
}

function SourceLine({ article, styles }: { article: NewsArticle; styles: ReturnType<typeof createStyles> }) {
  return (
    <View style={styles.sourceLine}>
      <Text variant="label.sm" color="brand" numberOfLines={1}>
        {article.source}
      </Text>
      <Text variant="caption" color="tertiary">
        {formatNewsAge(article.published_at)}
      </Text>
    </View>
  );
}

/** The large first card: image on top, then source, headline and snippet. */
export function NewsLeadCard({ article, onOpen }: NewsArticleItemProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const image = useUsableImage(article);

  return (
    <TouchableArea
      onPress={() => onOpen(article)}
      accessibilityLabel={openLabel(article)}
      testID={`news-lead-${article.id}`}
    >
      <View style={styles.leadBody}>
        {image.uri !== null && (
          <ExpoImage
            source={{ uri: image.uri }}
            style={styles.leadImage}
            contentFit="cover"
            onError={image.onError}
            accessibilityIgnoresInvertColors
            testID={`news-image-${article.id}`}
          />
        )}
        <SourceLine article={article} styles={styles} />
        <NewsHeadline size="lead" numberOfLines={LEAD_HEADLINE_LINES}>
          {article.title}
        </NewsHeadline>
        {article.snippet.length > 0 && (
          <Text variant="body.md" color="secondary" numberOfLines={LEAD_SNIPPET_LINES}>
            {article.snippet}
          </Text>
        )}
      </View>
    </TouchableArea>
  );
}

/** A compact row: source, headline and age, with the thumbnail at the end. */
export function NewsRow({ article, onOpen }: NewsArticleItemProps): React.ReactElement {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const image = useUsableImage(article);

  return (
    <TouchableArea
      onPress={() => onOpen(article)}
      accessibilityLabel={openLabel(article)}
      testID={`news-row-${article.id}`}
    >
      <View style={styles.row}>
        <View style={styles.rowText}>
          <SourceLine article={article} styles={styles} />
          <NewsHeadline size="row" numberOfLines={ROW_HEADLINE_LINES}>
            {article.title}
          </NewsHeadline>
        </View>
        {image.uri !== null && (
          <ExpoImage
            source={{ uri: image.uri }}
            style={styles.thumbnail}
            contentFit="cover"
            onError={image.onError}
            accessibilityIgnoresInvertColors
            testID={`news-image-${article.id}`}
          />
        )}
      </View>
    </TouchableArea>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    sourceLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    leadBody: {
      gap: theme.spacing.sm,
    },
    leadImage: {
      width: '100%',
      aspectRatio: LEAD_IMAGE_ASPECT_RATIO,
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors.bg.muted,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: theme.spacing.md,
    },
    rowText: {
      flex: 1,
      gap: theme.spacing.xs,
    },
    thumbnail: {
      width: THUMBNAIL_SIZE,
      height: THUMBNAIL_SIZE,
      borderRadius: theme.radii.md,
    },
  });
}
