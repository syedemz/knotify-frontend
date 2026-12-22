/**
 * Re-encodes a local image as a size-capped JPEG for upload.
 *
 * The backend only accepts `image/jpeg`, but pickers and cameras can return
 * PNG, HEIC or WebP. Every upload goes through this helper so the bytes and
 * the declared content type always agree.
 *
 * The longest side is capped at {@link MAX_UPLOAD_DIMENSION} to keep uploads
 * small. Re-encoding goes through a decoded bitmap, and the library writes a
 * fresh JPEG without copying the source's metadata blocks; this is a property
 * of the library's implementation, not a privacy guarantee enforced here.
 *
 * @module services/uploads/convertToJpeg
 */

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Longest side, in pixels, an uploaded image may have. */
export const MAX_UPLOAD_DIMENSION = 1600;

/** Longest side, in pixels, of an identity-document photo (small print must stay readable). */
export const DOCUMENT_MAX_DIMENSION = 2400;

/** JPEG quality in the range 0–1. */
export const UPLOAD_JPEG_QUALITY = 0.8;

/**
 * Converts the image at `uri` to a JPEG whose longest side is at most
 * `maxDimension`. Smaller images are never upscaled.
 *
 * @param uri - Local `file://` or `content://` URI of the source image.
 * @param maxDimension - Longest side allowed; defaults to {@link MAX_UPLOAD_DIMENSION}.
 * @returns The `file://` URI of the new JPEG in the cache directory.
 * @throws When the source cannot be decoded or the result cannot be written.
 */
export async function convertToUploadJpeg(
  uri: string,
  maxDimension: number = MAX_UPLOAD_DIMENSION,
): Promise<string> {
  const decoded = await ImageManipulator.manipulate(uri).renderAsync();
  const longestSide = Math.max(decoded.width, decoded.height);

  const image =
    longestSide > maxDimension
      ? await ImageManipulator.manipulate(decoded)
          .resize(
            decoded.width >= decoded.height
              ? { width: maxDimension }
              : { height: maxDimension },
          )
          .renderAsync()
      : decoded;

  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: UPLOAD_JPEG_QUALITY,
  });
  return saved.uri;
}
