/**
 * Avatar registry. The key lists must equal the backend's allowed lists:
 * ALLOWED_AVATAR_KEYS_MALE / ALLOWED_AVATAR_KEYS_FEMALE in
 * knotify-backend/infrastructure/src/layers/observability/knotify_obs/reference_enums.py
 * (male1..male17, female1..female12).
 */
import { avatarSource, avatarsForSex } from '@/config/avatars';

const range = (prefix: string, count: number): string[] =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`);

describe('avatars', () => {
  it('given Male, when listing keys, then they are exactly male1..male17', () => {
    expect([...avatarsForSex('Male')].sort()).toEqual(range('male', 17).sort());
  });

  it('given Female, when listing keys, then they are exactly female1..female12', () => {
    expect([...avatarsForSex('Female')].sort()).toEqual(range('female', 12).sort());
  });

  it('given every listed key, when resolving its source, then an image is returned', () => {
    for (const key of [...avatarsForSex('Male'), ...avatarsForSex('Female')]) {
      expect(avatarSource(key)).toBeDefined();
    }
  });

  it('given an unknown key, when resolving its source, then undefined is returned', () => {
    expect(avatarSource('male18')).toBeUndefined();
    expect(avatarSource('')).toBeUndefined();
  });
});
