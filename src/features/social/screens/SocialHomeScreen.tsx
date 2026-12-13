/**
 * SocialHomeScreen — Kashmir News | International News | Reels subtabs for the
 * Social tab (story 18.F5.1).
 *
 * Built the same way as `ExploreHomeScreen`: a header, an in-screen subtab row
 * driven by `useState`, and a body that renders ONLY the active subtab, so the
 * inactive ones are never mounted. The bodies are placeholders; the news lists
 * (18.F5.2) and the reels player (18.F6.x) replace them.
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

/** The three in-screen subtabs. Order: Kashmir News | International News | Reels. */
type SubtabKey = 'kashmirNews' | 'internationalNews' | 'reels';

const SUBTAB_ORDER: readonly SubtabKey[] = ['kashmirNews', 'internationalNews', 'reels'];

const SUBTABS: Record<
  SubtabKey,
  { readonly label: LabelKey; readonly title: LabelKey; readonly description: LabelKey }
> = {
  kashmirNews: {
    label: 'social.tabs.kashmirNews',
    title: 'social.kashmirNews.placeholderTitle',
    description: 'social.kashmirNews.placeholderDescription',
  },
  internationalNews: {
    label: 'social.tabs.internationalNews',
    title: 'social.internationalNews.placeholderTitle',
    description: 'social.internationalNews.placeholderDescription',
  },
  reels: {
    label: 'social.tabs.reels',
    title: 'social.reels.placeholderTitle',
    description: 'social.reels.placeholderDescription',
  },
};

/**
 * Social tab home screen with Kashmir News, International News and Reels
 * subtabs. Only the selected subtab's body is mounted.
 */
export function SocialHomeScreen(): React.ReactElement {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<SubtabKey>('kashmirNews');

  const handleSelect = useCallback((key: SubtabKey) => {
    setActiveTab(key);
  }, []);

  const active = SUBTABS[activeTab];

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
            accessibilityLabel={t(SUBTABS[key].label)}
            testID={`social-tab-${key}`}
          >
            <Text
              variant="label.md"
              color={activeTab === key ? 'brand' : 'secondary'}
            >
              {t(SUBTABS[key].label)}
            </Text>
          </TouchableArea>
        ))}
      </Row>

      <View testID={`social-body-${activeTab}`} style={styles.body}>
        <EmptyState
          title={t(active.title)}
          description={t(active.description)}
          accessibilityLabel={t(active.title)}
        />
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
