/**
 * MarriageStack — nested native stack for the Marriage bottom tab.
 *
 * Screens:
 *   - `MarriageLandingScreen` (initial) — the swipeable deck of candidate cards.
 *   - `FilterScreen` — full-screen filter form presented as a native modal sheet
 *     (story 17.F5.4). Pushed via `navigation.navigate('FilterScreen')` from
 *     the `landing-header-filter-button` in `HeaderBar`.
 *
 * Both screens own their own headers, so `headerShown: false` is set at the
 * navigator level to prevent double-header rendering.
 *
 * @module navigation/MarriageStack
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { MarriageLandingScreen } from '@/features/landing/screens/MarriageLandingScreen';
import { FilterScreen } from '@/features/filter/screens/FilterScreen';
import type { MarriageStackParamList } from './types';

const Stack = createNativeStackNavigator<MarriageStackParamList>();

/**
 * Nested stack navigator for the Marriage tab.
 *
 * `MarriageLandingScreen` is the initial route. The filter icon in `HeaderBar`
 * pushes `FilterScreen` with `presentation: 'modal'` for a native bottom-sheet feel.
 *
 * @see {@link MarriageStackParamList} for typed navigation.
 */
export function MarriageStack(): React.JSX.Element {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="MarriageLandingScreen" component={MarriageLandingScreen} />
      <Stack.Screen
        name="FilterScreen"
        component={FilterScreen}
        options={{ presentation: 'modal' }}
      />
    </Stack.Navigator>
  );
}
