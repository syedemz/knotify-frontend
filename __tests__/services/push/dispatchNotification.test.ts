/**
 * Tests for `dispatchNotification` — validates notifications against fresh
 * server state before navigating, and never throws.
 */

jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: jest.fn(),
  addNotificationReceivedListener: jest.fn(),
}));
jest.mock('@/navigation/navigationRef', () => ({ navigationRef: {} }));
jest.mock('@/state/auth/AuthProvider', () => ({ useAuth: () => ({ status: 'authenticated' }) }));
jest.mock('@/features/chat/api', () => ({
  useCreateOrGetRoomMutation: jest.fn(),
  ROOMS_QUERY_KEY: ['rooms'],
  messagesQueryKey: (id: string) => ['messages', id],
}));
jest.mock('@/features/friendRequests/api', () => ({
  INCOMING_REQUESTS_QUERY_KEY: ['friend-requests', 'incoming'],
}));
jest.mock('@/features/friends/api', () => ({ FRIENDS_QUERY_KEY: ['friends'] }));
jest.mock('@/services/api/endpoints', () => ({
  friendRequestsApi: { listIncoming: jest.fn() },
  friendsApi: { list: jest.fn() },
}));

import { QueryClient } from '@tanstack/react-query';
import { dispatchNotification, createDefaultFetchers } from '@/services/push/notificationHandlers';
import { friendRequestsApi, friendsApi } from '@/services/api/endpoints';
import { t } from '@/labels';
import type { FriendRequest } from '@/types/api/FriendRequest';
import type { Friend } from '@/types/api/Friend';

const navigate = jest.fn();
const showToast = jest.fn();
const createRoom = jest.fn();
const invalidateQueries = jest.fn();

const nav = { isReady: () => true, navigate } as never;
const qc = { invalidateQueries } as never;

const req = (from: string, status: FriendRequest['status'] = 'pending') =>
  ({ request_id: 'r1', from_user_id: from, to_user_id: 'me', status }) as FriendRequest;
const friend = (id: string) => ({ user_id: id }) as unknown as Friend;

function run(
  data: { type: string; room_id?: string; user_id?: string },
  over: {
    incoming?: () => Promise<readonly FriendRequest[]>;
    friends?: () => Promise<readonly Friend[]>;
  } = {},
  options?: { navigate?: boolean },
) {
  return dispatchNotification(
    data,
    {
      navigation: nav,
      queryClient: qc,
      createRoom,
      showToast,
      fetchIncomingRequests: over.incoming ?? (async () => []),
      fetchFriends: over.friends ?? (async () => []),
    },
    options,
  );
}

beforeEach(() => jest.clearAllMocks());

describe('friend_request', () => {
  it('pending request -> OtherProfile with source request', async () => {
    const r = await run(
      { type: 'friend_request_received', user_id: 'u1' },
      { incoming: async () => [req('u1')] },
    );
    expect(r).toBe('navigated');
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('Explore', {
      screen: 'OtherProfileScreen',
      params: { userId: 'u1', source: 'request' },
      initial: false,
    });
    expect(navigate).not.toHaveBeenCalledWith('AppTabs', expect.anything());
  });

  it('no pending but now friend -> OtherProfile with source friend', async () => {
    const r = await run(
      { type: 'friend_request', user_id: 'u1' },
      { incoming: async () => [req('u1', 'declined')], friends: async () => [friend('u1')] },
    );
    expect(r).toBe('navigated');
    expect(navigate).toHaveBeenCalledWith('Explore', {
      screen: 'OtherProfileScreen',
      params: { userId: 'u1', source: 'friend' },
      initial: false,
    });
  });

  it('declined / withdrawn -> no navigation, stale toast', async () => {
    const r = await run({ type: 'friend_request_received', user_id: 'u1' });
    expect(r).toBe('stale');
    expect(navigate).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith(t('notifications.staleRequest'), 'info');
  });

  it('network error -> generic toast, no throw', async () => {
    const r = await run(
      { type: 'friend_request_received', user_id: 'u1' },
      { incoming: () => Promise.reject(new Error('offline')) },
    );
    expect(r).toBe('error');
    expect(navigate).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith(t('notifications.openFailed'), 'error');
  });

  it('foreground arrival does not fetch, navigate or toast', async () => {
    const incoming = jest.fn();
    const r = await run(
      { type: 'friend_request_received', user_id: 'u1' },
      { incoming },
      { navigate: false },
    );
    expect(r).toBe('navigated');
    expect(incoming).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
  });
});

