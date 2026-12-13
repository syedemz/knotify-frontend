/**
 * SocialStack — nested native stack for the Social bottom tab (story 18.F5.1).
 *
 * Starts at `SocialHomeScreen` (Kashmir News | International News | Reels).
 * Screens own their headers, so `headerShown` is `false`. Later stories push
 * article and reel screens onto this stack.
 *
 * @module navigation/SocialStack
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { SocialHomeScreen } from '@/features/social/screens/SocialHomeScreen';
import type { SocialStackParamList } from './types';

const Stack = createNativeStackNavigator<SocialStackParamList>();

/**
 * Nested stack navigator for the Social tab.
 *
 * @see {@link SocialStackParamList} for typed navigation.
 */
export function SocialStack(): React.JSX.Element {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="SocialHomeScreen" component={SocialHomeScreen} />
    </Stack.Navigator>
  );
}
