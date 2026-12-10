/**
 * Unit tests for `src/services/uploads/photoUpload.ts` (story 17.F8.3).
 *
 * Acceptance criteria covered:
 *
 * (a) Happy-path: returns the `objectKey` from the presign response.
 * (b) `kind='selfie'` calls `photoPresignApi.presignSelfie` (POST /v1/profile/selfie).
 * (c) `kind='profile_image'` calls `photoPresignApi.presignPhoto` (POST /v1/profile/photos).
 * (d) Backend 400 (ApiError thrown by presign) → `PhotoUploadError` with
 *     `code === 'presign_failed'`.
 * (e) S3 503 response → `PhotoUploadError` with `code === 's3_put_failed'`.
 * (f) S3 413 response → `PhotoUploadError` with `code === 'file_too_large'`.
 * (g) S3 network failure → `PhotoUploadError` with `code === 's3_put_failed'`.
 *
 * Architecture note: `request<T>` is mocked via `photoPresignApi` (the
 * endpoint helpers), and global `fetch` is mocked directly — the two mock
 * layers are distinguishable by URL argument so each can be asserted
 * independently.
 */

// ── Mock the endpoint helpers ─────────────────────────────────────────────────
// Mock only the presign helpers — `request` itself is not called directly by
// the service under test, only through the `photoPresignApi` wrappers.

const mockPresignSelfie = jest.fn();
const mockPresignPhoto = jest.fn();

jest.mock('@/services/api/endpoints', () => ({
  photoPresignApi: {
    presignSelfie: (...args: unknown[]) => mockPresignSelfie(...args),
    presignPhoto: (...args: unknown[]) => mockPresignPhoto(...args),
  },
}));

const mockConvertToUploadJpeg = jest.fn();
jest.mock('@/services/uploads/convertToJpeg', () => ({
  convertToUploadJpeg: (...args: unknown[]) => mockConvertToUploadJpeg(...args),
}));

// Re-export ApiError so tests can throw it from the mocked helpers.
jest.mock('@/services/api/errors', () => {
  class ApiError extends Error {
    code: string;
    status: number;
    retryable: boolean;
    constructor(status: number, code: string, message: string, retryable: boolean) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.code = code;
      this.retryable = retryable;
    }
  }
  return { ApiError };
});

// ── Import under test (after mocks) ──────────────────────────────────────────

import { uploadPhoto } from '@/services/uploads/photoUpload';
import { PhotoUploadError } from '@/types/PhotoUploadError';
import { ApiError } from '@/services/api/errors';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const UPLOAD_URL = 'https://s3.example.invalid/presigned-put?sig=abc123';
const OBJECT_KEY = 'male/Selfie/user-id/photo.jpg';

const FILE_SELFIE = {
  uri: 'file:///tmp/selfie.jpg',
  fileName: 'selfie.jpg',
};

const FILE_PROFILE = {
  uri: 'file:///tmp/photo.jpg',
  fileName: 'photo.jpg',
};

const CONVERTED_URI = 'file:///cache/converted.jpg';

/** A minimal Response-like object for the byte-read step (local URI fetch). */
function makeLocalUriResponse(bytes: ArrayBuffer): Response {
  return {
    ok: true,
    status: 200,
    arrayBuffer: jest.fn().mockResolvedValue(bytes),
    // `.blob()` must not be used: Expo's fetch would override Content-Type
    // with the (empty) blob type and break the presigned signature.
    blob: jest.fn().mockRejectedValue(new Error('blob() must not be used')),
  } as unknown as Response;
}

/** A minimal Response-like object for the S3 PUT step. */
function makeS3Response(status: number, ok: boolean): Response {
  return {
    ok,
    status,
    blob: jest.fn(),
    json: jest.fn(),
    text: jest.fn().mockResolvedValue(''),
  } as unknown as Response;
}

/** Minimal JPEG byte stand-in. */
const FAKE_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer;

// ── Helper: configure fetch mock to distinguish local-URI vs S3 calls ────────
//
// The service calls `fetch` twice:
//   1. `fetch(file.uri)` — to read the local file as raw bytes.
//   2. `fetch(uploadUrl, { method: 'PUT', ... })` — to upload to S3.
//
// We distinguish them by URL in a single `mockImplementation`.

