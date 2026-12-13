/**
 * Tests for src/features/onboarding/draftSchema.ts
 *
 * Verifies the shape and defaults of createEmptyDraft().
 */

import { createEmptyDraft, migrateDraft } from '@/features/onboarding/draftSchema';

describe('createEmptyDraft', () => {
  it('returns a draft with schemaVersion 8', () => {
    const draft = createEmptyDraft();
    expect(draft.schemaVersion).toBe(8);
  });

  it('returns a draft with lastCheckpoint null', () => {
    const draft = createEmptyDraft();
    expect(draft.lastCheckpoint).toBeNull();
  });

  it('returns a draft with currentPage 1', () => {
    const draft = createEmptyDraft();
    expect(draft.currentPage).toBe(1);
  });

  it('returns a draft with empty fields', () => {
    const draft = createEmptyDraft();
    expect(draft.fields).toEqual({});
  });

  it('returns a draft with empty siblings array', () => {
    const draft = createEmptyDraft();
    expect(draft.siblings).toEqual([]);
  });

  it('returns a draft with no photo fields (photos live on the server)', () => {
    const draft = createEmptyDraft() as unknown as Record<string, unknown>;
    expect('photoPreviewUris' in draft).toBe(false);
    expect('profile_image_keys' in draft).toBe(false);
  });

  it('returns a draft with null permission statuses', () => {
    const draft = createEmptyDraft();
    expect(draft.notificationPermissionStatus).toBeNull();
    expect(draft.locationPermissionStatus).toBeNull();
  });

  it('returns a draft with phone_number null', () => {
    const draft = createEmptyDraft();
    expect(draft.phone_number).toBeNull();
  });

  it('returns a draft with faceSelfieUri null', () => {
    const draft = createEmptyDraft();
    expect(draft.faceSelfieUri).toBeNull();
  });

  it('returns a draft with selfie_key null', () => {
    const draft = createEmptyDraft();
    expect(draft.selfie_key).toBeNull();
  });

  it('returns a draft with createdAt and updatedAt ISO strings', () => {
    const before = Date.now();
    const draft = createEmptyDraft();
    const after = Date.now();

    const createdAt = new Date(draft.timestamps.createdAt).getTime();
    const updatedAt = new Date(draft.timestamps.updatedAt).getTime();

    expect(createdAt).toBeGreaterThanOrEqual(before);
    expect(createdAt).toBeLessThanOrEqual(after);
    expect(updatedAt).toBeGreaterThanOrEqual(before);
    expect(updatedAt).toBeLessThanOrEqual(after);
  });

  it('produces independent drafts on each call (no shared references)', () => {
    const draft1 = createEmptyDraft();
    const draft2 = createEmptyDraft();

    draft1.siblings.push({ name: 'Ali', age: 25, maritalStatus: null, gender: null, profession: null });

    expect(draft2.siblings).toHaveLength(0);
  });
});

describe('migrateDraft', () => {
  const v5 = {
    schemaVersion: 5,
    lastCheckpoint: 'firstCheckpoint',
    currentPage: 28,
    fields: { first_name: 'Sam', sex: 'Male' },
    siblings: [],
    photoPreviewUris: ['file://a.jpg'],
    notificationPermissionStatus: null,
    locationPermissionStatus: null,
    phone_number: null,
    faceSelfieUri: null,
    selfie_key: null,
    profile_image_keys: ['photo-1'],
    timestamps: { createdAt: 'c', updatedAt: 'u' },
  };

  it('given a v5 draft on page 28, then the photo fields are dropped and every answer is kept', () => {
    const draft = migrateDraft(v5) as unknown as Record<string, unknown>;

    expect(draft.schemaVersion).toBe(8);
    expect('photoPreviewUris' in draft).toBe(false);
    expect('profile_image_keys' in draft).toBe(false);
    expect(draft.fields).toEqual({ first_name: 'Sam', sex: 'Male' });
    expect(draft.currentPage).toBe(28);
    expect(draft.lastCheckpoint).toBe('firstCheckpoint');
  });

  it('given a v6 draft saved before the identity-document page, then pages from 30 move up by one', () => {
    const v6 = { ...v5, schemaVersion: 6 };
    const at = (currentPage: number) => migrateDraft({ ...v6, currentPage } as { schemaVersion: number });

    const onFaceIntro = at(30);
    const onFaceCapture = at(31);
    const onPhone = at(29);

    expect(onFaceIntro.schemaVersion).toBe(8);
    expect(onFaceIntro.currentPage).toBe(31);
    expect(onFaceCapture.currentPage).toBe(32);
    expect(onPhone.currentPage).toBe(29);
    expect(onPhone.fields).toEqual({ first_name: 'Sam', sex: 'Male' });
  });

  it('given a v8 draft, then it is returned unchanged', () => {
    const current = createEmptyDraft();

    expect(migrateDraft(current)).toBe(current);
  });

  it('given a v7 draft, then it gains an empty owner and keeps every answer', () => {
    const v7 = { ...v5, schemaVersion: 7, currentPage: 30 };
    const { photoPreviewUris: _a, profile_image_keys: _b, ...v7Fields } = v7;

    const draft = migrateDraft(v7Fields);

    expect(draft.schemaVersion).toBe(8);
    expect(draft.ownerSub).toBeNull();
    expect(draft.currentPage).toBe(30);
    expect(draft.fields).toEqual({ first_name: 'Sam', sex: 'Male' });
  });

  it('given a new draft, then it has no owner yet', () => {
    expect(createEmptyDraft().ownerSub).toBeNull();
  });

  it('given an older draft, then it is discarded for a fresh one', () => {
    const draft = migrateDraft({ ...v5, schemaVersion: 4 });

    expect(draft.schemaVersion).toBe(8);
    expect(draft.currentPage).toBe(1);
    expect(draft.fields).toEqual({});
  });
});
