/**
 * Renders toasts requested through `showToast()` (see `toastBus`).
 *
 * Mount once inside `ThemeProvider`, as a sibling of the navigator.
 *
 * @module state/toast/GlobalToastHost
 */

import React, { useCallback, useEffect, useState } from 'react';

import { Toast } from '@/components/Toast';
import { subscribeToasts, type ToastMessage } from './toastBus';

/** Global toast host. */
export function GlobalToastHost(): React.ReactElement {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => subscribeToasts(setToast), []);

  const handleDismiss = useCallback(() => setToast(null), []);

  return (
    <Toast
      visible={toast !== null}
      message={toast?.message ?? ''}
      tone={toast?.tone ?? 'default'}
      onDismiss={handleDismiss}
    />
  );
}
