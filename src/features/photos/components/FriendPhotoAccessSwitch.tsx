/**
 * FriendPhotoAccessSwitch — "Show my photos to {firstName}" in the chat menu.
 *
 * Grants or withdraws one friend's access to the caller's clear photos. The
 * switch follows the tap at once and returns with an error message when the
 * save fails. It is read-only, with a line saying why, when the avatar is in
 * use, when everyone or all friends can already see the photos (it then shows
 * on), and when there are no photos to share (it then shows off).
 *
 * @module features/photos/components/FriendPhotoAccessSwitch
 */

import React, { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Switch, Text } from '@/components';
import { useFriendsQuery } from '@/features/friends/api';
import {
  useGalleryQuery,
  useGrantPhotoAccessMutation,
  usePhotoSettingsQuery,
  useRevokePhotoAccessMutation,
} from '@/features/photos/api';
import { t } from '@/labels';
import { useTheme } from '@/theme';
import type { Theme } from '@/theme/theme';

/** Why the switch cannot be changed; `null` means it can. */
export type PhotoAccessLock = 'avatarInUse' | 'everyoneSees' | 'friendsSee' | 'noPhotos' | null;

/** What the switch shows and whether it can be changed. */
export interface PhotoAccessState {
  readonly value: boolean;
  readonly lock: PhotoAccessLock;
}

/** The facts the switch is decided from. */
export interface PhotoAccessFacts {
  readonly avatarActive: boolean;
  readonly publicPhotosVisible: boolean;
  readonly friendsPhotosVisible: boolean;
  readonly photoCount: number;
  readonly sharedWithFriend: boolean;
}

/**
 * Decides the switch. An avatar hides everything, so it shows off. Wider
 * visibility shows on. Without photos the switch can still be turned off if a
 * grant is left over, but not on.
 */
export function resolvePhotoAccessState(facts: PhotoAccessFacts): PhotoAccessState {
  if (facts.avatarActive) return { value: false, lock: 'avatarInUse' };
  if (facts.publicPhotosVisible) return { value: true, lock: 'everyoneSees' };
  if (facts.friendsPhotosVisible) return { value: true, lock: 'friendsSee' };
  if (facts.photoCount === 0 && !facts.sharedWithFriend) return { value: false, lock: 'noPhotos' };
  return { value: facts.sharedWithFriend, lock: null };
}

/** Props of {@link FriendPhotoAccessSwitch}. */
export interface FriendPhotoAccessSwitchProps {
  /** `user_id` of the friend. */
  userId: string;
  /** Shown in the label and hint. */
  firstName: string;
  /** Called with the message when a save fails. */
  onError: (message: string) => void;
}

/** One switch row with its hint or reason; see module docs. */
export function FriendPhotoAccessSwitch({
  userId,
  firstName,
  onError,
}: FriendPhotoAccessSwitchProps): React.JSX.Element {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const friendsQuery = useFriendsQuery();
  const settingsQuery = usePhotoSettingsQuery();
  const galleryQuery = useGalleryQuery();
  const grant = useGrantPhotoAccessMutation();
  const revoke = useRevokePhotoAccessMutation();

  const friend = friendsQuery.data?.find((candidate) => candidate.user_id === userId);
  const settings = settingsQuery.data;
  const photos = galleryQuery.data;
  const isLoaded = friend !== undefined && settings !== undefined && photos !== undefined;

  const state = resolvePhotoAccessState({
    avatarActive: settings?.avatar_active ?? false,
    publicPhotosVisible: settings?.public_photos_visible ?? false,
    friendsPhotosVisible: settings?.friends_photos_visible ?? false,
    photoCount: photos?.length ?? 0,
    sharedWithFriend: friend?.photos_shared_by_me ?? false,
  });

  const handleChange = useCallback(
    (shared: boolean) => {
      (shared ? grant : revoke).mutate(
        { userId },
        { onError: () => onError(t('onboarding.photos.settingsFailed')) },
      );
    },
    [grant, revoke, userId, onError],
  );

  const label = t('chat.room.photoAccess.switchLabel').replace('{firstName}', firstName);
  const caption =
    state.lock === null
      ? t('chat.room.photoAccess.hint').replace('{firstName}', firstName)
      : t(`chat.room.photoAccess.${state.lock}`);

  return (
    <View style={styles.row}>
      <View style={styles.label}>
        <Text variant="body.md">{label}</Text>
        {isLoaded && (
          <Text variant="caption" color="tertiary">
            {caption}
          </Text>
        )}
      </View>
      <Switch
        value={state.value}
        disabled={!isLoaded || state.lock !== null}
        onValueChange={handleChange}
        accessibilityLabel={label}
      />
    </View>
  );
}

function createStyles(theme: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: theme.spacing.md,
    },
    label: {
      flex: 1,
    },
  });
}
