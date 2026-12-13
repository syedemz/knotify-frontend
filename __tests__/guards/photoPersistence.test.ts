/// <reference types="node" />
/**
 * Repository guards for the photo rules of story 18.F2.3.
 *
 * - The app draws pictures only through `UserPhoto`, from `display_photo`:
 *   the old `photo_url` field, the `photos?.[0]` shortcut and the dummy
 *   placeholder resolver are gone from `src/`.
 * - No surface persists a photo URL or `display_photo` on the device: the
 *   only code that writes to device storage is on a short allow-list, each
 *   entry is covered by its own behaviour test, and there is no persisted
 *   query cache or MMKV store.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'src');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

function relative(file: string): string {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

const FILES = sourceFiles(SRC).map((file) => ({
  name: relative(file),
  text: fs.readFileSync(file, 'utf8'),
}));

describe('photo rules — nothing reads the old photo fields', () => {
  it.each([
    ['photo_url', /photo_url/],
    ['photos?.[0]', /photos\?\.\[0\]/],
    ['resolvePhotoOrGenderPlaceholder', /resolvePhotoOrGenderPlaceholder/],
    ['TODO(18.F2.3)', /TODO\(18\.F2\.3\)/],
  ])('given src/, then %s appears nowhere', (_label, pattern) => {
    const offenders = FILES.filter((file) => pattern.test(file.text)).map((file) => file.name);

    expect(offenders).toEqual([]);
  });
});

describe('photo rules — nothing persists a photo on the device', () => {
  /** Files that write to AsyncStorage or SecureStore, and what they store. */
  const STORAGE_WRITERS = [
    'src/features/bookmarks/storage/bookmarksStorage.ts', // user ids only
    'src/features/profile/storage/ownProfileStorage.ts', // own profile without display_photo
    'src/state/i18n/LanguageProvider.tsx', // locale
    'src/features/onboarding/screens/Page32ConfirmSelfieScreen.tsx', // local selfie file path
    'src/services/auth/secureStorage.ts', // generic secure store wrapper (also holds the onboarding draft)
    'src/services/push/expoPush.ts', // device id
    'src/state/onboardingCompletion/OnboardingCompletionProvider.tsx', // completion flag
    'src/features/photos/storage/publicPhotosConfirmStorage.ts', // one "confirmed" flag per account, no photo data
    'src/features/social/reels/seenReels.ts', // last 500 reel ids (<source>#<external_id>) the feed already showed; no URLs, titles or names
  ];

  it('given src/, then only the known writers touch device storage', () => {
    const writers = FILES.filter((file) =>
      /AsyncStorage\.(setItem|multiSet|mergeItem)|SecureStore\.setItemAsync|setSecureItem\(/.test(file.text),
    ).map((file) => file.name);

    expect(writers.filter((name) => !STORAGE_WRITERS.includes(name))).toEqual([]);
  });

  it('given the writers, then none of them serialises display_photo or a signed URL field', () => {
    const offenders = FILES.filter((file) => STORAGE_WRITERS.includes(file.name))
      .filter((file) => /JSON\.stringify\([^)]*(display_photo|actor_display_photo|urls)/.test(file.text))
      .map((file) => file.name);

    expect(offenders).toEqual([]);
  });

  it('given the onboarding draft, then it holds only local file paths and no backend photo object', () => {
    const draft = FILES.find((file) => file.name === 'src/features/onboarding/draftSchema.ts');

    expect(draft?.text).toBeDefined();
    expect(draft?.text).not.toMatch(/display_photo|DisplayPhoto|photo_url/i);
  });

  it('given src/, then there is no persisted query cache or MMKV store', () => {
    const offenders = FILES.filter((file) =>
      /persistQueryClient|createAsyncStoragePersister|react-native-mmkv|new MMKV|createMMKV/.test(file.text),
    ).map((file) => file.name);

    expect(offenders).toEqual([]);
  });
});

describe('identity document — nothing about the document stays on the device (story 18.F3.1)', () => {
  const DOCUMENT_FILES = FILES.filter(
    (file) =>
      file.name.startsWith('src/features/identityDocument/') ||
      file.name === 'src/services/uploads/documentUpload.ts' ||
      file.name === 'src/features/onboarding/screens/PageIdDocumentScreen.tsx',
  );

  it('given the document modules, then they exist and none writes to device storage or the draft', () => {
    expect(DOCUMENT_FILES.length).toBeGreaterThanOrEqual(4);

    const offenders = DOCUMENT_FILES.filter((file) =>
      /AsyncStorage|SecureStore|setSecureItem\(|\bupdate\(|setFaceSelfieUri|setSelfieKey/.test(file.text),
    ).map((file) => file.name);

    expect(offenders).toEqual([]);
  });

  it('given the onboarding draft, then it has no field for the document', () => {
    const draft = FILES.find((file) => file.name === 'src/features/onboarding/draftSchema.ts');

    expect(draft?.text).toBeDefined();
    expect(draft?.text).not.toMatch(/identity_?document|id_?document/i);
  });
});
