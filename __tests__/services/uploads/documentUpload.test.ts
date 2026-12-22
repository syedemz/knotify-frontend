/**
 * Unit tests for `src/services/uploads/documentUpload.ts` (story 18.F3.1).
 *
 * Covers: photo converted to a 2400 px JPEG, PDF sent as it is, size limits
 * (1 KB to 10 MB) and type checks before any request, presigned POST with the
 * file last, error mapping (network, S3 refusal, 409 upload_missing,
 * 422 invalid_document), a second attempt asking for a new form, and the
 * deletion of temporary copies.
 */

const mockConvert = jest.fn();
jest.mock('@/services/uploads/convertToJpeg', () => ({
  DOCUMENT_MAX_DIMENSION: 2400,
  convertToUploadJpeg: (...args: unknown[]) => mockConvert(...args),
}));

const mockFileSize = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/services/uploads/localFiles', () => ({
  localFileSize: (...args: unknown[]) => mockFileSize(...args),
  deleteLocalFile: (...args: unknown[]) => mockDelete(...args),
}));

const mockCreateSlot = jest.fn();
const mockComplete = jest.fn();
jest.mock('@/services/api/endpoints', () => ({
  identityDocumentApi: {
    createSlot: (...args: unknown[]) => mockCreateSlot(...args),
    complete: (...args: unknown[]) => mockComplete(...args),
  },
}));

import { File } from 'expo-file-system';

import { ApiError } from '@/services/api/errors';
import {
  discardDocument,
  DOCUMENT_MAX_BYTES,
  DocumentUploadError,
  prepareDocument,
  uploadPreparedDocument,
  type PreparedDocument,
} from '@/services/uploads/documentUpload';

const SLOT = {
  documentId: 'doc-1',
  upload: {
    url: 'https://s3.example.invalid/',
    fields: { 'Content-Type': 'application/pdf', key: 'k', policy: 'p' },
  },
  minBytes: 1024,
  maxBytes: DOCUMENT_MAX_BYTES,
  expiresAt: '2026-12-13T10:05:00+00:00',
};

const PDF = {
  kind: 'pdf' as const,
  uri: 'file:///cache/passport.pdf',
  name: 'passport.pdf',
  sizeBytes: 483_201,
  mimeType: 'application/pdf',
};

let postedForm: FormData | undefined;

