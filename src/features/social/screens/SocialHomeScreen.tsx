/**
 * SocialHomeScreen â€” Kashmir News | International News | Reels subtabs for the
 * Social tab (story 18.F5.1).
 *
 * Built the same way as `ExploreHomeScreen`: a header, an in-screen subtab row
 * driven by `useState`, and a body that renders ONLY the active subtab, so the
 * inactive ones are never mounted. The news subtabs show `NewsList` (18.F5.2); the
 * Reels body is still a placeholder until 18.F6.x.
 *
 * Subtab labels sit in a wrapping-safe row (no `numberOfLines`), so they never
 * truncate on a 360 dp screen in English or Urdu.
 *
 * @module features/social/screens/SocialHomeScreen
 */

import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, Heading, Row, Text, TouchableArea } from '@/components';
import { t } from '@/labels';
import type { LabelKey } from '@/labels/labels.types';
import type { NewsCategory } from '@/types/api/News';

import { NewsList } from '../components/NewsList';
import { ReelsPrototypeScreen } from '../prototype/ReelsPrototypeScreen';

/** The three in-screen subtabs. Order: Kashmir News | International News | Reels. */
type SubtabKey = 'kashmirNews' | 'internationalNews' | 'reels';

const SUBTAB_ORDER: readonly SubtabKey[] = ['kashmirNews', 'internationalNews', 'reels'];

const SUBTAB_LABELS: Record<SubtabKey, LabelKey> = {
  kashmirNews: 'social.tabs.kashmirNews',
  internationalNews: 'social.tabs.internationalNews',
  reels: 'social.tabs.reels',
};

/** Backend news category behind each news subtab. */
const NEWS_CATEGORIES: Record<'kashmirNews' | 'internationalNews', NewsCategory> = {
  kashmirNews: 'kashmir',
  internationalNews: 'international',
};

/**
 * Social tab home screen with Kashmir News, International News and Reels
 * subtabs. Only the selected subtab's body is mounted.
 */
export function SocialHomeScreen(): React.ReactElement {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<SubtabKey>('kashmirNews');
  // PROTOTYPE(18.F6.1) — replaced by 18.F6.2.
  const [showReelsPrototype, setShowReelsPrototype] = useState(false);

  const handleSelect = useCallback((key: SubtabKey) => {
    setActiveTab(key);
  }, []);

  return (
    <View testID="social-home-screen" style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Heading variant="heading.md">{t('social.title')}</Heading>
      </View>

      <Row paddingX="md" justify="space-evenly" gap="md">
        {SUBTAB_ORDER.map((key) => (
          <TouchableArea
            key={key}
            onPress={() => handleSelect(key)}
            accessibilityLabel={t(SUBTAB_LABELS[key])}
            testID={`social-tab-${key}`}
          >
            <Text
              variant="label.md"
              color={activeTab === key ? 'brand' : 'secondary'}
            >
              {t(SUBTAB_LABELS[key])}
            </Text>
          </TouchableArea>
        ))}
      </Row>

      <View testID={`social-body-${activeTab}`} style={styles.body}>
        {activeTab === 'reels' && showReelsPrototype ? (
          <ReelsPrototypeScreen />
        ) : activeTab === 'reels' ? (
          <>
            {__DEV__ ? (
              <TouchableArea
                onPress={() => setShowReelsPrototype(true)}
                accessibilityLabel="Open reels player prototype"
                testID="social-reels-prototype-open"
              >
                <Text variant="label.md" color="brand">Reels player prototype (dev only)</Text>
              </TouchableArea>
            ) : null}
            <EmptyState
            title={t('social.reels.placeholderTitle')}
            description={t('social.reels.placeholderDescription')}
            accessibilityLabel={t('social.reels.placeholderTitle')}
          />
          </>
        ) : (
          <NewsList category={NEWS_CATEGORIES[activeTab]} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  body: {
    flex: 1,
  },
});
