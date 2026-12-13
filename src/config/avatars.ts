/**
 * Built-in avatar pictures a user can pick instead of photos.
 *
 * Numbering follows the source file names (stockImages/Male/Male<n>.png), so
 * key `male1` is NOT the default picture `assets/male/Male1.webp` (that picture
 * is source file Male17). The default images stay where they are and are not
 * part of this registry.
 *
 * The key lists must equal the backend's ALLOWED_AVATAR_KEYS_MALE / _FEMALE.
 */
import type { ImageSourcePropType } from 'react-native';

const MALE_AVATARS = {
  male1: require('../../assets/Avatars/Male/Male1.webp'),
  male2: require('../../assets/Avatars/Male/Male2.webp'),
  male3: require('../../assets/Avatars/Male/Male3.webp'),
  male4: require('../../assets/Avatars/Male/Male4.webp'),
  male5: require('../../assets/Avatars/Male/Male5.webp'),
  male6: require('../../assets/Avatars/Male/Male6.webp'),
  male7: require('../../assets/Avatars/Male/Male7.webp'),
  male8: require('../../assets/Avatars/Male/Male8.webp'),
  male9: require('../../assets/Avatars/Male/Male9.webp'),
  male10: require('../../assets/Avatars/Male/Male10.webp'),
  male11: require('../../assets/Avatars/Male/Male11.webp'),
  male12: require('../../assets/Avatars/Male/Male12.webp'),
  male13: require('../../assets/Avatars/Male/Male13.webp'),
  male14: require('../../assets/Avatars/Male/Male14.webp'),
  male15: require('../../assets/Avatars/Male/Male15.webp'),
  male16: require('../../assets/Avatars/Male/Male16.webp'),
  male17: require('../../assets/Avatars/Male/Male17.webp'),
} as const;

const FEMALE_AVATARS = {
  female1: require('../../assets/Avatars/Female/Female1.webp'),
  female2: require('../../assets/Avatars/Female/Female2.webp'),
  female3: require('../../assets/Avatars/Female/Female3.webp'),
  female4: require('../../assets/Avatars/Female/Female4.webp'),
  female5: require('../../assets/Avatars/Female/Female5.webp'),
  female6: require('../../assets/Avatars/Female/Female6.webp'),
  female7: require('../../assets/Avatars/Female/Female7.webp'),
  female8: require('../../assets/Avatars/Female/Female8.webp'),
  female9: require('../../assets/Avatars/Female/Female9.webp'),
  female10: require('../../assets/Avatars/Female/Female10.webp'),
  female11: require('../../assets/Avatars/Female/Female11.webp'),
  female12: require('../../assets/Avatars/Female/Female12.webp'),
} as const;

export type MaleAvatarKey = keyof typeof MALE_AVATARS;
export type FemaleAvatarKey = keyof typeof FEMALE_AVATARS;
export type AvatarKey = MaleAvatarKey | FemaleAvatarKey;

const AVATAR_SOURCES: Readonly<Record<string, ImageSourcePropType>> = {
  ...MALE_AVATARS,
  ...FEMALE_AVATARS,
};

/** Avatar keys offered to a user of the given sex, in display order. */
export function avatarsForSex(sex: 'Male' | 'Female'): ReadonlyArray<AvatarKey> {
  return Object.keys(sex === 'Male' ? MALE_AVATARS : FEMALE_AVATARS) as AvatarKey[];
}

/** Image for a key, or `undefined` for an unknown key (caller shows the default image). */
export function avatarSource(key: string): ImageSourcePropType | undefined {
  return AVATAR_SOURCES[key];
}
