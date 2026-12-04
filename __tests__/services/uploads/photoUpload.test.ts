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
  contentType: 'image/jpeg',
  fileName: 'selfie.jpg',
};

const FILE_PROFILE = {
  uri: 'file:///tmp/photo.jpg',
  contentType: 'image/jpeg',
  fileName: 'photo.jpg',
};

/** A minimal Response-like object for the blob-read step (local URI fetch). */
function makeLocalUriResponse(blob: Blob): Response {
  return {
    ok: true,
    status: 200,
    blob: jest.fn().mockResolvedValue(blob),
  } as unknown as Response;
}

/** A minimal Response-like object for the S3 PUT step. */
function makeS3Response(status: number, ok: boolean): Response {
  return {
    ok,
    status,
    blob: jest.fn(),
    json: jest.fn(),
    text: jest.fn(),
  } as unknown as Response;
}

/** Minimal Blob stand-in. */
const FAKE_BLOB = new Blob(['data'], { type: 'image/jpeg' });

// ── Helper: configure fetch mock to distinguish local-URI vs S3 calls ────────
//
// The service calls `fetch` twice:
//   1. `fetch(file.uri)` — to read the local file as a Blob.
//   2. `fetch(uploadUrl, { method: 'PUT', ... })` — to upload to S3.
//
// We distinguish them by URL in a single `mockImplementation`.

function setupFetchMock({
  localBlob = FAKE_BLOB,
  s3Status = 200,
  s3Ok = true,
  s3NetworkError,
}: {
  localBlob?: Blob;
  s3Status?: number;
  s3Ok?: boolean;
  s3NetworkError?: Error;
} = {}): jest.MockedFunction<typeof fetch> {
  const mockedFetch = jest.spyOn(globalThis, 'fetch').mockImplementation((input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : (input as Request).url;
    // Local file URI fetch (step 2 in the service).
    if (url.startsWith('file://') || url.startsWith('content://')) {
      return Promise.resolve(makeLocalUriResponse(localBlob));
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
        contentType: FILE_SELFIE.contentType,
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
        contentType: FILE_PROFILE.contentType,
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
});