describe('friend_request_accepted', () => {
  it('still friend + room_id -> chat room without createRoom', async () => {
    const r = await run(
      { type: 'friend_request_accepted', user_id: 'u1', room_id: 'room1' },
      { friends: async () => [friend('u1')] },
    );
    expect(r).toBe('navigated');
    expect(createRoom).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('Chat', {
      screen: 'ChatRoomScreen',
      params: { roomId: 'room1' },
      initial: false,
    });
  });

  it('still friend, no room_id -> createRoom then chat room', async () => {
    createRoom.mockResolvedValue({ roomId: 'room9' });
    const r = await run(
      { type: 'friend_request_accepted', user_id: 'u1' },
      { friends: async () => [friend('u1')] },
    );
    expect(r).toBe('navigated');
    expect(createRoom).toHaveBeenCalledWith({ otherUserId: 'u1' });
    expect(navigate).toHaveBeenCalledWith(
      'Chat',
      expect.objectContaining({ params: { roomId: 'room9' } }),
    );
  });

  it('room_id only (no actor id) -> opens the room without a friends check', async () => {
    const friends = jest.fn();
    const r = await run({ type: 'friend_request_accepted', room_id: 'room1' }, { friends });
    expect(r).toBe('navigated');
    expect(friends).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('no longer a friend -> no navigation, stale toast (even with room_id)', async () => {
    const r = await run({ type: 'friend_request_accepted', user_id: 'u1', room_id: 'room1' });
    expect(r).toBe('stale');
    expect(navigate).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith(t('notifications.staleConnection'), 'info');
  });

  it('room resolution failure -> toast, no navigation, no throw', async () => {
    createRoom.mockRejectedValue(new Error('boom'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = await run(
      { type: 'friend_request_accepted', user_id: 'u1' },
      { friends: async () => [friend('u1')] },
    );
    warn.mockRestore();
    expect(r).toBe('error');
    expect(navigate).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith(t('notifications.staleConnection'), 'info');
  });

  it('friends fetch network error -> generic toast', async () => {
    const r = await run(
      { type: 'friend_request_accepted', user_id: 'u1', room_id: 'room1' },
      { friends: () => Promise.reject(new Error('offline')) },
    );
    expect(r).toBe('error');
    expect(showToast).toHaveBeenCalledWith(t('notifications.openFailed'), 'error');
  });
});

describe('chat_message', () => {
  it('navigates to the room with a single exact navigate call', async () => {
    const r = await run({ type: 'chat_message', room_id: 'room1' });
    expect(r).toBe('navigated');
    expect(navigate.mock.calls).toEqual([
      ['Chat', { screen: 'ChatRoomScreen', params: { roomId: 'room1' }, initial: false }],
    ]);
  });

  it('navigate throwing -> toast instead of crash', async () => {
    navigate.mockImplementationOnce(() => {
      throw new Error('nav');
    });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = await run({ type: 'chat_message', room_id: 'room1' });
    warn.mockRestore();
    expect(r).toBe('error');
    expect(showToast).toHaveBeenCalledWith(t('notifications.openFailed'), 'error');
  });
});

describe('createDefaultFetchers', () => {
  it('forces fresh fetches through the shared keys/fns', async () => {
    (friendRequestsApi.listIncoming as jest.Mock).mockResolvedValue([req('u1')]);
    (friendsApi.list as jest.Mock).mockResolvedValue([friend('u2')]);
    const client = new QueryClient();
    // Prime with stale data; fetchers must still hit the API.
    client.setQueryData(['friend-requests', 'incoming'], []);
    client.setQueryData(['friends'], []);
    const f = createDefaultFetchers(client);
    expect(await f.fetchIncomingRequests()).toEqual([req('u1')]);
    expect(await f.fetchFriends()).toEqual([friend('u2')]);
    expect(friendRequestsApi.listIncoming).toHaveBeenCalledTimes(1);
    expect(friendsApi.list).toHaveBeenCalledTimes(1);
  });
});
