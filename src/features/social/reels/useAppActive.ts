/**
 * True while the app is in the foreground (story 18.F6.2). Reels stop the moment
 * it turns false, so no audio plays from the background.
 *
 * @module features/social/reels/useAppActive
 */

import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Whether the app is in the foreground. */
export function useAppActive(): boolean {
  const [active, setActive] = useState(() => AppState.currentState !== 'background' && AppState.currentState !== 'inactive');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  return active;
}
