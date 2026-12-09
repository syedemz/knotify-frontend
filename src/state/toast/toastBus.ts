/**
 * Minimal global toast bus.
 *
 * Lets code that lives outside the React tree (e.g. the push-notification tap
 * handler) surface a transient message. `GlobalToastHost` subscribes once at
 * the app root and renders the message with the shared `Toast` component.
 *
 * @module state/toast/toastBus
 */

import type { ToastTone } from '@/components/Toast';

/** A single toast request. */
export interface ToastMessage {
  readonly message: string;
  readonly tone: ToastTone;
}

type Listener = (toast: ToastMessage) => void;

const listeners = new Set<Listener>();

/**
 * Shows a toast via the mounted `GlobalToastHost`. No-op when no host is
 * mounted (e.g. in unit tests).
 *
 * @param message - Already-localised message text.
 * @param tone - Visual tone. Defaults to `'default'`.
 */
export function showToast(message: string, tone: ToastTone = 'default'): void {
  listeners.forEach((listener) => listener({ message, tone }));
}

/**
 * Subscribes to toast requests.
 *
 * @param listener - Called for every `showToast`.
 * @returns Unsubscribe function.
 */
export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
