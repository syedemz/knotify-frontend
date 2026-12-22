/**
 * toUiDeck (story 18.F2.3): the Marriage-tab mapping carries the server's
 * `display_photo` untouched, whatever case it is, and does not invent the
 * legacy photo fields.
 */
import { toUiDeck } from '@/features/landing/toUiDeck';
import type { DeckRow } from '@/types/api/DeckProfile';
import { PHOTO_CASES, PHOTO_CASE_NAMES } from '../../../test-utils/photoCases';

function row(display_photo: DeckRow['display_photo']): DeckRow {
  return {
    user_id: 'u1',
    first_name: 'Aisha',
    last_name: 'Khan',
    sex: 'Female',
    age: 27,
    display_photo,
    current_residence_city: 'Berlin',
    current_residence_country: 'Germany',
    resident_country_code: 'DE',
    job_title: 'Designer',
    username: 'aisha',
    profile_complete_verified: true,
  };
}

describe('toUiDeck', () => {
  it.each(PHOTO_CASE_NAMES)('given a %s display_photo, then it is carried to the card unchanged', (name) => {
    expect(toUiDeck(row(PHOTO_CASES[name])).display_photo).toBe(PHOTO_CASES[name]);
  });

  it('given a backend row, then no legacy photo field is added', () => {
    const card = toUiDeck(row(PHOTO_CASES.clear)) as unknown as Record<string, unknown>;

    expect('photo_url' in card).toBe(false);
    expect('chosen_profile_avatar' in card).toBe(false);
  });

  it('given a bookmarks row without deck-only fields, then they get safe defaults', () => {
    const card = toUiDeck(row(PHOTO_CASES.default));

    expect(card.marital_status).toBeNull();
    expect(card.marriage_time).toBeNull();
    expect(card.photos).toEqual([]);
  });
});