function mockS3(status = 204): jest.SpyInstance {
  return jest.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
    postedForm = (init as RequestInit).body as FormData;
    return Promise.resolve({ ok: status < 300, status } as Response);
  });
}

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
    return undefined;
  } catch (err) {
    return err instanceof DocumentUploadError ? err.code : `other:${String(err)}`;
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  postedForm = undefined;
  mockConvert.mockResolvedValue('file:///cache/doc.jpg');
  mockFileSize.mockReturnValue(2_000_000);
  mockCreateSlot.mockResolvedValue(SLOT);
  mockComplete.mockResolvedValue({ status: 'uploaded' });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('prepareDocument', () => {
  it('given a photo, when prepared, then it is converted to JPEG with the 2400 px limit and its size is read from the result', async () => {
    const prepared = await prepareDocument({ kind: 'image', uri: 'file:///picked/id.heic' });

    expect(mockConvert).toHaveBeenCalledWith('file:///picked/id.heic', 2400);
    expect(prepared).toMatchObject({
      uri: 'file:///cache/doc.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 2_000_000,
      isImage: true,
    });
    expect(prepared.temporaryUris).toEqual(['file:///picked/id.heic', 'file:///cache/doc.jpg']);
  });

  it('given a PDF, when prepared, then it is sent as it is with the size the picker reported', async () => {
    const prepared = await prepareDocument(PDF);

    expect(mockConvert).not.toHaveBeenCalled();
    expect(prepared).toMatchObject({
      uri: PDF.uri,
      contentType: 'application/pdf',
      sizeBytes: 483_201,
      displayName: 'passport.pdf',
      isImage: false,
    });
  });

  it('given a PDF larger than 10 MB, then it is refused as too_large and the copy is deleted', async () => {
    const code = await codeOf(prepareDocument({ ...PDF, sizeBytes: DOCUMENT_MAX_BYTES + 1 }));

    expect(code).toBe('too_large');
    expect(mockDelete).toHaveBeenCalledWith(PDF.uri);
    expect(mockCreateSlot).not.toHaveBeenCalled();
  });

  it('given a photo that is still over 10 MB after conversion, then it is refused as too_large and both copies are deleted', async () => {
    mockFileSize.mockReturnValue(DOCUMENT_MAX_BYTES + 1);

    const code = await codeOf(prepareDocument({ kind: 'image', uri: 'file:///picked/id.jpg' }));

    expect(code).toBe('too_large');
    expect(mockDelete).toHaveBeenCalledWith('file:///picked/id.jpg');
    expect(mockDelete).toHaveBeenCalledWith('file:///cache/doc.jpg');
  });

  it('given a file under 1 KB, then it is refused as too_small', async () => {
    expect(await codeOf(prepareDocument({ ...PDF, sizeBytes: 100 }))).toBe('too_small');
  });

  it('given a Word file, then it is refused as unsupported_type', async () => {
    const code = await codeOf(
      prepareDocument({
        ...PDF,
        name: 'cv.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    );

    expect(code).toBe('unsupported_type');
    expect(mockDelete).toHaveBeenCalledWith(PDF.uri);
  });

  it('given a file without a MIME type but a .pdf name, then it is accepted; without both it is refused', async () => {
    const accepted = await prepareDocument({ ...PDF, mimeType: undefined });
    const refused = await codeOf(prepareDocument({ ...PDF, name: 'scan.bin', mimeType: undefined }));

    expect(accepted.contentType).toBe('application/pdf');
    expect(refused).toBe('unsupported_type');
  });

  it('given a photo the phone cannot decode, then it is refused as conversion_failed', async () => {
    mockConvert.mockRejectedValue(new Error('decode failed'));

    expect(await codeOf(prepareDocument({ kind: 'image', uri: 'file:///picked/x.png' }))).toBe('conversion_failed');
  });
});

describe('uploadPreparedDocument', () => {
  async function pdf(): Promise<PreparedDocument> {
    return prepareDocument(PDF);
  }

  it('given a PDF, when uploaded, then the slot gets the exact type and size, the form has the fields first and the file last, and complete is called', async () => {
    mockS3();
    const appended = jest.spyOn(FormData.prototype, 'append');
    const phases: string[] = [];

    await uploadPreparedDocument(await pdf(), (phase) => phases.push(phase));

    expect(mockCreateSlot).toHaveBeenCalledWith({ contentType: 'application/pdf', sizeBytes: 483_201 });
    const form = postedForm as FormData;
    expect(Array.from(form.keys())).toEqual(['Content-Type', 'key', 'policy', 'file']);
    // The file part is an expo-file-system File for the document (Expo's fetch rejects RN's { uri } descriptor).
    const filePart = appended.mock.calls[appended.mock.calls.length - 1];
    expect(filePart?.[0]).toBe('file');
    expect(filePart?.[1]).toBeInstanceOf(File);
    expect((filePart?.[1] as unknown as File).uri).toBe(PDF.uri);
    expect(mockComplete).toHaveBeenCalledWith('doc-1');
    expect(phases).toEqual(['uploading', 'confirming']);
  });

  it('given the network drops during the S3 POST, then it fails as network and complete is not called', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network request failed'));

    expect(await codeOf(uploadPreparedDocument(await pdf()))).toBe('network');
    expect(mockComplete).not.toHaveBeenCalled();
  });

  it('given S3 refuses the file, then it fails as upload_failed; a 413 is too_large', async () => {
    mockS3(403);
    expect(await codeOf(uploadPreparedDocument(await pdf()))).toBe('upload_failed');

    jest.restoreAllMocks();
    mockS3(413);
    expect(await codeOf(uploadPreparedDocument(await pdf()))).toBe('too_large');
  });

  it('given the slot request cannot reach the backend, then it fails as network', async () => {
    mockCreateSlot.mockRejectedValue(new TypeError('Network request failed'));

    expect(await codeOf(uploadPreparedDocument(await pdf()))).toBe('network');
  });

  it('given complete answers 422 invalid_document, then it fails as invalid_document', async () => {
    mockS3();
    mockComplete.mockRejectedValue(new ApiError(422, 'UNKNOWN', 'invalid_document', false));

    expect(await codeOf(uploadPreparedDocument(await pdf()))).toBe('invalid_document');
  });

  it('given complete answers 409 upload_missing, then it fails as upload_missing', async () => {
    mockS3();
    mockComplete.mockRejectedValue(new ApiError(409, 'upload_missing', 'upload_missing', false));

    expect(await codeOf(uploadPreparedDocument(await pdf()))).toBe('upload_missing');
  });

  it('given a failed attempt, when tried again, then a new upload form is requested and it succeeds', async () => {
    const prepared = await pdf();
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('offline'));
    expect(await codeOf(uploadPreparedDocument(prepared))).toBe('network');

    fetchSpy.mockImplementation(() => Promise.resolve({ ok: true, status: 204 } as Response));
    await uploadPreparedDocument(prepared);

    expect(mockCreateSlot).toHaveBeenCalledTimes(2);
    expect(mockComplete).toHaveBeenCalledTimes(1);
  });
});

describe('discardDocument', () => {
  it('given a prepared photo, when discarded, then every temporary copy is deleted', async () => {
    const prepared = await prepareDocument({ kind: 'image', uri: 'file:///picked/id.heic' });

    discardDocument(prepared);

    expect(mockDelete).toHaveBeenCalledWith('file:///picked/id.heic');
    expect(mockDelete).toHaveBeenCalledWith('file:///cache/doc.jpg');
  });
});
