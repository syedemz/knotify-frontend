/**
 * Unit tests for `src/services/uploads/galleryUpload.ts` (story 18.F2.2).
 *
 * Covers: shrink before upload, presigned POST field order with the file last,
 * `complete` then polling about once a second, `ready` / `failed` outcomes,
 * the 60 s give-up, and the `invalid_image` / `photo_limit_reached` mapping.
 */

const mockConvert = jest.fn();
jest.mock('@/services/uploads/convertToJpeg', () => ({
  convertToUploadJpeg: (...args: unknown[]) => mockConvert(...args),
}));

const mockCreateSlot = jest.fn();
const mockComplete = jest.fn();
const mockGetStatus = jest.fn();
jest.mock('@/services/api/endpoints', () => ({
  galleryApi: {
    createSlot: (...args: unknown[]) => mockCreateSlot(...args),
    complete: (...args: unknown[]) => mockComplete(...args),
    getStatus: (...args: unknown[]) => mockGetStatus(...args),
  },
}));

import { ApiError } from '@/services/api/errors';
import {
  POLL_GIVE_UP_MS,
  POLL_INTERVAL_MS,
  uploadGalleryPhoto,
} from '@/services/uploads/galleryUpload';
import { PhotoUploadError } from '@/types/PhotoUploadError';

const PHOTO_ID = '0b6d2c58-6a43-4a3f-9c3a-0d6a6c1d3b11';
const SLOT = {
  photoId: PHOTO_ID,
  upload: {
    url: 'https://s3.example.invalid/',
    fields: { 'Content-Type': 'image/jpeg', key: 'Incoming/x.jpg', policy: 'p' },
  },
  maxBytes: 10485760,
  expiresAt: '2026-12-13T09:46:07+00:00',
};
const READY = {
  status: 'ready',
  photo: { photoId: PHOTO_ID, isMain: true, createdAt: 'x', urls: { thumb: 't', card: 'c', full: 'f' } },
};

let postedForm: FormData | undefined;

function mockS3(status = 204, ok = true): jest.SpyInstance {
  return jest.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
    postedForm = (init as RequestInit).body as FormData;
    return Promise.resolve({ ok, status } as Response);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  postedForm = undefined;
  mockConvert.mockResolvedValue('file:///cache/small.jpg');
  mockCreateSlot.mockResolvedValue(SLOT);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('uploadGalleryPhoto', () => {
  it('given a picked image, when uploading, then it is shrunk before the slot is requested', async () => {
    mockS3();
    mockComplete.mockResolvedValue({ status: 'ready', photo: READY.photo });

    await uploadGalleryPhoto({ uri: 'file:///picked/big.heic' });

    expect(mockConvert).toHaveBeenCalledWith('file:///picked/big.heic');
    expect(mockConvert.mock.invocationCallOrder[0] ?? Infinity).toBeLessThan(mockCreateSlot.mock.invocationCallOrder[0] ?? 0);
  });

  it('given a slot, when posting to S3, then the fields keep their order and the file comes last', async () => {
    const fetchSpy = mockS3();
    mockComplete.mockResolvedValue(READY);

    await uploadGalleryPhoto({ uri: 'file:///picked/a.jpg' });

    expect(fetchSpy).toHaveBeenCalledWith(SLOT.upload.url, expect.objectContaining({ method: 'POST' }));
    const names = Array.from((postedForm as FormData).keys());
    expect(names).toEqual(['Content-Type', 'key', 'policy', 'file']);
  });

  it('given complete answers processing, when polling, then it asks about once a second until ready', async () => {
    mockS3();
    mockComplete.mockResolvedValue({ status: 'processing' });
    mockGetStatus
      .mockResolvedValueOnce({ status: 'processing' })
      .mockResolvedValueOnce(READY);
    const phases: string[] = [];

    const pending = uploadGalleryPhoto({ uri: 'file:///picked/a.jpg' }, (p) => phases.push(p));
    await jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    expect(mockGetStatus).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS);

    await expect(pending).resolves.toBe(PHOTO_ID);
    expect(mockGetStatus).toHaveBeenCalledTimes(2);
    expect(mockGetStatus).toHaveBeenCalledWith(PHOTO_ID);
    expect(phases).toEqual(['uploading', 'processing']);
  });

  it('given complete answers ready at once, then it does not poll', async () => {
    mockS3();
    mockComplete.mockResolvedValue(READY);

    await expect(uploadGalleryPhoto({ uri: 'file:///picked/a.jpg' })).resolves.toBe(PHOTO_ID);
    expect(mockGetStatus).not.toHaveBeenCalled();
  });

  it('given the server reports invalid_image, then PhotoUploadError invalid_image is thrown', async () => {
    mockS3();
    mockComplete.mockResolvedValue({ status: 'failed', error: 'invalid_image' });

    await expect(uploadGalleryPhoto({ uri: 'file:///picked/a.jpg' })).rejects.toMatchObject({
      code: 'invalid_image',
    });
  });

  it.each([
    ['upload_missing', 'processing_failed'],
    ['processing_failed', 'processing_failed'],
    ['processing_timeout', 'processing_timeout'],
  ])('given the server reports %s, then the code is %s', async (reason, code) => {
    mockS3();
    mockComplete.mockResolvedValue({ status: 'processing' });
    mockGetStatus.mockResolvedValue({ status: 'failed', error: reason });

    const pending = uploadGalleryPhoto({ uri: 'file:///picked/a.jpg' });
    const assertion = expect(pending).rejects.toMatchObject({ code });
    await jest.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
    await assertion;
  });

  it('given a 409 photo_limit_reached on the slot, then the code is photo_limit_reached and nothing is posted', async () => {
    const fetchSpy = mockS3();
    mockCreateSlot.mockRejectedValue(new ApiError(409, 'UNKNOWN', 'photo_limit_reached', false));

    await expect(uploadGalleryPhoto({ uri: 'file:///picked/a.jpg' })).rejects.toMatchObject({
      code: 'photo_limit_reached',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('given the server never finishes, when 60 s have passed, then it gives up with processing_timeout', async () => {
    mockS3();
    mockComplete.mockResolvedValue({ status: 'processing' });
    mockGetStatus.mockResolvedValue({ status: 'processing' });

    const pending = uploadGalleryPhoto({ uri: 'file:///picked/a.jpg' });
    const assertion = expect(pending).rejects.toBeInstanceOf(PhotoUploadError);
    await jest.advanceTimersByTimeAsync(POLL_GIVE_UP_MS + POLL_INTERVAL_MS);
    await assertion;
    await expect(pending).rejects.toMatchObject({ code: 'processing_timeout' });
    expect(mockGetStatus.mock.calls.length).toBeLessThanOrEqual(POLL_GIVE_UP_MS / POLL_INTERVAL_MS);
  });

  it('given S3 answers 413, then the code is file_too_large', async () => {
    mockS3(413, false);

    await expect(uploadGalleryPhoto({ uri: 'file:///picked/a.jpg' })).rejects.toMatchObject({
      code: 'file_too_large',
    });
  });

  it('given the image cannot be decoded, then the code is image_conversion_failed', async () => {
    mockConvert.mockRejectedValue(new Error('decode'));

    await expect(uploadGalleryPhoto({ uri: 'file:///picked/a.jpg' })).rejects.toMatchObject({
      code: 'image_conversion_failed',
    });
    expect(mockCreateSlot).not.toHaveBeenCalled();
  });
});
