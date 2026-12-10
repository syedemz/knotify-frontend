/**
 * Unit tests for `src/services/uploads/convertToJpeg.ts`.
 *
 * Every picked photo / selfie is re-encoded to JPEG (quality 0.8) and
 * downscaled so its longest side is at most 1600 px. Images already within the
 * limit are re-encoded without a resize pass.
 */

const mockSaveAsync = jest.fn();
const mockResize = jest.fn();
const mockRenderAsync = jest.fn();
const mockManipulate = jest.fn();

jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: (...args: unknown[]) => mockManipulate(...args) },
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
}));

import { convertToUploadJpeg, MAX_UPLOAD_DIMENSION, UPLOAD_JPEG_QUALITY } from '@/services/uploads/convertToJpeg';

/** Wires `manipulate(...)` to return a context rendering an image of the given size. */
function mockImage(width: number, height: number, savedUri = 'file:///cache/out.jpg'): void {
  const ref = { width, height, saveAsync: mockSaveAsync };
  mockSaveAsync.mockResolvedValue({ uri: savedUri, width, height });
  mockRenderAsync.mockResolvedValue(ref);
  mockResize.mockImplementation(() => ({ renderAsync: mockRenderAsync }));
  mockManipulate.mockImplementation(() => ({ resize: mockResize, renderAsync: mockRenderAsync }));
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe('convertToUploadJpeg', () => {
  it('given a small PNG, when converted, then it is saved as JPEG at quality 0.8 without resizing', async () => {
    mockImage(800, 600);

    const uri = await convertToUploadJpeg('file:///picked/photo.png');

    expect(mockManipulate).toHaveBeenCalledWith('file:///picked/photo.png');
    expect(mockResize).not.toHaveBeenCalled();
    expect(mockSaveAsync).toHaveBeenCalledWith({ format: 'jpeg', compress: UPLOAD_JPEG_QUALITY });
    expect(UPLOAD_JPEG_QUALITY).toBe(0.8);
    expect(uri).toBe('file:///cache/out.jpg');
  });

  it('given a landscape image wider than the limit, when converted, then width is resized to the max', async () => {
    mockImage(4000, 3000);

    await convertToUploadJpeg('file:///picked/photo.heic');

    expect(MAX_UPLOAD_DIMENSION).toBe(1600);
    expect(mockResize).toHaveBeenCalledWith({ width: 1600 });
  });

  it('given a portrait image taller than the limit, when converted, then height is resized to the max', async () => {
    mockImage(3000, 4000);

    await convertToUploadJpeg('file:///picked/photo.webp');

    expect(mockResize).toHaveBeenCalledWith({ height: 1600 });
  });

  it('given an image exactly at the limit, when converted, then it is not resized', async () => {
    mockImage(1600, 1200);

    await convertToUploadJpeg('file:///picked/photo.jpg');

    expect(mockResize).not.toHaveBeenCalled();
  });
});
