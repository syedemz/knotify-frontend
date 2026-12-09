import * as Notifications from 'expo-notifications';

import {
  NOTIFICATION_ACCENT_COLOR,
  setupNotificationChannels,
} from '@/services/push/notificationChannels';

jest.mock('expo-notifications', () => ({
  setNotificationChannelAsync: jest.fn().mockResolvedValue(null),
  AndroidImportance: { MAX: 5 },
  AndroidNotificationVisibility: { PUBLIC: 1, PRIVATE: 2, SECRET: 3 },
}));

const setChannel = Notifications.setNotificationChannelAsync as jest.Mock;

describe('setupNotificationChannels', () => {
  beforeEach(() => setChannel.mockClear());

  it('creates default, messages and connections channels', async () => {
    await setupNotificationChannels();
    const ids = setChannel.mock.calls.map((c) => c[0]);
    expect(ids).toEqual(['default', 'messages', 'connections']);
  });

  it('hides message text on the lock screen', async () => {
    await setupNotificationChannels();
    const [, cfg] = setChannel.mock.calls.find((c) => c[0] === 'messages')!;
    expect(cfg).toMatchObject({
      name: 'Messages',
      importance: 5,
      enableVibrate: true,
      lightColor: NOTIFICATION_ACCENT_COLOR,
      lockscreenVisibility: 2,
    });
  });

  it('shows connection requests publicly on the lock screen', async () => {
    await setupNotificationChannels();
    const [, cfg] = setChannel.mock.calls.find((c) => c[0] === 'connections')!;
    expect(cfg).toMatchObject({
      name: 'Connection requests',
      importance: 5,
      lightColor: NOTIFICATION_ACCENT_COLOR,
      lockscreenVisibility: 1,
    });
  });

  it('uses the brand pink accent', () => {
    expect(NOTIFICATION_ACCENT_COLOR).toBe('#E91E63');
  });
});