function setupFetchMock({
  localBytes = FAKE_BYTES,
  s3Status = 200,
  s3Ok = true,
  s3NetworkError,
}: {
  localBytes?: ArrayBuffer;
  s3Status?: number;
  s3Ok?: boolean;
  s3NetworkError?: Error;
} = {}): jest.MockedFunction<typeof fetch> {
  const mockedFetch = jest.spyOn(globalThis, 'fetch').mockImplementation((input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : (input as Request).url;
    // Local file URI fetch (step 2 in the service).
    if (url.startsWith('file://') || url.startsWith('content://')) {
      return Promise.resolve(makeLocalUriResponse(localBytes));
    }
    // S3 PUT (step 3 in the service).
    if (s3NetworkError !== undefined) {
      return Promise.reject(s3NetworkError);
    }
    return Promise.resolve(makeS3Response(s3Status, s3Ok));
  });
  return mockedFetch as unknown as jest.MockedFunction<typeof fetch>;
}

// ── Setup / teardown ──────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockConvertToUploadJpeg.mockResolvedValue(CONVERTED_URI);
});

afterEach(() => {
  jest.restoreAllMocks();
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('uploadPhoto', () => {
  describe('given kind="selfie"', () => {
    it('calls photoPresignApi.presignSelfie with the correct body', async () => {
      mockPresignSelfie.mockResolvedValue({
        uploadUrl: UPLOAD_URL,
        objectKey: OBJECT_KEY,
        expiresAt: '2026-12-04T00:00:00Z',
      });
      setupFetchMock();

      await uploadPhoto(FILE_SELFIE, 'selfie');

      expect(mockPresignSelfie).toHaveBeenCalledTimes(1);
      expect(mockPresignSelfie).toHaveBeenCalledWith({
        contentType: 'image/jpeg',
        fileName: FILE_SELFIE.fileName,
      });
      expect(mockPresignPhoto).not.toHaveBeenCalled();
    });

    it('returns the objectKey on success', async () => {
      mockPresignSelfie.mockResolvedValue({
        uploadUrl: UPLOAD_URL,
        objectKey: OBJECT_KEY,
        expiresAt: '2026-12-04T00:00:00Z',
      });
      setupFetchMock();

      const result = await uploadPhoto(FILE_SELFIE, 'selfie');

      expect(result).toBe(OBJECT_KEY);
    });
  });

  describe('given kind="profile_image"', () => {
    it('calls photoPresignApi.presignPhoto with the correct body', async () => {
      mockPresignPhoto.mockResolvedValue({
        uploadUrl: UPLOAD_URL,
        objectKey: 'male/ProfileImages/user-id/photo.jpg',
        expiresAt: '2026-12-04T00:00:00Z',
      });
      setupFetchMock();

      await uploadPhoto(FILE_PROFILE, 'profile_image');

      expect(mockPresignPhoto).toHaveBeenCalledTimes(1);
      expect(mockPresignPhoto).toHaveBeenCalledWith({
        contentType: 'image/jpeg',
        fileName: FILE_PROFILE.fileName,
      });
      expect(mockPresignSelfie).not.toHaveBeenCalled();
    });

    it('returns the objectKey on success', async () => {
      const profileKey = 'male/ProfileImages/user-id/photo.jpg';
      mockPresignPhoto.mockResolvedValue({
        uploadUrl: UPLOAD_URL,
        objectKey: profileKey,
        expiresAt: '2026-12-04T00:00:00Z',
      });
      setupFetchMock();

      const result = await uploadPhoto(FILE_PROFILE, 'profile_image');

      expect(result).toBe(profileKey);
    });
  });

  describe('S3 PUT request', () => {
    it('sends the PUT to the presigned URL with required headers', async () => {
      mockPresignSelfie.mockResolvedValue({
        uploadUrl: UPLOAD_URL,
        objectKey: OBJECT_KEY,
        expiresAt: '2026-12-04T00:00:00Z',
      });
      const mockedFetch = setupFetchMock();

      await uploadPhoto(FILE_SELFIE, 'selfie');

      // Find the S3 PUT call among all fetch calls.
      const calls = mockedFetch.mock.calls;
      const s3Call = calls.find(
        ([url]) => typeof url === 'string' && url === UPLOAD_URL,
      );
      expect(s3Call).toBeDefined();

      const [, init] = s3Call as [string, RequestInit];
      expect(init.method).toBe('PUT');
      expect((init.headers as Record<string, string>)['Content-Type']).toBe('image/jpeg');
      expect((init.headers as Record<string, string>)['x-amz-server-side-encryption']).toBe('AES256');
    });
  });

  describe('error handling — presign failure', () => {
    it('when the backend presign returns 400 (ApiError), throws PhotoUploadError with code "presign_failed"', async () => {
      mockPresignSelfie.mockRejectedValue(
        new ApiError(400, 'invalid_content_type', 'Unsupported content type.', false),
      );
      setupFetchMock();

      await expect(uploadPhoto(FILE_SELFIE, 'selfie')).rejects.toThrow(PhotoUploadError);

      await expect(uploadPhoto(FILE_SELFIE, 'selfie')).rejects.toMatchObject({
        code: 'presign_failed',
      });
    });

    it('wraps the original ApiError as cause', async () => {
      const original = new ApiError(400, 'invalid_content_type', 'Bad type.', false);
      mockPresignSelfie.mockRejectedValue(original);
      setupFetchMock();

      let thrown: PhotoUploadError | undefined;
      try {
        await uploadPhoto(FILE_SELFIE, 'selfie');
      } catch (err) {
        thrown = err as PhotoUploadError;
      }

      expect(thrown?.cause).toBe(original);
    });
  });

  describe('error handling — S3 503 (server error)', () => {
    it('throws PhotoUploadError with code "s3_put_failed"', async () => {
      mockPresignSelfie.mockResolvedValue({
        uploadUrl: UPLOAD_URL,
        objectKey: OBJECT_KEY,
        expiresAt: '2026-12-04T00:00:00Z',
      });
      setupFetchMock({ s3Status: 503, s3Ok: false });

      await expect(uploadPhoto(FILE_SELFIE, 'selfie')).rejects.toMatchObject({
        code: 's3_put_failed',
      });
    });
  });

  describe('error handling — S3 413 (payload too large)', () => {
    it('throws PhotoUploadError with code "file_too_large"', async () => {
      mockPresignSelfie.mockResolvedValue({
        uploadUrl: UPLOAD_URL,
        objectKey: OBJECT_KEY,
        expiresAt: '2026-12-04T00:00:00Z',
      });
      setupFetchMock({ s3Status: 413, s3Ok: false });

      await expect(uploadPhoto(FILE_SELFIE, 'selfie')).rejects.toMatchObject({
        code: 'file_too_large',
      });
    });
  });

  describe('error handling — S3 network failure', () => {
    it('throws PhotoUploadError with code "s3_put_failed" when fetch rejects', async () => {
      mockPresignSelfie.mockResolvedValue({
        uploadUrl: UPLOAD_URL,
        objectKey: OBJECT_KEY,
        expiresAt: '2026-12-04T00:00:00Z',
      });
      setupFetchMock({ s3NetworkError: new Error('Network request failed') });

      await expect(uploadPhoto(FILE_SELFIE, 'selfie')).rejects.toMatchObject({
        code: 's3_put_failed',
      });
    });
  });

  describe('JPEG conversion', () => {
    const presignOk = {
      uploadUrl: UPLOAD_URL,
      objectKey: OBJECT_KEY,
      expiresAt: '2026-12-04T00:00:00Z',
    };

    it('given a PNG pick, when uploaded, then it is converted first and the converted file is read and PUT', async () => {
      mockPresignPhoto.mockResolvedValue(presignOk);
      const mockedFetch = setupFetchMock();

      await uploadPhoto({ uri: 'file:///picked/IMG_1.png', fileName: 'IMG_1.png' }, 'profile_image');

      expect(mockConvertToUploadJpeg).toHaveBeenCalledWith('file:///picked/IMG_1.png');
      const fetchedUrls = mockedFetch.mock.calls.map(([url]) => url);
      expect(fetchedUrls).toContain(CONVERTED_URI);
      expect(fetchedUrls).not.toContain('file:///picked/IMG_1.png');
    });

    it.each([
      ['IMG_1.png', 'IMG_1.jpg'],
      ['photo.HEIC', 'photo.jpg'],
      ['pic.webp', 'pic.jpg'],
      ['already.jpg', 'already.jpg'],
      ['noextension', 'noextension.jpg'],
      ['my.holiday.photo.png', 'my.holiday.photo.jpg'],
    ])('given fileName %s, when presigning, then fileName is %s and contentType is image/jpeg', async (given, expected) => {
      mockPresignPhoto.mockResolvedValue(presignOk);
      setupFetchMock();

      await uploadPhoto({ uri: 'file:///picked/x', fileName: given }, 'profile_image');

      expect(mockPresignPhoto).toHaveBeenCalledWith({ contentType: 'image/jpeg', fileName: expected });
    });

    it('when uploaded, then the PUT always carries Content-Type image/jpeg', async () => {
      mockPresignPhoto.mockResolvedValue(presignOk);
      const mockedFetch = setupFetchMock();

      await uploadPhoto({ uri: 'file:///picked/x.png', fileName: 'x.png' }, 'profile_image');

      const s3Call = mockedFetch.mock.calls.find(([url]) => url === UPLOAD_URL) as [string, RequestInit];
      expect((s3Call[1].headers as Record<string, string>)['Content-Type']).toBe('image/jpeg');
    });

    it('given conversion fails, when uploaded, then image_conversion_failed is thrown and no presign is requested', async () => {
      const failure = new Error('decode error');
      mockConvertToUploadJpeg.mockRejectedValue(failure);

      await expect(uploadPhoto(FILE_PROFILE, 'profile_image')).rejects.toMatchObject({
        code: 'image_conversion_failed',
        cause: failure,
      });
      expect(mockPresignPhoto).not.toHaveBeenCalled();
    });
  });

  describe('presign error mapping', () => {
    it('given 400 {"error":"sex_not_configured"}, then code is sex_not_configured', async () => {
      mockPresignPhoto.mockRejectedValue(new ApiError(400, 'UNKNOWN', 'sex_not_configured', false));

      await expect(uploadPhoto(FILE_PROFILE, 'profile_image')).rejects.toMatchObject({
        code: 'sex_not_configured',
      });
    });

    it('given 400 code sex_not_configured, then code is sex_not_configured', async () => {
      mockPresignSelfie.mockRejectedValue(new ApiError(400, 'sex_not_configured', 'x', false));

      await expect(uploadPhoto(FILE_SELFIE, 'selfie')).rejects.toMatchObject({
        code: 'sex_not_configured',
      });
    });

    it('given 400 unsupported_content_type, then code is presign_failed', async () => {
      mockPresignPhoto.mockRejectedValue(new ApiError(400, 'UNKNOWN', 'unsupported_content_type', false));

      await expect(uploadPhoto(FILE_PROFILE, 'profile_image')).rejects.toMatchObject({
        code: 'presign_failed',
      });
    });
  });
});

describe('uploadPhoto — S3 PUT body (regression: Expo fetch Content-Type override)', () => {
  it('sends a Uint8Array body (not a Blob) with Content-Type image/jpeg and the SSE header', async () => {
    const mockedFetch = setupFetchMock();
    mockPresignPhoto.mockResolvedValue({
      uploadUrl: UPLOAD_URL,
      objectKey: 'hash/ProfileImages/photo.jpg',
      expiresAt: '2026-12-04T00:00:00Z',
    });

    await uploadPhoto(FILE_PROFILE, 'profile_image');

    const putCall = mockedFetch.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'PUT',
    );
    expect(putCall).toBeDefined();
    const init = putCall![1] as RequestInit;
    expect(init.body).toBeInstanceOf(Uint8Array);
    expect(init.body).not.toBeInstanceOf(Blob);
    expect(Array.from(init.body as Uint8Array)).toEqual([0xff, 0xd8, 0xff, 0xd9]);
    expect(init.headers).toEqual(
      expect.objectContaining({
        'Content-Type': 'image/jpeg',
        'x-amz-server-side-encryption': 'AES256',
      }),
    );
  });
});
